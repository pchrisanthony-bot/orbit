import { formatINR, formatPercent } from "@/lib/format";
import { MIN_OBSERVATIONS_FOR_ANALYSIS, MIN_OBSERVATIONS_FOR_BUY, type PriceStats } from "./price";

export type PriceAction = "BUY_NOW" | "WAIT" | "TRACK_PRICE" | "INSUFFICIENT_DATA";
export type RecommendationConfidence = "high" | "medium" | "low";

export interface UpcomingSale {
  name: string;
  startsOn: string;
  verified: boolean;
}

export interface PriceRecommendation {
  action: PriceAction;
  label: string;
  tone: "positive" | "warning" | "neutral" | "muted";
  summary: string;
  reasons: string[];
  confidence: RecommendationConfidence;
  confidenceLabel: string;
  windowDays: number;
  currentPrice: number;
  median: number;
  lowest: number;
  highest: number;
  observations: number;
  withinBudget: boolean;
  budgetRemaining: number | null;
  targetPrice: number | null;
  lastUpdated: string;
  dataSource: string;
  upcomingSale: UpcomingSale | null;
}

export const ACTION_META: Record<
  PriceAction,
  { label: string; tone: PriceRecommendation["tone"]; short: string }
> = {
  BUY_NOW: { label: "Buy now", tone: "positive", short: "Attractive vs. observed history" },
  WAIT: { label: "Wait", tone: "warning", short: "Currently above its usual price" },
  TRACK_PRICE: { label: "Track price", tone: "neutral", short: "No clear signal yet" },
  INSUFFICIENT_DATA: { label: "Not enough data", tone: "muted", short: "Build more price history first" },
};

function confidenceFor(stats: PriceStats): RecommendationConfidence {
  if (stats.observations >= 90 && stats.volatilityPct <= 15) return "high";
  if (stats.observations >= MIN_OBSERVATIONS_FOR_BUY) return "medium";
  return "low";
}

function daysUntil(dateKey: string, now: Date): number | null {
  const target = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - now.getTime()) / 86_400_000);
}

/**
 * Explainable, rule-based purchase timing engine.
 *
 * Rules are evaluated in a strict order:
 *  1. Too little history → INSUFFICIENT_DATA (never guess).
 *  2. Doesn't fit the category budget → TRACK_PRICE (never call an unaffordable
 *     item a "buy", regardless of how good the price looks).
 *  3. Price above its usual observed range / verified upcoming sale → WAIT.
 *  4. Priced near its observed low or materially below median → BUY_NOW.
 *  5. Everything else → TRACK_PRICE.
 *
 * No future price is ever predicted and no discount is invented.
 */
