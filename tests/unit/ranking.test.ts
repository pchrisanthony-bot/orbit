import { describe, expect, it } from "vitest";
import { rankProduct, type ProductRankInput } from "@/lib/intelligence/ranking";
import type { PriceStats } from "@/lib/intelligence/price";
import { EMPTY_SHOPPING_PREFERENCES, type ShoppingPreferences } from "@/lib/catalog/types";

function stats(overrides: Partial<PriceStats> = {}): PriceStats {
  return {
    windowDays: 90,
    hasData: true,
    observations: 91,
    current: 1_000,
    lowest: 800,
    highest: 1_200,
    average: 1_000,
    median: 1_000,
    stdDev: 80,
    volatilityPct: 8,
    discountFrequencyPct: 10,
    vsMedianPct: 0,
    vsLowPct: 25,
    vsHighPct: -16.67,
    firstRecordedAt: "2026-01-01T00:00:00.000Z",
    latestRecordedAt: "2026-04-01T00:00:00.000Z",
    sufficient: true,
    ...overrides,
  };
}

function input(overrides: Partial<ProductRankInput> = {}): ProductRankInput {
  return {
    listingPrice: 800,
    totalCost: 800,
    categoryRemaining: 1_000,
    categoryLabel: "Clothing",
    rating: 4.6,
    reviewCount: 2_400,
    stats: stats(),
    availability: "in_stock",
    deliveryDays: 1,
    brand: "Meridian",
    category: "clothing",
    colors: ["Navy", "White"],
    gender: "men",
    condition: "new",
    trendScore: 80,
    trendLabel: "Rising",
    trendCategory: "Apparel",
    preference: EMPTY_SHOPPING_PREFERENCES,
    ...overrides,
  };
}

const FULL_PREFS: ShoppingPreferences = {
  ...EMPTY_SHOPPING_PREFERENCES,
  brands: ["meridian"],
  categories: ["clothing"],
  colors: ["navy"],
  gender: "men",
};

