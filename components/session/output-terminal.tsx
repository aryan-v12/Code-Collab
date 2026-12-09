"use client";

import { useEffect, useRef, useState } from "react";
import {
  LoaderCircleIcon,
  TerminalIcon,
  Trash2Icon,
  XIcon,
} from "@/components/ui/icons";
import type { CodeRunResult } from "@/lib/sessions/editor-types";
import type { SessionLanguage } from "@/lib/supabase/database.types";

interface OutputTerminalProps {
  isOpen: boolean;
  isRunning: boolean;
  language: SessionLanguage;
  stdin: string;
  onStdinChange: (value: string) => void;
  result: (CodeRunResult & { error?: string }) | null;
  height: number;
  onHeightChange: (nextHeight: number) => void;
  onClear: () => void;
  onClose: () => void;
}

export function OutputTerminal({
  isOpen,
  isRunning,
  language,
  stdin,
  onStdinChange,
  result,
  height,
  onHeightChange,
  onClear,
  onClose,
}: OutputTerminalProps) {
  const [activeTab, setActiveTab] = useState<"output" | "stdin">("output");
  const isResizingRef = useRef(false);
  const startYRef = useRef(0);
  const startHeightRef = useRef(height);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      if (!isResizingRef.current) return;
      const delta = startYRef.current - event.clientY;
      const clamped = Math.min(460, Math.max(140, startHeightRef.current + delta));
      onHeightChange(clamped);
    };

    const handleMouseUp = () => {
      if (!isResizingRef.current) return;
      isResizingRef.current = false;
      document.body.style.cursor = "";
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
    };
  }, [onHeightChange]);

  if (!isOpen) {
    return null;
  }

  const exitCode = result?.exitCode;
  const hasOutput = Boolean(result?.stdout || result?.stderr || result?.error);

  return (
    <div
      style={{ height }}
      data-testid="output-terminal-drawer"
      className="flex shrink-0 flex-col border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize terminal"
        onMouseDown={(event) => {
          isResizingRef.current = true;
          startYRef.current = event.clientY;
          startHeightRef.current = height;
          document.body.style.cursor = "ns-resize";
        }}
        className="h-1 w-full cursor-ns-resize bg-transparent transition duration-150 hover:bg-[var(--signal-blue)]"
      />

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5">
        <div className="flex items-center gap-2">
          <TerminalIcon size={14} className="text-[var(--ink-muted)]" />
          <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab("output")}
              className={`rounded px-2.5 py-0.5 text-[11px] font-medium transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 ${
                activeTab === "output"
                  ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Output
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("stdin")}
              className={`rounded px-2.5 py-0.5 text-[11px] font-medium transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 ${
                activeTab === "stdin"
                  ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              stdin{stdin.trim() ? " *" : ""}
            </button>
          </div>

          {isRunning ? (
            <span className="ml-1 inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--signal-amber)]">
              <LoaderCircleIcon size={12} className="animate-spin" />
              <span>Running {language}...</span>
            </span>
          ) : null}

          {!isRunning && result ? (
            <div className="ml-1 flex items-center gap-1.5 font-mono tabular-nums">
              {exitCode !== null && exitCode !== undefined ? (
                <span
                  data-testid="terminal-exit-badge"
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                    exitCode === 0
                      ? "border-[#10B981]/30 bg-[#10B981]/10 text-[var(--signal-emerald)]"
                      : "border-[#F43F5E]/30 bg-[#F43F5E]/10 text-[var(--signal-crimson)]"
                  }`}
                >
                  Exit {exitCode}
                </span>
              ) : null}
              {typeof result.executionTimeMs === "number" ? (
                <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)]">
                  {result.executionTimeMs} ms
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClear}
            disabled={isRunning}
            className="wb-btn-secondary h-6 px-2 text-[11px]"
          >
            <Trash2Icon size={12} />
            <span>Clear</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide Terminal"
            className="wb-btn-secondary h-6 px-2 text-[11px]"
          >
            <XIcon size={12} />
            <span>Hide</span>
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed">
        {activeTab === "stdin" ? (
          <textarea
            value={stdin}
            onChange={(e) => onStdinChange(e.target.value)}
            placeholder="Optional standard input (stdin) passed to your program..."
            aria-label="Custom stdin input"
            className="h-full w-full resize-none rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition duration-150 hover:border-[var(--border-strong)] focus-visible:border-[var(--signal-blue)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
          />
        ) : isRunning ? (
          <p className="text-[var(--ink-secondary)]">Executing {language} code...</p>
        ) : !result ? (
          <p className="text-[var(--ink-muted)]">
            Click <span className="text-[var(--ink-primary)]">Run Code</span> (Ctrl+Enter /
            Cmd+Enter) to inspect stdout and stderr.
          </p>
        ) : !hasOutput ? (
          <p className="text-[var(--ink-muted)]">(Program finished with no output)</p>
        ) : (
          <div className="space-y-2">
            {result.stdout ? (
              <pre
                data-testid="terminal-stdout"
                className="whitespace-pre-wrap break-words text-[var(--ink-primary)]"
              >
                {result.stdout}
              </pre>
            ) : null}
            {result.stderr ? (
              <pre
                data-testid="terminal-stderr"
                className="whitespace-pre-wrap break-words text-[var(--signal-crimson)]"
              >
                {result.stderr}
              </pre>
            ) : result.error ? (
              <pre
                data-testid="terminal-stderr"
                className="whitespace-pre-wrap break-words text-[var(--signal-crimson)]"
              >
                {result.error}
              </pre>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
