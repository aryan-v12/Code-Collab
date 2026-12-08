"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";

interface CopyCodeButtonProps {
  code: string;
  label?: string;
}

export function CopyCodeButton({
  code,
  label = "Copy Invite Code",
}: CopyCodeButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40 active:scale-[0.99] ${
        copied
          ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]"
          : "border-[#232329] bg-[#18181B] text-[#F4F4F5] hover:border-[#34343D] hover:bg-[#232329]"
      }`}
    >
      {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
      <span>{copied ? "Copied!" : label}</span>
    </button>
  );
}
