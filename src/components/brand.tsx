import Link from "next/link";
import { cn } from "@/lib/format";

export function OrbitMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-8", className)} aria-hidden fill="none">
      <defs>
        <linearGradient id="orbit-mark-grad" x1="6" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#67E8F9" />
          <stop offset="1" stopColor="#8B7CFF" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="#0C1730" stroke="rgba(148,168,196,0.22)" />
      <circle cx="20" cy="20" r="5.2" fill="url(#orbit-mark-grad)" />
      <ellipse
        cx="20"
        cy="20"
        rx="13.2"
        ry="6"
        stroke="#67E8F9"
        strokeWidth="1.8"
        transform="rotate(-28 20 20)"
        opacity="0.92"
      />
      <circle cx="30.6" cy="12.8" r="1.9" fill="#8B7CFF" />
    </svg>
  );
}

export function Wordmark({
  href = "/",
  className,
  showTag = false,
}: {
  href?: string;
  className?: string;
  showTag?: boolean;
}) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label="ORBIT home">
      <OrbitMark className="size-8 transition-transform duration-300 group-hover:rotate-6" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.15rem] font-bold tracking-[0.22em] text-ink">ORBIT</span>
        {showTag ? (
          <span className="mt-1 text-[0.6rem] font-medium tracking-[0.14em] text-muted uppercase">Money · Shopping · India</span>
        ) : null}
      </span>
    </Link>
  );
}
