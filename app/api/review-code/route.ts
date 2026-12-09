import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";
import type {
  AiReviewItem,
  AiReviewResult,
  AiReviewSeverity,
} from "@/lib/sessions/editor-types";
import { isValidUuid } from "@/lib/sessions/helpers";
import { exceedsMaxCodeBytes } from "@/lib/sessions/validation";
import {
  isSessionLanguage,
  type SessionLanguage,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const DAILY_AI_REVIEW_LIMIT = 5;
const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
] as const;

interface ReviewRequestBody {
  code?: unknown;
  language?: unknown;
  sessionId?: unknown;
  mode?: unknown;
  selectionStartLine?: unknown;
  selectionEndLine?: unknown;
}

const reviewItemSchema = {
  type: Type.OBJECT,
  properties: {
    line: {
      type: Type.INTEGER,
      description:
        "1-based line number in the file where the issue or suggestion applies.",
    },
    title: {
      type: Type.STRING,
      description: "Short scannable title summarizing the finding.",
    },
    severity: {
      type: Type.STRING,
      enum: ["high", "medium", "low"],
      description: "Importance level: high, medium, or low.",
    },
    explanation: {
      type: Type.STRING,
      description:
        "Clear explanation and actionable fix suitable for developers and CS students.",
    },
  },
  required: ["line", "title", "severity", "explanation"],
};

const reviewResponseSchema = {
  type: Type.OBJECT,
  properties: {
    bugs: {
      type: Type.ARRAY,
      items: reviewItemSchema,
    },
    suggestions: {
      type: Type.ARRAY,
      items: reviewItemSchema,
    },
    best_practices: {
      type: Type.ARRAY,
      items: reviewItemSchema,
    },
    summary: {
      type: Type.STRING,
      description: "Concise overall assessment of the reviewed code.",
    },
  },
  required: ["bugs", "suggestions", "best_practices", "summary"],
};

function normalizeSeverity(raw: unknown): AiReviewSeverity {
  if (raw === "high" || raw === "medium" || raw === "low") {
    return raw;
  }
  return "medium";
}

function normalizeItems(raw: unknown, fallbackLine: number): AiReviewItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((item) => {
      const parsedLine =
        typeof item.line === "number" && Number.isFinite(item.line)
          ? Math.max(1, Math.round(item.line))
          : fallbackLine;
      return {
        line: parsedLine,
        title:
          typeof item.title === "string" && item.title.trim()
            ? item.title.trim()
            : "Review note",
        severity: normalizeSeverity(item.severity),
        explanation:
          typeof item.explanation === "string" && item.explanation.trim()
            ? item.explanation.trim()
            : "Inspect this section for potential improvements.",
      };
    });
}

function formatNumberedCode(code: string, startLine: number): string {
  return code
    .split(/\r?\n/)
    .map((lineText, idx) => `${startLine + idx}: ${lineText}`)
    .join("\n");
}

function buildReviewPrompt(params: {
  code: string;
  language: SessionLanguage;
  mode: "file" | "selection";
  startLine: number;
  endLine: number;
}): string {
  const scopeNote =
    params.mode === "selection"
      ? `Review ONLY the selected code snippet (spanning original file lines ${params.startLine} to ${params.endLine}).`
      : "Review the full code file.";

  return [
    `You are an expert collaborative coding mentor reviewing ${params.language} code for remote developers and CS students.`,
    scopeNote,
    "Line numbers prefixed to each line reflect the exact 1-based line numbers in the user's editor.",
    "Categorize findings cleanly into:",
    "- bugs: correctness bugs, runtime errors, security flaws, infinite loops, or off-by-one/edge-case defects.",
    "- suggestions: clarity, algorithm efficiency, complexity, and refactor improvements.",
    "- best_practices: idiomatic style, naming, error handling, and type/memory safety.",
    "If a category has no findings, return an empty array []. Keep explanations concise, constructive, and accurate.",
    "",
    "Code with line numbers:",
    formatNumberedCode(params.code, params.startLine),
  ].join("\n");
}

interface ClassifiedGeminiError {
  kind: "invalid_key" | "rate_limited" | "unavailable" | "fatal";
  statusCode: number;
  message: string;
}

