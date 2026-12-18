import { describe, expect, it } from "vitest";
import {
  evaluatePriceRecommendation,
  type PriceRecommendation,
} from "@/lib/intelligence/recommendation";
import {
  emptyPriceStats,
  type PriceStats,
} from "@/lib/intelligence/price";

function stats(overrides: Partial<PriceStats> = {}): PriceStats {
  return {
    windowDays: 90,
    hasData: true,
    observations: 90,
    current: 1_000,
    lowest: 900,
    highest: 1_200,
    average: 1_050,
    median: 1_000,
    stdDev: 60,
    volatilityPct: 5.71,
    discountFrequencyPct: 5,
    vsMedianPct: 0,
    vsLowPct: 11.11,
    vsHighPct: -16.67,
    firstRecordedAt: "2026-03-01T00:00:00.000Z",
    latestRecordedAt: "2026-06-01T00:00:00.000Z",
    sufficient: true,
    ...overrides,
  };
}

function evaluate(
  overrides: Partial<Parameters<typeof evaluatePriceRecommendation>[0]> = {},
): PriceRecommendation {
  return evaluatePriceRecommendation({
    currentPrice: 1_000,
    stats: stats(),
    withinBudget: true,
    budgetRemaining: 5_000,
    categoryLabel: "Clothing",
    targetPrice: null,
    upcomingSale: null,
    lastUpdated: "2026-06-01T00:00:00.000Z",
    dataSource: "demo",
    now: new Date(2026, 5, 1, 0, 0, 0),
    ...overrides,
  });
}

