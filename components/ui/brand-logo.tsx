import Image from "next/image";

export function BrandMark({ size = 24 }: { size?: number }) {
  return (
    <Image
      src="/code-collab-logo.svg"
      alt="CodeCollab"
      width={size}
      height={size}
      unoptimized
      className="shrink-0 rounded-[6px] border border-[var(--border-hairline)]"
    />
  );
}