describe("rankProduct", () => {
  it("computes an explainable 0–100 score from six weighted factors", () => {
    const result = rankProduct(input({ preference: FULL_PREFS }));

    expect(result.factors.map((factor) => factor.key)).toEqual([
      "budget",
      "relevance",
      "rating",
      "price",
      "availability",
      "trend",
    ]);
    expect(result.factors.reduce((total, factor) => total + factor.weight, 0)).toBeCloseTo(1, 10);
    for (const factor of result.factors) {
      expect(factor.score).toBeGreaterThanOrEqual(0);
      expect(factor.score).toBeLessThanOrEqual(1);
      expect(factor.weighted).toBeCloseTo(factor.score * factor.weight, 10);
      expect(factor.detail.length).toBeGreaterThan(0);
    }

    const byKey = Object.fromEntries(result.factors.map((factor) => [factor.key, factor]));
    expect(byKey.budget.score).toBe(1);
    expect(byKey.budget.detail).toContain("₹200");
    expect(byKey.relevance.score).toBe(1);
    expect(byKey.relevance.detail).toContain("preferred brand Meridian");
    expect(byKey.relevance.detail).toContain("followed category Clothing");
    expect(byKey.relevance.detail).toContain("a colour you like");
    expect(byKey.rating.score).toBeCloseTo((4.6 - 3.2) / 1.8, 10);
    expect(byKey.rating.detail).toContain("4.6/5");
    expect(byKey.rating.detail).toContain("Rated 4.6/5 from 2400 reviews");
    expect(byKey.price.score).toBe(1);
    expect(byKey.price.detail).toContain("observed 90-day low");
    expect(byKey.availability.score).toBe(1);
    expect(byKey.availability.detail).toContain("delivery in 1 day");
    expect(byKey.trend.score).toBe(0.8);

    // 0.30 + 0.20 + 0.116667 + 0.20 + 0.10 + 0.04 = 0.956667 → 95.7
    expect(result.score).toBe(95.7);
    expect(result.reasons).toEqual(
      expect.arrayContaining([
        "Matches your preferred brand Meridian, followed category Clothing, a colour you like",
        "At its observed 90-day low",
        "Rated 4.6/5 by 2.4k shoppers",
        "In stock with fast delivery",
        "Rising demo demand signal in Apparel",
      ]),
    );
  });

  it("penalises products that do not fit the remaining category budget", () => {
    const result = rankProduct(input({ totalCost: 1_500, preference: FULL_PREFS }));
    const budget = result.factors.find((factor) => factor.key === "budget")!;

    expect(budget.score).toBe(0);
    expect(budget.detail).toContain("₹500 above your remaining clothing budget");
    expect(result.reasons[0]).toContain("save for it or pick an option within budget");
    // Losing the 0.30 budget weight drops the score by 30 points.
    expect(result.score).toBeCloseTo(65.7, 1);
  });

  it("matches the preference budget using price plus delivery, not listing price alone", () => {
    // Listing price ₹950 is under the ₹1,000 remaining but ₹950 + ₹80 shipping is not.
    const result = rankProduct(input({ listingPrice: 950, totalCost: 1_030 }));
    expect(result.factors.find((factor) => factor.key === "budget")!.score).toBe(0);
  });

  it("scores relevance from the preference profile", () => {
    const neutral = rankProduct(input({ preference: EMPTY_SHOPPING_PREFERENCES }));
    const relevance = neutral.factors.find((factor) => factor.key === "relevance")!;
    expect(relevance.score).toBeCloseTo(0.45, 10);
    expect(relevance.detail).toBe("No specific preference matched; ranked on overall merit");

    const womenOnly = rankProduct(input({ preference: { ...EMPTY_SHOPPING_PREFERENCES, gender: "women" } }));
    const womenRelevance = womenOnly.factors.find((factor) => factor.key === "relevance")!;
    // No preference matched but the style filter was applied.
    expect(womenRelevance.detail).toBe("Style preference accounted for");

    const unisexMatches = rankProduct(
      input({ gender: "unisex", preference: { ...EMPTY_SHOPPING_PREFERENCES, gender: "women" } }),
    );
    expect(unisexMatches.factors.find((factor) => factor.key === "relevance")!.score).toBeCloseTo(0.5, 10);

    const sameGender = rankProduct(input({ preference: { ...EMPTY_SHOPPING_PREFERENCES, gender: "men" } }));
    expect(sameGender.factors.find((factor) => factor.key === "relevance")!.score).toBeCloseTo(0.5, 10);
  });

  it("clamps relevance at 1 when every preference matches", () => {
    const result = rankProduct(input({ preference: FULL_PREFS }));
    expect(result.factors.find((factor) => factor.key === "relevance")!.score).toBe(1);
  });

  it("describes price competitiveness against the 90-day range", () => {
    const belowMedian = rankProduct(input({ listingPrice: 900, stats: stats({ current: 900, vsMedianPct: -10 }) }));
    expect(belowMedian.factors.find((factor) => factor.key === "price")!.detail).toBe("10.0% below its 90-day median");
    expect(belowMedian.reasons).toContain("10.0% below its 90-day median");

    const aboveMedian = rankProduct(input({ listingPrice: 1_060, stats: stats({ current: 1_060, vsMedianPct: 6 }) }));
    expect(aboveMedian.factors.find((factor) => factor.key === "price")!.detail).toBe("6.0% above its 90-day median");

    const usual = rankProduct(input({ listingPrice: 1_010, stats: stats({ current: 1_010, vsMedianPct: 1 }) }));
    expect(usual.factors.find((factor) => factor.key === "price")!.detail).toBe("Close to its usual 90-day price");

    const noHistory = rankProduct(input({ stats: stats({ hasData: false }) }));
    const priceFactor = noHistory.factors.find((factor) => factor.key === "price")!;
    expect(priceFactor.score).toBe(0.5);
    expect(priceFactor.detail).toBe("Price history unavailable");

    // A flat price history has no range to interpolate, so it gets a neutral 0.65
    // when the listing is outside the usual band.
    const flat = rankProduct(
      input({ listingPrice: 1_100, stats: stats({ lowest: 1_000, highest: 1_000, median: 1_000, vsMedianPct: 10 }) }),
    );
    expect(flat.factors.find((factor) => factor.key === "price")!.score).toBe(0.65);
  });

  it("scores price competitiveness linearly inside the observed range", () => {
    const result = rankProduct(input({ listingPrice: 1_000, stats: stats({ median: 1_000, vsMedianPct: 0 }) }));
    // (1,200 − 1,000) / (1,200 − 800) = 0.5
    expect(result.factors.find((factor) => factor.key === "price")!.score).toBeCloseTo(0.5, 10);
  });

  it("rewards availability, fast delivery and new condition", () => {
    const fast = rankProduct(input({ deliveryDays: 1 }));
    const slow = rankProduct(input({ deliveryDays: 6 }));
    const out = rankProduct(input({ availability: "out_of_stock" }));

    expect(fast.factors.find((factor) => factor.key === "availability")!.score).toBe(1);
    expect(slow.factors.find((factor) => factor.key === "availability")!.score).toBeCloseTo(0.84, 10);
    expect(out.factors.find((factor) => factor.key === "availability")!.score).toBe(0);
    expect(out.factors.find((factor) => factor.key === "availability")!.detail).toBe("Out of stock · New condition");
    expect(fast.score).toBeGreaterThan(slow.score);
    expect(slow.score).toBeGreaterThan(out.score);

    const refurbished = rankProduct(input({ condition: "refurbished" }));
    expect(refurbished.factors.find((factor) => factor.key === "availability")!.detail).toContain("Refurbished unit");

    const noRating = rankProduct(input({ rating: 0, reviewCount: 0 }));
    const ratingFactor = noRating.factors.find((factor) => factor.key === "rating")!;
    expect(ratingFactor.score).toBe(0.5);
    expect(ratingFactor.detail).toBe("No rating data yet");
  });

  it("clamps the trend signal to the 0–1 range", () => {
    const hot = rankProduct(input({ trendScore: 150 }));
    const cold = rankProduct(input({ trendScore: -20 }));
    expect(hot.factors.find((factor) => factor.key === "trend")!.score).toBe(1);
    expect(cold.factors.find((factor) => factor.key === "trend")!.score).toBe(0);
  });

  it("is deterministic and has no commission or sponsorship input", () => {
    const first = rankProduct(input({ preference: FULL_PREFS }));
    const second = rankProduct(input({ preference: FULL_PREFS }));
    expect(second).toEqual(first);
    expect(Object.keys(input())).not.toEqual(expect.arrayContaining(["commission", "sponsored"]));
  });
});
