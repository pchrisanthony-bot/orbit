import { formatDateShort } from "@/lib/format";
import type { QcComparisonRow, QcHistoryPoint, QcHistorySummary, QcObservation } from "./types";

export const MIN_QC_HISTORY_POINTS = 3;

function computeMedian(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return Math.round(sorted[mid] * 100) / 100;
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 100) / 100;
}

/**
 * Summarizes real/user-reported/open-data observations for a quick-commerce
 * item without mixing variants silently or fabricating discount predictions.
 */
export function summarizeQcHistory(
  observations: QcObservation[],
  options?: { variant?: string | null },
): QcHistorySummary {
  const variantSet = new Set<string>();
  for (const obs of observations) {
    variantSet.add(obs.variant.trim() || "Standard");
  }
  const availableVariants = Array.from(variantSet).sort((a, b) => a.localeCompare(b));

  const requestedVariant = options?.variant?.trim() || null;
  const filtered = requestedVariant
    ? observations.filter((obs) => (obs.variant.trim() || "Standard").toLowerCase() === requestedVariant.toLowerCase())
    : observations;

  const sortedByTime = [...filtered].sort(
    (a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime(),
  );

  const points: QcHistoryPoint[] = sortedByTime.map((obs) => ({
    id: obs.id,
    observedAt: obs.observedAt,
    dateLabel: formatDateShort(obs.observedAt),
    price: obs.listedPrice,
    mrp: obs.mrp,
    retailer: obs.retailer,
    variant: obs.variant.trim() || "Standard",
    pincode: obs.pincode,
    sourceLabel: obs.sourceLabel,
    dataFreshness: obs.dataFreshness,
    verificationStatus: obs.verificationStatus,
  }));

  const prices = sortedByTime.map((obs) => obs.listedPrice).sort((a, b) => a - b);
  const count = sortedByTime.length;

  return {
    variantFilter: requestedVariant,
    availableVariants,
    observationCount: count,
    hasEnoughHistory: count >= MIN_QC_HISTORY_POINTS,
    minimumRequired: MIN_QC_HISTORY_POINTS,
    firstObservedAt: count > 0 ? sortedByTime[0].observedAt : null,
    lastObservedAt: count > 0 ? sortedByTime[count - 1].observedAt : null,
    latestPrice: count > 0 ? sortedByTime[count - 1].listedPrice : null,
    lowestPrice: prices.length > 0 ? prices[0] : null,
    highestPrice: prices.length > 0 ? prices[prices.length - 1] : null,
    averagePrice:
      prices.length > 0 ? Math.round((prices.reduce((acc, p) => acc + p, 0) / prices.length) * 100) / 100 : null,
    medianPrice: computeMedian(prices),
    points,
  };
}

/**
 * Compares the latest recorded observation per (retailer, variant, pincode)
 * slot so prices across platforms and locations stay transparent.
 */
export function compareQcObservations(observations: QcObservation[]): QcComparisonRow[] {
  const slots = new Map<string, { latest: QcObservation; count: number }>();

  for (const obs of observations) {
    const variant = obs.variant.trim() || "Standard";
    const pin = obs.pincode?.trim() || "";
    const key = `${obs.retailer.toLowerCase()}::${variant.toLowerCase()}::${pin}`;
    const existing = slots.get(key);
    if (!existing) {
      slots.set(key, { latest: obs, count: 1 });
    } else {
      existing.count += 1;
      if (new Date(obs.observedAt).getTime() >= new Date(existing.latest.observedAt).getTime()) {
        existing.latest = obs;
      }
    }
  }

  const rows = Array.from(slots.entries()).map(([key, entry]) => ({
    key,
    retailer: entry.latest.retailer,
    variant: entry.latest.variant.trim() || "Standard",
    pincode: entry.latest.pincode,
    listedPrice: entry.latest.listedPrice,
    mrp: entry.latest.mrp,
    discountText: entry.latest.discountText,
    observedAt: entry.latest.observedAt,
    sourceLabel: entry.latest.sourceLabel,
    captureMethod: entry.latest.captureMethod,
    dataFreshness: entry.latest.dataFreshness,
    verificationStatus: entry.latest.verificationStatus,
    confidence: entry.latest.confidence,
    observationCountInSlot: entry.count,
    isLowestCurrent: false,
  }));

  rows.sort((a, b) => a.listedPrice - b.listedPrice || new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime());

  if (rows.length > 0) {
    const lowest = rows[0].listedPrice;
    for (const row of rows) {
      if (row.listedPrice === lowest) row.isLowestCurrent = true;
    }
  }

  return rows;
}
