"use client";

import { useState } from "react";
import { cn } from "@/lib/format";

const GRADIENTS = [
  "from-[#0f2f4a] via-[#13213a] to-[#1d1b4a]",
  "from-[#123238] via-[#13213a] to-[#0f2547]",
  "from-[#2a2140] via-[#13213a] to-[#102a45]",
  "from-[#1a2e4b] via-[#13213a] to-[#2c2444]",
];

function seedIndex(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  return hash % GRADIENTS.length;
}

/**
 * Product image with a graceful branded fallback if the remote demo image
 * fails to load. Purely presentational — never blocks the UI on a network call.
 */
export function SafeImage({
  src,
  alt,
  label,
  className,
  fallbackClassName,
}: {
  src: string;
  alt: string;
  label?: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initials = (label ?? alt)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

  if (failed || !src) {
    return (
      <div
        className={cn(
          "flex h-full w-full items-center justify-center bg-gradient-to-br",
          GRADIENTS[seedIndex(alt)],
          fallbackClassName,
        )}
        role="img"
        aria-label={alt}
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="font-display flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-lg font-semibold text-brand">
            {initials || "OR"}
          </div>
          <span className="max-w-[9rem] text-[0.62rem] font-semibold tracking-[0.18em] text-muted uppercase">Demo visual</span>
        </div>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