describe("evaluatePriceRecommendation", () => {
  it("echoes the listing inputs on every result", () => {
    const rec = evaluate({ targetPrice: 950, currentPrice: 1_000 });
    expect(rec.currentPrice).toBe(1_000);
    expect(rec.budgetRemaining).toBe(5_000);
    expect(rec.targetPrice).toBe(950);
    expect(rec.withinBudget).toBe(true);
    expect(rec.windowDays).toBe(90);
    expect(rec.median).toBe(1_000);
    expect(rec.lowest).toBe(900);
    expect(rec.highest).toBe(1_200);
    expect(rec.observations).toBe(90);
    expect(rec.lastUpdated).toBe("2026-06-01T00:00:00.000Z");
    expect(rec.dataSource).toBe("demo");
    expect(rec.upcomingSale).toBeNull();
  });

  describe("rule 1 — insufficient history", () => {
    it("never guesses a buy call with no data", () => {
      const rec = evaluate({ stats: emptyPriceStats(90), withinBudget: true });
      expect(rec.action).toBe("INSUFFICIENT_DATA");
      expect(rec.label).toBe("Not enough data");
      expect(rec.tone).toBe("muted");
      expect(rec.confidence).toBe("low");
      expect(rec.summary).toContain("0 recorded price observations");
      expect(rec.reasons[0]).toContain("At least 21 observed prices are needed");
      expect(rec.reasons[1]).toContain("No discount or future price is assumed");
    });

    it("requires the 21-observation minimum even when data exists", () => {
      const rec = evaluate({
        stats: stats({ observations: 12, sufficient: false }),
        currentPrice: 900,
      });
      expect(rec.action).toBe("INSUFFICIENT_DATA");
      expect(rec.summary).toContain("12 recorded price observations");
      expect(rec.confidence).toBe("low");
    });
  });

  describe("rule 2 — affordability guard", () => {
    it("returns TRACK_PRICE for an unaffordable item even when the price is attractive", () => {
      const rec = evaluate({
        currentPrice: 1_349,
        withinBudget: false,
        budgetRemaining: 1_260,
        categoryLabel: "Electronics",
        targetPrice: 1_500,
        stats: stats({
          observations: 90,
          median: 1_400,
          lowest: 1_300,
          highest: 1_600,
          current: 1_349,
          vsMedianPct: -3.64,
          vsLowPct: 3.77,
          vsHighPct: -15.69,
          discountFrequencyPct: 10,
          volatilityPct: 8.9,
        }),
      });

      expect(rec.action).toBe("TRACK_PRICE");
      expect(rec.label).toBe("Track price");
      expect(rec.tone).toBe("neutral");
      expect(rec.confidence).toBe("high");
      expect(rec.summary).toContain("your budget is");
      expect(rec.summary).toContain("₹89 above your remaining electronics budget of ₹1,260");
      expect(rec.summary).toContain("Track it or save toward it instead");
      expect(rec.reasons.join(" ")).toContain("We won't suggest using your emergency fund");
      expect(rec.reasons.join(" ")).toContain("₹1,349 exceeds your remaining electronics budget by ₹89");
      expect(rec.reasons.join(" ")).toContain("at or below your ₹1,500 target");
    });

    it("handles a missing budget figure without inventing one", () => {
      const rec = evaluate({
        currentPrice: 1_349,
        withinBudget: false,
        budgetRemaining: null,
        categoryLabel: "Electronics",
      });
      expect(rec.action).toBe("TRACK_PRICE");
      expect(rec.budgetRemaining).toBeNull();
      expect(rec.summary).toContain("doesn't fit your remaining electronics budget right now");
      expect(rec.reasons.join(" ")).toContain("is outside your remaining electronics budget");
    });

    it("prefers WAIT-signal language only after the budget guard passes", () => {
      const rec = evaluate({
        currentPrice: 1_200,
        withinBudget: false,
        budgetRemaining: 500,
        categoryLabel: "Footwear",
        stats: stats({ median: 1_000, lowest: 900, highest: 1_250, vsMedianPct: 20 }),
      });
      // Even though the price is above its usual range, the budget guard answers first.
      expect(rec.action).toBe("TRACK_PRICE");
      expect(rec.reasons.join(" ")).toContain("above its observed 90-day median");
    });
  });

  describe("rule 3 — WAIT conditions", () => {
    it("waits when the price is above its usual observed range", () => {
      const rec = evaluate({
        currentPrice: 1_100,
        stats: stats({ median: 1_000, vsMedianPct: 10, discountFrequencyPct: 12 }),
      });
      expect(rec.action).toBe("WAIT");
      expect(rec.label).toBe("Wait");
      expect(rec.tone).toBe("warning");
      expect(rec.summary).toContain("this listing is above its usual observed price");
      expect(rec.summary).toContain("10.0% above its observed 90-day median of ₹1,000");
      expect(rec.reasons).toContain("Prices in this history were at least 5% below the median on 12.0% of recorded days.");
      expect(rec.reasons[rec.reasons.length - 1]).toBe(
        "This is based on past observations, not a promise that the price will fall.",
      );
    });

    it("waits when the listing repeatedly trades well below its current price", () => {
      const rec = evaluate({
        currentPrice: 1_000,
        stats: stats({ lowest: 850, vsLowPct: 18, discountFrequencyPct: 20 }),
      });
      expect(rec.action).toBe("WAIT");
      expect(rec.summary).toContain("above the observed low");
      expect(rec.summary).toContain("repeatedly traded lower");
      expect(rec.reasons[0]).toContain("above the observed low of ₹850");
      expect(rec.reasons.join(" ")).toContain("no future price is guaranteed");
    });

    it("waits for a verified upcoming sale when the price is not already at its low", () => {
      const rec = evaluate({
        currentPrice: 1_000,
        stats: stats({ discountFrequencyPct: 3 }),
        upcomingSale: { name: "Great Fest Sale", startsOn: "2026-06-11", verified: true },
      });
      expect(rec.action).toBe("WAIT");
      expect(rec.summary).toContain("Great Fest Sale is a verified upcoming sale starting in 10 days");
      expect(rec.reasons).toContain("Verified sale: Great Fest Sale starts on 2026-06-11.");
      expect(rec.reasons.join(" ")).toContain("No sale price is assumed");
      expect(rec.upcomingSale).toEqual({ name: "Great Fest Sale", startsOn: "2026-06-11", verified: true });
    });

    it("ignores unverified sale rumours", () => {
      const rec = evaluate({
        currentPrice: 1_000,
        stats: stats({ discountFrequencyPct: 3 }),
        upcomingSale: { name: "Rumoured Sale", startsOn: "2026-06-11", verified: false },
      });
      expect(rec.action).toBe("TRACK_PRICE");
      expect(rec.summary).not.toContain("Rumoured Sale");
    });

    it("ignores sales that have passed or are more than 60 days away", () => {
      const past = evaluate({
        currentPrice: 1_000,
        stats: stats({ discountFrequencyPct: 3 }),
        upcomingSale: { name: "Past Sale", startsOn: "2026-05-25", verified: true },
      });
      expect(past.action).toBe("TRACK_PRICE");

      const far = evaluate({
        currentPrice: 1_000,
        stats: stats({ discountFrequencyPct: 3 }),
        upcomingSale: { name: "Distant Sale", startsOn: "2026-09-01", verified: true },
      });
      expect(far.action).toBe("TRACK_PRICE");
    });

    it("does not wait for a sale when today's price is already at its observed low", () => {
      const rec = evaluate({
        currentPrice: 900,
        stats: stats({ discountFrequencyPct: 3 }),
        upcomingSale: { name: "Great Fest Sale", startsOn: "2026-06-01", verified: true },
      });
      // At the low AND near the low → BUY_NOW takes precedence over the sale wait.
      expect(rec.action).toBe("BUY_NOW");
    });
  });

  describe("rule 4 — BUY_NOW", () => {
    it("buys when the price is within 2% of its observed low and fits the budget", () => {
      const rec = evaluate({ currentPrice: 910 });
      expect(rec.action).toBe("BUY_NOW");
      expect(rec.label).toBe("Buy now");
      expect(rec.tone).toBe("positive");
      expect(rec.confidence).toBe("high");
      expect(rec.summary).toContain("this is a strong observed price");
      expect(rec.summary).toContain("remaining clothing budget (₹5,000 before this purchase)");
      expect(rec.reasons[0]).toBe(
        "The current price is at or within 2% of the lowest observed price in the 90-day window (₹900).",
      );
      expect(rec.reasons.join(" ")).toContain("enough history for a high-confidence call");
      expect(rec.reasons.join(" ")).toContain("leaving ₹4,090");
      expect(rec.reasons[rec.reasons.length - 1]).toBe(
        "A good observed price is not a guarantee; buy only if you need the product now.",
      );
    });

    it("buys when the price is materially below the median even if not at the low", () => {
      const rec = evaluate({
        currentPrice: 940,
        stats: stats({
          observations: 45,
          median: 1_000,
          lowest: 700,
          highest: 1_200,
          vsMedianPct: -6,
          discountFrequencyPct: 3,
          volatilityPct: 20,
        }),
      });
      expect(rec.action).toBe("BUY_NOW");
      expect(rec.confidence).toBe("medium");
      expect(rec.summary).toBe(
        "At ₹940, this is a strong observed price and it fits your remaining clothing budget (₹5,000 before this purchase).",
      );
      expect(rec.reasons[0]).toBe("The current price is 6.0% below the observed 90-day median.");
      expect(rec.reasons[1]).toBe("It is 6.0% below its observed 90-day median of ₹1,000.");
      expect(rec.reasons.join(" ")).toContain("medium-confidence call");
    });

    it("includes the target price context when one is set", () => {
      const rec = evaluate({ currentPrice: 910, targetPrice: 900 });
      expect(rec.action).toBe("BUY_NOW");
      expect(rec.reasons).toContain("The current price is ₹10 above your ₹900 target.");
    });

    it("does not report a remaining figure when the budget is unknown", () => {
      const rec = evaluate({ currentPrice: 910, budgetRemaining: null });
      expect(rec.action).toBe("BUY_NOW");
      expect(rec.summary).toContain("strong observed price and it fits your remaining clothing budget.");
      expect(rec.reasons.join(" ")).toContain("Fits your remaining clothing budget.");
    });
  });

  describe("rule 5 — TRACK_PRICE", () => {
    it("tracks when the price is close to its usual level with no signal", () => {
      const rec = evaluate({
        currentPrice: 1_000,
        stats: stats({ lowest: 900, discountFrequencyPct: 3 }),
      });
      expect(rec.action).toBe("TRACK_PRICE");
      expect(rec.summary).toBe(
        "At ₹1,000, this is close to its usual observed price. There is no clear discount signal yet — set a target price and let ORBIT watch it.",
      );
      expect(rec.reasons[rec.reasons.length - 1]).toBe(
        "No verifiable discount or sale event creates a stronger signal right now.",
      );
    });

    it("refuses a buy call without the 45 observations wanted before buying", () => {
      const rec = evaluate({
        currentPrice: 910,
        stats: stats({ observations: 30, discountFrequencyPct: 3 }),
      });
      expect(rec.action).toBe("TRACK_PRICE");
      expect(rec.confidence).toBe("low");
      expect(rec.reasons[0]).toBe(
        "The price looks attractive, but 30 observations is fewer than the 45 we want before a buy call.",
      );
    });

    it("notes a reached target without upgrading to a buy call", () => {
      const rec = evaluate({
        currentPrice: 1_000,
        targetPrice: 1_000,
        stats: stats({ lowest: 900, discountFrequencyPct: 3 }),
      });
      expect(rec.action).toBe("TRACK_PRICE");
      expect(rec.summary).toBe(
        "Your ₹1,000 target has been reached, but the historical signal is not strong enough for a buy-now call. Keep tracking or buy only if you need it now.",
      );
      expect(rec.reasons).toContain("The current price is at or below your ₹1,000 target.");
    });

    it("quantifies how far the price is from an unmet target", () => {
      const rec = evaluate({
        currentPrice: 1_000,
        targetPrice: 900,
        stats: stats({ lowest: 900, discountFrequencyPct: 3 }),
      });
      expect(rec.action).toBe("TRACK_PRICE");
      expect(rec.summary).toContain("still ₹100 above your ₹900 target. Keep tracking.");
      expect(rec.reasons).toContain("The current price is ₹100 above your ₹900 target.");
    });
  });

  describe("confidence", () => {
    it("is high only with 90+ observations and volatility at or below 15%", () => {
      const high = evaluate({ currentPrice: 910, stats: stats({ observations: 90, volatilityPct: 15 }) });
      expect(high.confidence).toBe("high");
      expect(high.confidenceLabel).toBe("High");

      const volatile = evaluate({ currentPrice: 910, stats: stats({ observations: 90, volatilityPct: 15.01 }) });
      expect(volatile.confidence).toBe("medium");
    });

    it("is medium for 45-89 observations and low below that", () => {
      expect(evaluate({ currentPrice: 910, stats: stats({ observations: 45 }) }).confidence).toBe("medium");
      expect(evaluate({ currentPrice: 910, stats: stats({ observations: 44 }) }).confidence).toBe("low");
    });
  });

  it("sanitises negative prices and negative budget figures", () => {
    const rec = evaluate({ currentPrice: -50, budgetRemaining: -100, targetPrice: -900 });
    expect(rec.currentPrice).toBe(0);
    expect(rec.budgetRemaining).toBe(0);
    expect(rec.targetPrice).toBe(-900);
    expect(rec.summary).toContain("₹0");
  });

  it("uses a generic category name when none is supplied", () => {
    const rec = evaluate({
      currentPrice: 1_349,
      withinBudget: false,
      budgetRemaining: 1_260,
      categoryLabel: undefined,
    });
    expect(rec.summary).toContain("remaining category budget");
  });
});