export function evaluatePriceRecommendation(input: {
  currentPrice: number;
  stats: PriceStats;
  withinBudget: boolean;
  budgetRemaining: number | null;
  categoryLabel?: string;
  targetPrice?: number | null;
  upcomingSale?: UpcomingSale | null;
  lastUpdated: string;
  dataSource: string;
  now?: Date;
}): PriceRecommendation {
  const now = input.now ?? new Date();
  const current = Math.max(0, Math.round(input.currentPrice));
  const stats = input.stats;
  const confidence = stats.hasData ? confidenceFor(stats) : "low";
  const windowDays = stats.windowDays;
  const targetPrice = input.targetPrice !== undefined && input.targetPrice !== null ? Math.round(input.targetPrice) : null;
  const category = input.categoryLabel ?? "category";
  const budgetRemaining = input.budgetRemaining === null ? null : Math.max(0, Math.round(input.budgetRemaining ?? 0));

  const base = {
    confidence,
    confidenceLabel: confidence[0].toUpperCase() + confidence.slice(1),
    windowDays,
    currentPrice: current,
    median: stats.median,
    lowest: stats.lowest,
    highest: stats.highest,
    observations: stats.observations,
    withinBudget: input.withinBudget,
    budgetRemaining,
    targetPrice,
    lastUpdated: input.lastUpdated,
    dataSource: input.dataSource,
    upcomingSale: input.upcomingSale ?? null,
  };

  // 1 — Insufficient data
  if (!stats.hasData || !stats.sufficient || stats.median <= 0) {
    return {
      ...base,
      action: "INSUFFICIENT_DATA",
      ...ACTION_META.INSUFFICIENT_DATA,
      summary: `We only have ${stats.observations} recorded price observation${stats.observations === 1 ? "" : "s"} for this listing. That isn't enough to make an honest buy-or-wait call.`,
      reasons: [
        `At least ${MIN_OBSERVATIONS_FOR_ANALYSIS} observed prices are needed for analysis; this listing has ${stats.observations}.`,
        "No discount or future price is assumed. Track the product to build its price history.",
      ],
    };
  }

  const vsMedian = stats.vsMedianPct;
  const medianExplanation =
    vsMedian === 0
      ? `It is in line with its observed ${windowDays}-day median of ${formatINR(stats.median)}.`
      : `It is ${formatPercent(Math.abs(vsMedian), { decimals: 1 })} ${vsMedian > 0 ? "above" : "below"} its observed ${windowDays}-day median of ${formatINR(stats.median)}.`;
  const lowExplanation = `The lowest price recorded in this window is ${formatINR(stats.lowest)}; the highest is ${formatINR(stats.highest)}.`;
  const targetReason =
    targetPrice !== null
      ? current <= targetPrice
        ? `The current price is at or below your ${formatINR(targetPrice)} target.`
        : `The current price is ${formatINR(Math.max(0, current - targetPrice))} above your ${formatINR(targetPrice)} target.`
      : null;

  // 2 — Affordability guard (never recommend using emergency savings or ignoring budget)
  if (!input.withinBudget) {
    const gap = budgetRemaining !== null ? Math.max(0, current - budgetRemaining) : null;
    return {
      ...base,
      action: "TRACK_PRICE",
      ...ACTION_META.TRACK_PRICE,
      summary:
        gap !== null
          ? `The price signal isn't the blocker — your budget is. At ${formatINR(current)}, this is ${formatINR(gap)} above your remaining ${category.toLowerCase()} budget of ${formatINR(budgetRemaining ?? 0)}. Track it or save toward it instead.`
          : `This purchase doesn't fit your remaining ${category.toLowerCase()} budget right now, so it isn't a buy recommendation today.`,
      reasons: [
        medianExplanation,
        lowExplanation,
        gap !== null
          ? `${formatINR(current)} exceeds your remaining ${category.toLowerCase()} budget by ${formatINR(gap)}. We won't suggest using your emergency fund.`
          : `${formatINR(current)} is outside your remaining ${category.toLowerCase()} budget.`,
        ...(targetReason ? [targetReason] : []),
      ],
    };
  }

  // Verified upcoming sale — only considered when explicitly verified
  const sale = input.upcomingSale && input.upcomingSale.verified ? input.upcomingSale : null;
  const saleDays = sale ? daysUntil(sale.startsOn, now) : null;
  const usableSale = sale && saleDays !== null && saleDays >= 0 && saleDays <= 60 ? sale : null;

  // 3 — WAIT conditions
  const aboveUsual = current > stats.median * 1.03;
  const recurringDiscounts = current > stats.lowest * 1.06 && stats.discountFrequencyPct >= 8;
  const notAtLowest = current > stats.lowest * 1.03;

  if (aboveUsual) {
    return {
      ...base,
      action: "WAIT",
      ...ACTION_META.WAIT,
      summary: `At ${formatINR(current)}, this listing is above its usual observed price. ${medianExplanation} Similar lower prices have been recorded before, so waiting is reasonable if you don't need it immediately.`,
      reasons: [
        medianExplanation,
        lowExplanation,
        `Prices in this history were at least 5% below the median on ${stats.discountFrequencyPct.toFixed(1)}% of recorded days.`,
        ...(targetReason ? [targetReason] : []),
        "This is based on past observations, not a promise that the price will fall.",
      ],
    };
  }

  if (recurringDiscounts) {
    return {
      ...base,
      action: "WAIT",
      ...ACTION_META.WAIT,
      summary: `The current ${formatINR(current)} is ${formatPercent(stats.vsLowPct, { decimals: 1 })} above the observed low, and this listing has repeatedly traded lower. Consider tracking it before you buy.`,
      reasons: [
        highLowReason(current, stats),
        `Prices were at least 5% below the median on ${stats.discountFrequencyPct.toFixed(1)}% of recorded days.`,
        ...(targetReason ? [targetReason] : []),
        "Waiting is a suggestion based on observed history; no future price is guaranteed.",
      ],
    };
  }

  if (usableSale && notAtLowest) {
    return {
      ...base,
      action: "WAIT",
      ...ACTION_META.WAIT,
      summary: `${sale!.name} is a verified upcoming sale starting in ${saleDays} day${saleDays === 1 ? "" : "s"}. Since today's price is not at its observed low, it makes sense to wait if the purchase can wait.`,
      reasons: [
        medianExplanation,
        `Verified sale: ${sale!.name} starts on ${sale!.startsOn}.`,
        "No sale price is assumed — only the verified event date is used.",
        ...(targetReason ? [targetReason] : []),
      ],
    };
  }

  // 4 — BUY_NOW
  const nearLowest = current <= stats.lowest * 1.02;
  const materiallyBelowMedian = current <= stats.median * 0.95;
  const notAboveMedian = current <= stats.median + 0.5;
  const enoughForBuy = stats.observations >= MIN_OBSERVATIONS_FOR_BUY;

  if (enoughForBuy && (nearLowest || materiallyBelowMedian) && notAboveMedian) {
    const lowLine = nearLowest
      ? `The current price is at or within 2% of the lowest observed price in the ${windowDays}-day window (${formatINR(stats.lowest)}).`
      : `The current price is ${formatPercent(Math.abs(vsMedian), { decimals: 1 })} below the observed ${windowDays}-day median.`;
    return {
      ...base,
      action: "BUY_NOW",
      ...ACTION_META.BUY_NOW,
      summary: `At ${formatINR(current)}, this is a strong observed price and it fits your remaining ${category.toLowerCase()} budget${budgetRemaining !== null ? ` (${formatINR(budgetRemaining)} before this purchase)` : ""}.`,
      reasons: [
        lowLine,
        medianExplanation,
        lowExplanation,
        `Observed on ${stats.observations} days with ${stats.volatilityPct.toFixed(1)}% volatility — enough history for a ${base.confidenceLabel.toLowerCase()}-confidence call.`,
        `Fits your remaining ${category.toLowerCase()} budget${budgetRemaining !== null ? `, leaving ${formatINR(Math.max(0, budgetRemaining - current))}` : ""}.`,
        ...(targetReason ? [targetReason] : []),
        "A good observed price is not a guarantee; buy only if you need the product now.",
      ],
    };
  }

  // 5 — TRACK_PRICE
  const reasons: string[] = [medianExplanation, lowExplanation];
  if (!enoughForBuy && (nearLowest || materiallyBelowMedian)) {
    reasons.unshift(
      `The price looks attractive, but ${stats.observations} observations is fewer than the ${MIN_OBSERVATIONS_FOR_BUY} we want before a buy call.`,
    );
  }
  if (targetReason) reasons.push(targetReason);
  reasons.push("No verifiable discount or sale event creates a stronger signal right now.");

  const summary =
    targetPrice !== null && current <= targetPrice
      ? `Your ${formatINR(targetPrice)} target has been reached, but the historical signal is not strong enough for a buy-now call. Keep tracking or buy only if you need it now.`
      : targetPrice !== null
        ? `At ${formatINR(current)}, this is close to its usual observed price and still ${formatINR(Math.max(0, current - targetPrice))} above your ${formatINR(targetPrice)} target. Keep tracking.`
        : `At ${formatINR(current)}, this is close to its usual observed price. There is no clear discount signal yet — set a target price and let ORBIT watch it.`;

  return {
    ...base,
    action: "TRACK_PRICE",
    ...ACTION_META.TRACK_PRICE,
    summary,
    reasons,
  };
}

function highLowReason(current: number, stats: PriceStats): string {
  const vsMedian = Math.abs(stats.vsMedianPct);
  const medianSide = stats.vsMedianPct > 0.005 ? "above" : stats.vsMedianPct < -0.005 ? "below" : "in line with";
  return `At ${formatINR(current)}, the price is ${formatPercent(Math.max(0, stats.vsLowPct), { decimals: 1 })} above the observed low of ${formatINR(stats.lowest)} and ${formatPercent(vsMedian, { decimals: 1 })} ${medianSide} the median of ${formatINR(stats.median)}.`;
}
