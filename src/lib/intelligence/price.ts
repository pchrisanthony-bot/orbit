export interface PriceHistoryPoint {
  date: string;
  recordedAt: string;
  price: number;
  availability: string;
  source?: string;
}

export interface PriceStats {
  windowDays: number;
  hasData: boolean;
  observations: number;
  current: number;
  lowest: number;
  highest: number;
  average: number;
  median: number;
  stdDev: number;
  volatilityPct: number;
  /** Share of observations priced at least 5% below the window median. */
  discountFrequencyPct: number;
  vsMedianPct: number;
  vsLowPct: number;
  vsHighPct: number;
  firstRecordedAt: string | null;
  latestRecordedAt: string | null;
  sufficient: boolean;
}

export const MIN_OBSERVATIONS_FOR_ANALYSIS = 21;
export const MIN_OBSERVATIONS_FOR_BUY = 45;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function emptyPriceStats(windowDays: number): PriceStats {
  return {
    windowDays,
    hasData: false,
    observations: 0,
    current: 0,
    lowest: 0,
    highest: 0,
    average: 0,
    median: 0,
    stdDev: 0,
    volatilityPct: 0,
    discountFrequencyPct: 0,
    vsMedianPct: 0,
    vsLowPct: 0,
    vsHighPct: 0,
    firstRecordedAt: null,
    latestRecordedAt: null,
    sufficient: false,
  };
}

/**
 * Historical price analytics over a rolling window ending at `referenceDate`.
 * Only observations from the same listing/variant should be passed in.
 */
export function calculatePriceStats(
  points: PriceHistoryPoint[],
  windowDays: number,
  referenceDate: Date = new Date(),
): PriceStats {
  const cutoff = referenceDate.getTime() - windowDays * 86_400_000;
  const window = points
    .map((point) => ({ ...point, timestamp: new Date(point.recordedAt).getTime() }))
    .filter((point) => Number.isFinite(point.timestamp) && point.timestamp >= cutoff && point.timestamp <= referenceDate.getTime() + 86_400_000)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (window.length === 0) return emptyPriceStats(windowDays);

  const prices = window.map((point) => point.price);
  const current = prices[prices.length - 1];
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const average = prices.reduce((total, price) => total + price, 0) / prices.length;
  const medianPrice = median(prices);
  const variance = prices.reduce((total, price) => total + (price - average) ** 2, 0) / prices.length;
  const stdDev = Math.sqrt(variance);
  const discountObservations = prices.filter((price) => price <= medianPrice * 0.95).length;

  return {
    windowDays,
    hasData: true,
    observations: prices.length,
    current,
    lowest,
    highest,
    average: round2(average),
    median: round2(medianPrice),
    stdDev: round2(stdDev),
    volatilityPct: average > 0 ? round2((stdDev / average) * 100) : 0,
    discountFrequencyPct: prices.length > 0 ? round2((discountObservations / prices.length) * 100) : 0,
    vsMedianPct: medianPrice > 0 ? round2(((current - medianPrice) / medianPrice) * 100) : 0,
    vsLowPct: lowest > 0 ? round2(((current - lowest) / lowest) * 100) : 0,
    vsHighPct: highest > 0 ? round2(((current - highest) / highest) * 100) : 0,
    firstRecordedAt: window[0].recordedAt,
    latestRecordedAt: window[window.length - 1].recordedAt,
    sufficient: prices.length >= MIN_OBSERVATIONS_FOR_ANALYSIS,
  };
}

/** Limits a full history to the last N days for chart display. */
export function sliceHistory(
  points: PriceHistoryPoint[],
  windowDays: number,
  referenceDate: Date = new Date(),
): PriceHistoryPoint[] {
  const cutoff = referenceDate.getTime() - windowDays * 86_400_000;
  return points
    .filter((point) => new Date(point.recordedAt).getTime() >= cutoff)
    .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());
}

/** Compact description of where the current price sits in its observed range. */
export function pricePosition(
  current: number,
  stats: PriceStats,
): { label: string; tone: "positive" | "warning" | "neutral" | "muted" } {
  if (!stats.hasData || stats.median <= 0) return { label: "No price history", tone: "muted" };
  if (current <= stats.lowest * 1.02) return { label: `${stats.windowDays}-day low`, tone: "positive" };
  if (current >= stats.highest * 0.98) return { label: `${stats.windowDays}-day high`, tone: "warning" };
  if (current <= stats.median * 0.95) {
    return { label: `${Math.abs(Math.round(stats.vsMedianPct))}% below median`, tone: "positive" };
  }
  if (current >= stats.median * 1.03) {
    return { label: `${Math.round(stats.vsMedianPct)}% above median`, tone: "warning" };
  }
  return { label: "Near usual price", tone: "neutral" };
}
