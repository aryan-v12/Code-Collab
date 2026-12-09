import { NextResponse } from "next/server";
import type { CodeRunResult } from "@/lib/sessions/editor-types";
import { isValidUuid } from "@/lib/sessions/helpers";
import {
  MAX_STDIN_BYTES,
  exceedsMaxCodeBytes,
  getUtf8ByteLength,
} from "@/lib/sessions/validation";
import {
  isSessionLanguage,
  type SessionLanguage,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

const DEFAULT_EXECUTION_API_URL =
  "https://api.onlinecompiler.io/api/v2/piston/execute";
const EXECUTION_TIMEOUT_MS = 15_000;
const RATE_LIMIT_WINDOW_MS = 3_000;

const PISTON_RUNTIME_MAP: Record<
  SessionLanguage,
  { language: string; version: string; fileName: string }
> = {
  python: { language: "python", version: "*", fileName: "main.py" },
  javascript: { language: "javascript", version: "*", fileName: "main.js" },
  typescript: { language: "typescript", version: "*", fileName: "main.ts" },
  java: { language: "java", version: "*", fileName: "Main.java" },
  cpp: { language: "cpp", version: "*", fileName: "main.cpp" },
};

const userLastRunAt = new Map<string, number>();

function checkAndRecordRunRateLimit(userId: string): number {
  const now = Date.now();
  const lastRunAt = userLastRunAt.get(userId);
  if (lastRunAt !== undefined) {
    const elapsed = now - lastRunAt;
    if (elapsed < RATE_LIMIT_WINDOW_MS) {
      return RATE_LIMIT_WINDOW_MS - elapsed;
    }
  }

  userLastRunAt.set(userId, now);

  if (userLastRunAt.size > 500) {
    const staleCutoff = now - 60 * 60 * 1000;
    for (const [id, timestamp] of userLastRunAt.entries()) {
      if (timestamp < staleCutoff) {
        userLastRunAt.delete(id);
      }
    }
  }

  return 0;
}

interface RunRequestBody {
  code?: unknown;
  language?: unknown;
  stdin?: unknown;
  sessionId?: unknown;
}

interface PistonStageResult {
  stdout?: unknown;
  stderr?: unknown;
  output?: unknown;
  code?: unknown;
  wall_time?: unknown;
  message?: unknown;
}

interface PistonExecuteResponse {
  language?: unknown;
  version?: unknown;
  message?: unknown;
  compile?: PistonStageResult;
  run?: PistonStageResult;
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

    let body: RunRequestBody;
    try {
      body = (await request.json()) as RunRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    const code = typeof body.code === "string" ? body.code : "";
    const language = typeof body.language === "string" ? body.language.trim() : "";
    const stdin = typeof body.stdin === "string" ? body.stdin : "";
    const sessionId =
      typeof body.sessionId === "string" ? body.sessionId.trim() : "";

    if (!isSessionLanguage(language)) {
      return NextResponse.json(
        { error: "Unsupported programming language." },
        { status: 400 }
      );
    }

    if (!code.trim()) {
      return NextResponse.json(
        { error: "Editor is empty. Write some code before running." },
        { status: 400 }
      );
    }

    if (exceedsMaxCodeBytes(code)) {
      return NextResponse.json(
        { error: "Code exceeds maximum allowed size of 25 KB." },
        { status: 413 }
      );
    }

    if (getUtf8ByteLength(stdin) > MAX_STDIN_BYTES) {
      return NextResponse.json(
        { error: "Custom input exceeds the maximum 20 KB limit." },
        { status: 413 }
      );
    }

    if (sessionId && !isValidUuid(sessionId)) {
      return NextResponse.json(
        { error: "Invalid sessionId format." },
        { status: 400 }
      );
    }

    const [profileResult, membershipResult] = await Promise.all([
      supabase.from("profiles").select("id").eq("id", user.id).maybeSingle(),
      sessionId
        ? supabase
            .from("session_participants")
            .select("role")
            .eq("session_id", sessionId)
            .eq("user_id", user.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (!profileResult.error && !profileResult.data) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    if (sessionId && !membershipResult.data) {
      return NextResponse.json(
        { error: "Only session participants can run session code." },
        { status: 403 }
      );
    }

    const retryAfterMs = checkAndRecordRunRateLimit(user.id);
    if (retryAfterMs > 0) {
      return NextResponse.json(
        {
          error: `Please wait ${Math.ceil(retryAfterMs / 1000)}s before running again.`,
          retry_after_ms: retryAfterMs,
        },
        { status: 429 }
      );
    }

    const apiUrl =
      process.env.CODE_EXECUTION_API_URL?.trim() || DEFAULT_EXECUTION_API_URL;
    const apiKey = process.env.CODE_EXECUTION_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        { error: "Code execution API key is not configured on the server." },
        { status: 500 }
      );
    }

    const runtime = PISTON_RUNTIME_MAP[language];
    const startedAt = Date.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, EXECUTION_TIMEOUT_MS);

    try {
      const upstreamResponse = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Authorization: apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          language: runtime.language,
          version: runtime.version,
          files: [
            {
              name: runtime.fileName,
              content: code,
            },
          ],
          stdin,
        }),
        signal: controller.signal,
      });

      const elapsedMs = Date.now() - startedAt;

      let parsed: PistonExecuteResponse | null = null;
      try {
        parsed = (await upstreamResponse.json()) as PistonExecuteResponse;
      } catch {
        parsed = null;
      }

      if (!upstreamResponse.ok) {
        const errMessage =
          typeof parsed?.message === "string" && parsed.message.trim()
            ? parsed.message.trim()
            : `Execution service returned HTTP ${upstreamResponse.status}.`;
        return NextResponse.json(
          {
            error: errMessage,
            stdout: "",
            stderr: errMessage,
            exitCode: 1,
            executionTimeMs: elapsedMs,
            language,
          } satisfies CodeRunResult & { error: string },
          { status: upstreamResponse.status >= 500 ? 502 : upstreamResponse.status }
        );
      }

      const compile = parsed?.compile;
      const run = parsed?.run;
      const compileStderr =
        typeof compile?.stderr === "string" ? compile.stderr : "";
      const compileStdout =
        typeof compile?.stdout === "string" ? compile.stdout : "";
      const compileCode =
        typeof compile?.code === "number" ? compile.code : null;

      const runStdout = typeof run?.stdout === "string" ? run.stdout : "";
      const runStderr = typeof run?.stderr === "string" ? run.stderr : "";
      const runMessage = typeof run?.message === "string" ? run.message : "";
      const runCode = typeof run?.code === "number" ? run.code : null;

      const stderrParts = [compileStderr, runStderr, runMessage]
        .map((part) => part.trimEnd())
        .filter(Boolean);

      const stdout = [compileStdout.trimEnd(), runStdout]
        .filter(Boolean)
        .join("\n");
      const stderr = stderrParts.join("\n");

      const exitCode =
        compileCode !== null && compileCode !== 0
          ? compileCode
          : runCode ?? (stderr ? 1 : 0);

      const executionTimeMs =
        typeof run?.wall_time === "number" && Number.isFinite(run.wall_time)
          ? Math.round(run.wall_time)
          : elapsedMs;

      const result: CodeRunResult = {
        stdout,
        stderr,
        exitCode,
        executionTimeMs,
        language,
        version: typeof parsed?.version === "string" ? parsed.version : undefined,
      };

      return NextResponse.json(result, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    } catch (fetchErr) {
      const elapsedMs = Date.now() - startedAt;
      if (fetchErr instanceof Error && fetchErr.name === "AbortError") {
        return NextResponse.json(
          {
            error: "Execution timed out after 15 seconds.",
            stdout: "",
            stderr: "Execution timed out after 15 seconds.",
            exitCode: 124,
            executionTimeMs: elapsedMs,
            language,
          },
          { status: 504 }
        );
      }

      return NextResponse.json(
        {
          error:
            fetchErr instanceof Error
              ? fetchErr.message
              : "Failed to reach code execution service.",
          stdout: "",
          stderr:
            fetchErr instanceof Error
              ? fetchErr.message
              : "Failed to reach code execution service.",
          exitCode: 1,
          executionTimeMs: elapsedMs,
          language,
        },
        { status: 502 }
      );
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to execute code.",
      },
      { status: 500 }
    );
  }
}
