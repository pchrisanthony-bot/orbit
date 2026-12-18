import type { PriceHistoryPoint } from "@/lib/intelligence/price";
import type { PricingProfile } from "@/lib/demo/catalog";

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Rounds to a familiar retail-looking price ending in 9. */
export function roundRetailPrice(value: number): number {
  if (value < 500) return Math.max(9, Math.round(value / 10) * 10 - 1);
  return Math.max(99, Math.round(value / 100) * 100 - 1);
}

export function demoListingId(productId: string, retailerId: string): string {
  return `${productId}__${retailerId}`;
}

export function demoListingUrl(retailerId: string, listingId: string): string {
  return `/demo-store/${retailerId}/${listingId}`;
}

function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export interface DemoSeriesInput {
  listingId: string;
  currentPrice: number;
  mrp: number;
  pricingProfile: PricingProfile;
  days?: number;
  endDate?: Date;
}

/**
 * Generates a deterministic, clearly simulated price history for a demo
 * listing. The last observation always equals the listing's current price.
 *
 * Profiles:
 *  - deal  → current price sits ~13–15% below the typical simulated price
 *  - fair  → current price sits around the typical simulated price
 *  - high  → current price sits ~9–11% above the typical simulated price
 */
export function generateDemoPriceHistory(input: DemoSeriesInput): PriceHistoryPoint[] {
  const days = input.days ?? 180;
  const endDate = input.endDate ?? new Date();
  const rng = mulberry32(hashString(input.listingId));
  const currentPrice = Math.max(1, Math.round(input.currentPrice));
  const mrp = Math.max(currentPrice, Math.round(input.mrp || currentPrice * 1.3));

  // How far above/below the current price the typical simulated price sits.
  const typicalMultiplier = input.pricingProfile === "deal" ? 1.16 : input.pricingProfile === "high" ? 0.91 : 1.0;
  const typical = currentPrice * typicalMultiplier;

  // Price is moved from typical to current over the last 12 days.
  const startDrift = 1 / typicalMultiplier;
  const driftDays = 12;

  // Simulated promotional windows (days ago they started, duration, depth).
  const windows: { daysAgo: number; duration: number; depth: number }[] = [];
  if (input.pricingProfile === "fair") {
    windows.push({ daysAgo: 44 + Math.floor(rng() * 10), duration: 3, depth: 0.92 + rng() * 0.03 });
    windows.push({ daysAgo: 128 + Math.floor(rng() * 8), duration: 4, depth: 0.9 + rng() * 0.03 });
  } else {
    windows.push({ daysAgo: 9 + Math.floor(rng() * 6), duration: 4 + Math.floor(rng() * 2), depth: 0.88 + rng() * 0.04 });
    windows.push({ daysAgo: 45 + Math.floor(rng() * 12), duration: 4 + Math.floor(rng() * 2), depth: 0.88 + rng() * 0.04 });
    windows.push({ daysAgo: 92 + Math.floor(rng() * 8), duration: 4, depth: 0.89 + rng() * 0.4 * 0.1 });
    windows.push({ daysAgo: 138 + Math.floor(rng() * 10), duration: 5, depth: 0.9 + rng() * 0.03 });
  }

  const saleFactor = new Array<number>(days).fill(1);
  for (const window of windows) {
    const endIndex = days - 1 - window.daysAgo;
    const startIndex = Math.max(0, endIndex - window.duration + 1);
    for (let i = startIndex; i <= endIndex && i < days; i += 1) {
      saleFactor[i] = Math.min(saleFactor[i], window.depth);
    }
  }

  const phase = rng() * Math.PI * 2;
  const period = 52 + rng() * 28;
  const waveAmplitude = 0.008 + rng() * 0.008;

  const points: PriceHistoryPoint[] = [];
  for (let i = 0; i < days; i += 1) {
    const t = i / (days - 1);
    const wave = Math.sin((i / period) * Math.PI * 2 + phase) * waveAmplitude;
    const noise = (rng() - 0.5) * 0.026;
    const progress = smoothstep((i - (days - 1 - driftDays)) / driftDays);
    const drift = 1 + (startDrift - 1) * progress;
    let price = typical * (1 + wave + noise) * saleFactor[i] * drift;
    if (i === days - 1) {
      price = currentPrice;
    } else {
      price = roundRetailPrice(Math.min(mrp, Math.max(currentPrice * 0.5, price)));
    }
    const date = new Date(endDate.getTime() - (days - 1 - i) * 86_400_000);
    points.push({
      date: date.toISOString().slice(0, 10),
      recordedAt: date.toISOString(),
      price,
      availability: "in_stock",
      source: "demo",
    });
  }
  return points;
}

/** Deterministic simulated next observation for the demo "price refresh". */
export function simulateNextDemoPrice(input: {
  listingId: string;
  currentPrice: number;
  medianPrice: number;
  mrp: number;
  step: number;
}): number {
  const rng = mulberry32(hashString(`${input.listingId}:${input.step}`));
  const anchor = input.medianPrice > 0 ? input.medianPrice : input.currentPrice;
  const reversion = anchor * 0.72 + input.currentPrice * 0.28;
  const noise = 0.975 + rng() * 0.05;
  const flashSale = rng() < 0.16 ? 0.9 : 1;
  const next = roundRetailPrice(Math.min(input.mrp, Math.max(anchor * 0.8, reversion * noise * flashSale)));
  if (next === input.currentPrice) {
    // Nudge so every simulated refresh produces a visible new observation,
    // staying on the retail price grid (values ending in 9 or 99).
    const step = input.currentPrice >= 500 ? 100 : 10;
    const lower = roundRetailPrice(Math.max(0, input.currentPrice - step / 2));
    if (lower !== input.currentPrice && lower >= 9 && lower <= input.mrp) return lower;
    const upper = roundRetailPrice(input.currentPrice + step);
    if (upper !== input.currentPrice && upper <= input.mrp) return upper;
    if (lower !== input.currentPrice && lower >= 9) return lower;
    return next;
  }
  return next;
}

/** Rounds an ISO timestamp down to a readable date key in local time. */
export function localDateKey(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
