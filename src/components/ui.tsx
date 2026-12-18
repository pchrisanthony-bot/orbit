import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { FlaskConical, Loader2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import { DEMO_DISCLOSURE } from "@/lib/constants";

import { buttonClasses, type ButtonSize, type ButtonVariant } from "./button-classes";

// ── Button ────────────────────────────────────────────────────────────────

export { buttonClasses, type ButtonSize, type ButtonVariant };
export { Chip, Modal, RupeeInput, Segmented, Toggle } from "./ui-client";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: LucideIcon;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon: Icon,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon ? <Icon className="size-4" aria-hidden /> : null}
      {children}
    </button>
  );
}

// ── Surfaces ──────────────────────────────────────────────────────────────

export function Card({
  className,
  children,
  hover = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div className={cn("card", hover && "card-hover", className)} {...props}>
      {children}
    </div>
  );
}

export function SectionTitle({
  title,
  subtitle,
  icon: Icon,
  action,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 className="font-display flex items-center gap-2 text-lg font-semibold text-ink">
          {Icon ? <Icon className="size-[18px] text-brand" aria-hidden /> : null}
          {title}
        </h2>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-2 text-[0.7rem] font-semibold tracking-[0.18em] text-brand uppercase">{eyebrow}</div> : null}
        <h1 className="font-display text-2xl font-semibold text-ink sm:text-[1.9rem] sm:leading-tight">{title}</h1>
        {subtitle ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-[0.95rem]">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

// ── Badge ─────────────────────────────────────────────────────────────────

export type BadgeTone = "neutral" | "cyan" | "violet" | "mint" | "amber" | "coral" | "outline";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-white/[0.06] text-muted border-white/10",
  cyan: "bg-brand/10 text-brand border-brand/25",
  violet: "bg-violet/12 text-[#b9b0ff] border-violet/30",
  mint: "bg-mint/10 text-mint border-mint/25",
  amber: "bg-amber/10 text-amber border-amber/25",
  coral: "bg-coral/10 text-coral border-coral/25",
  outline: "bg-transparent text-muted border-line-strong",
};

export function Badge({
  tone = "neutral",
  className,
  children,
  icon: Icon,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.68rem] font-semibold tracking-wide whitespace-nowrap",
        BADGE_TONES[tone],
        className,
      )}
    >
      {Icon ? <Icon className="size-3" aria-hidden /> : null}
      {children}
    </span>
  );
}

// ── Progress ──────────────────────────────────────────────────────────────

export function Progress({
  value,
  className,
  barClassName,
  color,
  label,
}: {
  value: number;
  className?: string;
  barClassName?: string;
  color?: string;
  label?: string;
}) {
  const width = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn("progress-track", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
      aria-label={label}
    >
      <div
        className={cn("progress-fill", barClassName)}
        style={{ width: `${width}%`, ...(color ? { background: color } : undefined) }}
      />
    </div>
  );
}

// ── Form controls ─────────────────────────────────────────────────────────

export function Field({
  label,
  hint,
  error,
  htmlFor,
  className,
  children,
  optional,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
  optional?: boolean;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      {label ? (
        <label htmlFor={htmlFor} className="mb-1.5 flex items-center justify-between gap-2 text-[0.78rem] font-medium text-muted">
          <span>{label}</span>
          {optional ? <span className="text-[0.68rem] font-normal text-dim">optional</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p className="mt-1.5 text-xs text-coral" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[0.72rem] leading-relaxed text-dim">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("field-input", className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn("field-select", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("field-textarea", className)} {...props} />;
}

// Client-only controls (RupeeInput, Toggle, Segmented, Chip, Modal) are re-exported from ./ui-client above.

// ── Misc ──────────────────────────────────────────────────────────────────

export function DemoBanner({
  compact = false,
  className,
  text,
}: {
  compact?: boolean;
  className?: string;
  text?: string;
}) {
  if (compact) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-amber/25 bg-amber/[0.07] px-2.5 py-1 text-[0.66rem] font-semibold tracking-wide text-amber uppercase",
          className,
        )}
      >
        <FlaskConical className="size-3" aria-hidden />
        {text ?? DEMO_DISCLOSURE}
      </span>
    );
  }
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-2xl border border-amber/20 bg-amber/[0.06] px-4 py-3 text-sm text-amber/90",
        className,
      )}
      role="note"
    >
      <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="leading-relaxed">
        <span className="font-semibold tracking-wide">{DEMO_DISCLOSURE}.</span>{" "}
        {text ??
          "Every product, retailer and price history on this page is fictional and simulated for the demo. ORBIT is not showing live prices from any retailer."}
      </p>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center", className)}>
      {Icon ? (
        <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-white/[0.04] text-muted">
          <Icon className="size-5" aria-hidden />
        </div>
      ) : null}
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {body ? <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = "default",
  icon: Icon,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "default" | "positive" | "warning" | "negative" | "brand";
  icon?: LucideIcon;
  className?: string;
}) {
  const toneClass = {
    default: "text-ink",
    positive: "text-mint",
    warning: "text-amber",
    negative: "text-coral",
    brand: "text-brand",
  }[tone];
  return (
    <div className={cn("card-soft px-4 py-3.5", className)}>
      <div className="flex items-center gap-1.5 text-[0.7rem] font-medium tracking-wide text-muted uppercase">
        {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
        {label}
      </div>
      <div className={cn("font-display num mt-1.5 text-xl font-semibold sm:text-2xl", toneClass)}>{value}</div>
      {sub ? <div className="mt-1 text-xs leading-relaxed text-muted">{sub}</div> : null}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin text-brand", className)} aria-hidden />;
}

export function InlineNote({
  tone = "neutral",
  children,
  className,
  icon: Icon,
}: {
  tone?: "neutral" | "positive" | "warning" | "negative" | "info";
  children: ReactNode;
  className?: string;
  icon?: LucideIcon;
}) {
  const tones = {
    neutral: "border-line bg-white/[0.025] text-muted",
    positive: "border-mint/25 bg-mint/[0.07] text-mint/90",
    warning: "border-amber/25 bg-amber/[0.07] text-amber/90",
    negative: "border-coral/25 bg-coral/[0.07] text-coral/90",
    info: "border-brand/25 bg-brand/[0.06] text-brand/90",
  } as const;
  return (
    <div className={cn("flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed", tones[tone], className)}>
      {Icon ? <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : null}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
