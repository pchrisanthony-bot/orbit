import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrCompactFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Formats a rupee amount, e.g. ₹14,060. Pass `decimals` for exact values. */
export function formatINR(value: number, options?: { decimals?: number; compact?: boolean }): string {
  if (!Number.isFinite(value)) return "₹0";
  const sign = value < 0 ? "−" : "";
  const absolute = Math.abs(value);
  if (options?.compact && absolute >= 100000) {
    return `${sign}${inrCompactFormatter.format(absolute).replace("₹", "₹")}`;
  }
  if (options?.decimals && options.decimals > 0) {
    const formatted = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: options.decimals,
      maximumFractionDigits: options.decimals,
    }).format(absolute);
    return `${sign}${formatted}`;
  }
  return `${sign}${inrFormatter.format(Math.round(absolute))}`;
}

/** Signed format for deltas: +₹1,200 / −₹400 */
export function formatSignedINR(value: number): string {
  if (Math.round(value) === 0) return formatINR(0);
  return `${value > 0 ? "+" : "−"}${formatINR(Math.abs(value))}`;
}

export function formatPercent(value: number, options?: { decimals?: number; signed?: boolean }): string {
  if (!Number.isFinite(value)) return "0%";
  const decimals = options?.decimals ?? 0;
  const rounded = Number(value.toFixed(decimals));
  if (options?.signed && rounded > 0) return `+${value.toFixed(decimals)}%`;
  if (rounded < 0) return `−${Math.abs(value).toFixed(decimals)}%`;
  return `${value.toFixed(decimals)}%`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Parse a user-entered number; blank or invalid input becomes `fallback`. */
export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string") {
    const cleaned = value.replace(/[₹,\s]/g, "");
    if (cleaned === "") return fallback;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function roundRupee(value: number): number {
  return Math.round(value);
}

// ── Dates (stored as YYYY-MM-DD in local time) ────────────────

export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function toMonthKey(date: Date = new Date()): string {
  return toDateKey(date).slice(0, 7);
}

export function monthKeyFromDateKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(date.getDate(), lastDay));
  return next;
}

export function startOfMonth(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function endOfMonth(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

export function previousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(y, m - 2, 1);
  return toMonthKey(date);
}

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
}

/** Whole calendar months remaining until a target date. Returns 0 if the date has passed. */
export function monthsUntil(targetDate: Date, from: Date = new Date()): number {
  if (targetDate <= from) return 0;
  let months = (targetDate.getFullYear() - from.getFullYear()) * 12 + (targetDate.getMonth() - from.getMonth());
  if (targetDate.getDate() < from.getDate()) months -= 1;
  return Math.max(0, months);
}

export function formatDateShort(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T00:00:00` : value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function formatDateDay(value: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T00:00:00` : value) : value;
  return new Intl.DateTimeFormat("en-IN", options ?? { day: "numeric", month: "short" }).format(date);
}

export function timeAgo(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDateShort(date);
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