function classifyGeminiError(err: unknown): ClassifiedGeminiError {
  const rawMessage = err instanceof Error ? err.message : String(err ?? "");
  const lower = rawMessage.toLowerCase();
  const status =
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    typeof (err as { status?: unknown }).status === "number"
      ? (err as { status: number }).status
      : 0;

  if (
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid api key") ||
    lower.includes("permission_denied") ||
    status === 401 ||
    status === 403 ||
    (status === 400 && lower.includes("api key"))
  ) {
    return {
      kind: "invalid_key",
      statusCode: 400,
      message: rawMessage,
    };
  }

  if (
    status === 429 ||
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("quota exceeded")
  ) {
    return {
      kind: "rate_limited",
      statusCode: 429,
      message: rawMessage,
    };
  }

  if (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded")
  ) {
    return {
      kind: "unavailable",
      statusCode: 503,
      message: rawMessage,
    };
  }

  return {
    kind: "fatal",
    statusCode: status || 502,
    message: rawMessage || "Gemini code review failed.",
  };
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    let body: ReviewRequestBody;
    try {
      body = (await request.json()) as ReviewRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    const code = typeof body.code === "string" ? body.code : "";
    const language =
      typeof body.language === "string" ? body.language.trim() : "";
    const sessionId =
      typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    const mode = body.mode === "selection" ? "selection" : "file";

    if (!sessionId || !isValidUuid(sessionId)) {
      return NextResponse.json(
        { error: "A valid sessionId is required." },
        { status: 400 }
      );
    }

    if (!isSessionLanguage(language)) {
      return NextResponse.json(
        { error: "Unsupported programming language." },
        { status: 400 }
      );
    }

    if (!code.trim()) {
      return NextResponse.json(
        { error: "Add some code before requesting an AI review." },
        { status: 400 }
      );
    }

    if (exceedsMaxCodeBytes(code)) {
      return NextResponse.json(
        { error: "Code exceeds the maximum allowed size of 25 KB." },
        { status: 413 }
      );
    }

    const [
      { data: profile, error: profileError },
      { data: membership, error: memberError },
    ] = await Promise.all([
      supabase.from("profiles").select("id").eq("id", user.id).maybeSingle(),
      supabase
        .from("session_participants")
        .select("role")
        .eq("session_id", sessionId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (!profileError && !profile) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    if (memberError || !membership) {
      return NextResponse.json(
        {
          error:
            "Only session participants can run AI reviews for this session.",
        },
        { status: 403 }
      );
    }

    // Optional personal Gemini API key sent strictly via request header; never persisted or logged.
    const userGeminiKey = request.headers.get("x-user-gemini-key")?.trim() || "";
    const usingByok = userGeminiKey.length > 0;
    const serverApiKey = process.env.GEMINI_API_KEY?.trim() || "";
    const activeApiKey = usingByok ? userGeminiKey : serverApiKey;

    if (!activeApiKey) {
      return NextResponse.json(
        { error: "Server GEMINI_API_KEY is not configured." },
        { status: 500 }
      );
    }

    let preRemainingQuota: number | null = null;
    let preResetAt: string | null = null;

    if (!usingByok) {
      const { data: preQuotaRows, error: preQuotaError } = await supabase.rpc(
        "get_ai_review_quota",
        { p_daily_limit: DAILY_AI_REVIEW_LIMIT }
      );

      const preQuotaRow = Array.isArray(preQuotaRows)
        ? preQuotaRows[0]
        : preQuotaRows;
      if (preQuotaError || !preQuotaRow) {
        return NextResponse.json(
          {
            error:
              preQuotaError?.message ?? "Unable to verify daily AI review quota.",
          },
          { status: 500 }
        );
      }

      preRemainingQuota = Number(preQuotaRow.remaining_quota ?? 0);
      preResetAt = preQuotaRow.reset_at ?? null;

      if (preRemainingQuota <= 0) {
        return NextResponse.json(
          {
            error: "Daily free review limit reached (5/5).",
            remaining_quota: 0,
            daily_limit: preQuotaRow.daily_limit ?? DAILY_AI_REVIEW_LIMIT,
            reset_at: preResetAt,
            byok_required: true,
          },
          { status: 429 }
        );
      }
    }

    const startLine =
      typeof body.selectionStartLine === "number" &&
      Number.isInteger(body.selectionStartLine) &&
      body.selectionStartLine >= 1
        ? body.selectionStartLine
        : 1;
    const totalLines = code.split(/\r?\n/).length;
    const endLine =
      typeof body.selectionEndLine === "number" &&
      Number.isInteger(body.selectionEndLine) &&
      body.selectionEndLine >= startLine
        ? body.selectionEndLine
        : startLine + totalLines - 1;

    const ai = new GoogleGenAI({ apiKey: activeApiKey });
    const prompt = buildReviewPrompt({
      code,
      language,
      mode,
      startLine,
      endLine,
    });

    type StreamChunk =
      Awaited<ReturnType<typeof ai.models.generateContentStream>> extends AsyncGenerator<
        infer T
      >
        ? T
        : never;

    let iterator: AsyncGenerator<StreamChunk> | null = null;
    let firstChunkResult: IteratorResult<StreamChunk> | null = null;
    let modelUsed: string = GEMINI_FALLBACK_MODELS[0];
    let lastErrorInfo: ClassifiedGeminiError | null = null;
    let sawRateLimit = false;

    for (const candidateModel of GEMINI_FALLBACK_MODELS) {
      try {
        const stream = await ai.models.generateContentStream({
          model: candidateModel,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: reviewResponseSchema,
            temperature: 0.2,
          },
        });
        const nextIterator = stream[Symbol.asyncIterator]();
        const firstChunk = await nextIterator.next();
        iterator = nextIterator;
        firstChunkResult = firstChunk;
        modelUsed = candidateModel;
        lastErrorInfo = null;
        break;
      } catch (err) {
        const classified = classifyGeminiError(err);
        lastErrorInfo = classified;

        if (classified.kind === "invalid_key") {
          return NextResponse.json(
            {
              error: usingByok
                ? "Your personal Gemini API key is invalid or unauthorized. Please check it in Google AI Studio and try again."
                : "Server Gemini API key is invalid or lacks permissions.",
              invalid_byok_key: usingByok,
              remaining_quota: preRemainingQuota,
            },
            { status: usingByok ? 400 : 502 }
          );
        }

        if (classified.kind === "rate_limited") {
          sawRateLimit = true;
          continue;
        }

        if (classified.kind === "unavailable") {
          continue;
        }

        break;
      }
    }

    if (lastErrorInfo || !iterator || !firstChunkResult) {
      const isUpstreamLimited =
        sawRateLimit || lastErrorInfo?.kind === "unavailable";

      if (isUpstreamLimited) {
        return NextResponse.json(
          {
            error: usingByok
              ? "Your personal Gemini API key is temporarily rate-limited or busy across flash models. Please try again in a moment."
              : "Shared free AI pool is currently busy or rate-limited. Add your own free Google AI Studio API key for uninterrupted reviews.",
            upstream_rate_limited: true,
            byok_required: !usingByok,
            remaining_quota: preRemainingQuota,
            daily_limit: DAILY_AI_REVIEW_LIMIT,
            reset_at: preResetAt,
          },
          { status: sawRateLimit ? 429 : 503 }
        );
      }

      return NextResponse.json(
        {
          error: `AI review service error: ${lastErrorInfo?.message ?? "Request failed."}`,
          remaining_quota: preRemainingQuota,
        },
        { status: 502 }
      );
    }

    let remainingQuota: number | null = null;
    if (!usingByok) {
      const { data: quotaRows, error: quotaError } = await supabase.rpc(
        "consume_ai_review_quota",
        { p_daily_limit: DAILY_AI_REVIEW_LIMIT }
      );

      const quotaRow = Array.isArray(quotaRows) ? quotaRows[0] : quotaRows;
      if (quotaError || !quotaRow) {
        return NextResponse.json(
          {
            error:
              quotaError?.message ?? "Unable to update daily AI review quota.",
          },
          { status: 500 }
        );
      }

      if (!quotaRow.allowed) {
        return NextResponse.json(
          {
            error: "Daily free review limit reached (5/5).",
            remaining_quota: 0,
            daily_limit: quotaRow.daily_limit ?? DAILY_AI_REVIEW_LIMIT,
            reset_at: quotaRow.reset_at,
            byok_required: true,
          },
          { status: 429 }
        );
      }

      remainingQuota = Number(quotaRow.remaining_quota ?? 0);
    }

    const activeIterator = iterator;
    const initialChunk = firstChunkResult;
    const encoder = new TextEncoder();

    const responseStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let rawJson = "";
        try {
          if (!initialChunk.done && initialChunk.value?.text) {
            rawJson += initialChunk.value.text;
          }

          // Stream valid RFC 8259 leading whitespace chunks while Gemini streams tokens
          // so serverless HTTP connections stay alive through completion.
          controller.enqueue(encoder.encode(" "));

          while (true) {
            const next = await activeIterator.next();
            if (next.done) {
              break;
            }
            if (next.value?.text) {
              rawJson += next.value.text;
              controller.enqueue(encoder.encode(" "));
            }
          }

          let parsed: Record<string, unknown> = {};
          try {
            parsed = JSON.parse(rawJson.trim()) as Record<string, unknown>;
          } catch {
            parsed = {
              bugs: [],
              suggestions: [],
              best_practices: [],
              summary:
                rawJson.trim() ||
                "AI review completed, but the structured response was empty.",
            };
          }

          const payload: AiReviewResult = {
            bugs: normalizeItems(parsed.bugs, startLine),
            suggestions: normalizeItems(parsed.suggestions, startLine),
            best_practices: normalizeItems(parsed.best_practices, startLine),
            summary:
              typeof parsed.summary === "string" && parsed.summary.trim()
                ? parsed.summary.trim()
                : "Review complete.",
            remaining_quota: remainingQuota,
            byok: usingByok,
            model: modelUsed,
          };

          controller.enqueue(encoder.encode(JSON.stringify(payload)));
          controller.close();
        } catch (streamErr) {
          const message =
            streamErr instanceof Error
              ? streamErr.message
              : "Unexpected error during AI review.";
          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                bugs: [],
                suggestions: [],
                best_practices: [],
                summary: `Review interrupted: ${message}`,
                remaining_quota: remainingQuota,
                byok: usingByok,
                model: modelUsed,
              } satisfies AiReviewResult)
            )
          );
          controller.close();
        }
      },
    });

    const responseHeaders: Record<string, string> = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-AI-Model": modelUsed,
    };
    if (remainingQuota !== null) {
      responseHeaders["X-Remaining-Quota"] = String(remainingQuota);
    }

    return new Response(responseStream, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run AI code review.",
      },
      { status: 500 }
    );
  }
}
