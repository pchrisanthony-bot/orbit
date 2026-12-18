import { formatINR, formatPercent, pluralize } from "@/lib/format";
import type { PriceStats } from "@/lib/intelligence/price";
import type { ProductRanking, RankingFactor, ShoppingPreferences } from "@/lib/catalog/types";

export interface ProductRankInput {
  /** Listed price of the selected offer, used for price-history comparison. */
  listingPrice: number;
  /** Price + shipping. Used for budget fit. */
  totalCost: number;
  categoryRemaining: number;
  categoryLabel: string;
  rating: number;
  reviewCount: number;
  stats: PriceStats;
  availability: "in_stock" | "out_of_stock";
  deliveryDays: number;
  brand: string;
  category: string;
  colors: string[];
  gender: "men" | "women" | "unisex";
  condition: "new" | "refurbished";
  trendScore: number;
  trendLabel: string;
  trendCategory: string;
  preference: ShoppingPreferences;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function shortCount(count: number): string {
  if (count >= 1000) return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k`;
  return String(count);
}

/**
 * Transparent organic ranking model (0–100). Commission or sponsorship is
 * intentionally not an input, so affiliate economics can never move organic
 * recommendations. Sponsored placements, if ever added, must be separate and
 * labelled.
 */
export function rankProduct(input: ProductRankInput): ProductRanking {
  const fits = input.totalCost <= input.categoryRemaining;
  const leftover = Math.max(0, input.categoryRemaining - input.totalCost);
  const pref = input.preference;

  // 1 — Budget fit (30%)
  const budgetScore = fits ? 1 : 0;
  const budgetFactor: RankingFactor = {
    key: "budget",
    label: "Budget fit",
    score: budgetScore,
    weight: 0.3,
    weighted: budgetScore * 0.3,
    detail: fits
      ? `Fits your remaining ${input.categoryLabel.toLowerCase()} budget with ${formatINR(leftover)} left`
      : `${formatINR(Math.max(0, input.totalCost - input.categoryRemaining))} above your remaining ${input.categoryLabel.toLowerCase()} budget`,
  };

  // 2 — Preference relevance (20%)
  let relevance = 0.45;
  let relevanceDetail = "No specific preference matched; ranked on overall merit";
  const prefReasons: string[] = [];
  if (pref.brands.some((brand) => brand.toLowerCase() === input.brand.toLowerCase())) {
    relevance += 0.25;
    prefReasons.push(`preferred brand ${input.brand}`);
  }
  if (pref.categories.includes(input.category)) {
    relevance += 0.2;
    prefReasons.push(`followed category ${input.categoryLabel}`);
  }
  if (pref.colors.some((color) => input.colors.some((item) => item.toLowerCase() === color.toLowerCase()))) {
    relevance += 0.1;
    prefReasons.push("a colour you like");
  }
  if (pref.gender !== "any" && pref.gender !== "unisex" && (input.gender === pref.gender || input.gender === "unisex")) {
    relevance += 0.05;
  }
  if (relevance > 0.45 && prefReasons.length > 0) {
    relevanceDetail = `Matches ${prefReasons.join(", ")}`;
  } else if (pref.gender !== "any" && !prefReasons.length) {
    relevanceDetail = "Style preference accounted for";
  }
  relevance = clamp01(relevance);
  const relevanceFactor: RankingFactor = {
    key: "relevance",
    label: "Product relevance",
    score: relevance,
    weight: 0.2,
    weighted: relevance * 0.2,
    detail: relevanceDetail,
  };

  // 3 — Rating quality (15%)
  const ratingScore = input.rating > 0 ? clamp01((input.rating - 3.2) / 1.8) : 0.5;
  const ratingFactor: RankingFactor = {
    key: "rating",
    label: "Rating quality",
    score: ratingScore,
    weight: 0.15,
    weighted: ratingScore * 0.15,
    detail:
      input.rating > 0
        ? `Rated ${input.rating.toFixed(1)}/5 from ${pluralize(input.reviewCount, "review")}`
        : "No rating data yet",
  };

  // 4 — Price competitiveness vs. its own 90-day history (20%)
  let priceScore = 0.5;
  let priceDetail = "Price history unavailable";
  if (input.stats.hasData && input.stats.median > 0) {
    if (input.stats.highest <= input.stats.lowest) {
      priceScore = 0.65;
    } else {
      priceScore = clamp01(
        (input.stats.highest - input.listingPrice) / (input.stats.highest - input.stats.lowest),
      );
    }
    if (input.listingPrice <= input.stats.lowest * 1.02) {
      priceScore = 1;
      priceDetail = "At its observed 90-day low";
    } else if (input.listingPrice <= input.stats.median * 0.95) {
      priceDetail = `${formatPercent(Math.abs(input.stats.vsMedianPct), { decimals: 1 })} below its 90-day median`;
    } else if (input.listingPrice >= input.stats.median * 1.03) {
      priceDetail = `${formatPercent(Math.abs(input.stats.vsMedianPct), { decimals: 1 })} above its 90-day median`;
    } else {
      priceDetail = "Close to its usual 90-day price";
    }
  }
  const priceFactor: RankingFactor = {
    key: "price",
    label: "Price competitiveness",
    score: priceScore,
    weight: 0.2,
    weighted: priceScore * 0.2,
    detail: priceDetail,
  };

  // 5 — Availability, delivery and condition (10%)
  const deliveryScore =
    input.deliveryDays <= 2 ? 1 : input.deliveryDays <= 4 ? 0.8 : input.deliveryDays <= 7 ? 0.6 : 0.4;
  const availabilityScore =
    input.availability === "in_stock" ? 0.6 + 0.4 * deliveryScore : 0;
  const conditionNote = input.condition === "refurbished" ? "Refurbished unit" : "New condition";
  const availabilityFactor: RankingFactor = {
    key: "availability",
    label: "Availability & quality",
    score: availabilityScore,
    weight: 0.1,
    weighted: availabilityScore * 0.1,
    detail:
      input.availability === "in_stock"
        ? `In stock · delivery in ${pluralize(input.deliveryDays, "day")} · ${conditionNote}`
        : `Out of stock · ${conditionNote}`,
  };

  // 6 — Trend signal (5%, demo data only)
  const trendScore = clamp01(input.trendScore / 100);
  const trendFactor: RankingFactor = {
    key: "trend",
    label: "Trend signal",
    score: trendScore,
    weight: 0.05,
    weighted: trendScore * 0.05,
    detail: `${input.trendLabel} interest in ${input.trendCategory} (simulated demo signal)`,
  };

  const factors = [
    budgetFactor,
    relevanceFactor,
    ratingFactor,
    priceFactor,
    availabilityFactor,
    trendFactor,
  ];
  const score = Math.round(clamp01(factors.reduce((total, factor) => total + factor.weighted, 0)) * 1000) / 10;

  const reasons: string[] = [];
  if (fits) reasons.push(budgetFactor.detail);
  else reasons.push(`${budgetFactor.detail} — save for it or pick an option within budget`);
  if (prefReasons.length > 0) reasons.push(`Matches your ${prefReasons.join(", ")}`);
  reasons.push(priceDetail);
  if (input.rating >= 4.3) {
    reasons.push(`Rated ${input.rating.toFixed(1)}/5 by ${shortCount(input.reviewCount)} shoppers`);
  }
  if (input.availability === "in_stock" && input.deliveryDays <= 2) reasons.push("In stock with fast delivery");
  if (input.trendLabel === "Rising") reasons.push(`Rising demo demand signal in ${input.trendCategory}`);

  return { score, factors, reasons };
}
