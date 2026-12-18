import { cn } from "@/lib/format";

export type ButtonVariant = "primary" | "secondary" | "soft" | "ghost" | "outline" | "danger" | "violet";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-navy-950 font-semibold shadow-[0_10px_30px_-12px_rgba(103,232,249,0.65)] hover:bg-cyan-200 active:bg-cyan-300 disabled:bg-brand/40",
  secondary:
    "border border-line-strong bg-raised/70 text-ink hover:bg-raised hover:border-brand/40 disabled:opacity-50",
  soft: "bg-brand/10 text-brand border border-brand/20 hover:bg-brand/15 disabled:opacity-50",
  ghost: "text-muted hover:text-ink hover:bg-white/5 disabled:opacity-50",
  outline: "border border-line-strong text-ink hover:border-brand/50 hover:text-brand disabled:opacity-50",
  danger: "border border-coral/30 bg-coral/10 text-coral hover:bg-coral/20 disabled:opacity-50",
  violet:
    "bg-violet text-white font-semibold shadow-[0_10px_30px_-12px_rgba(139,124,255,0.7)] hover:bg-violet/90 disabled:bg-violet/40",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[0.95rem] gap-2 rounded-xl",
  icon: "h-9 w-9 rounded-lg justify-center",
};

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string): string {
  return cn(
    "inline-flex items-center justify-center whitespace-nowrap font-medium transition-all duration-150 select-none",
    "disabled:cursor-not-allowed disabled:opacity-60 active:scale-[0.98]",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}
