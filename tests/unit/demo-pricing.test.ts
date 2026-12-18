import { describe, expect, it } from "vitest";
import {
  demoListingId,
  demoListingUrl,
  generateDemoPriceHistory,
  localDateKey,
  roundRetailPrice,
  simulateNextDemoPrice,
} from "@/lib/providers/demo-pricing";
import { calculatePriceStats } from "@/lib/intelligence/price";

const END = new Date(2026, 5, 15, 12, 0, 0);

describe("roundRetailPrice", () => {
  it("rounds values to retail-looking prices ending in 9 or 99", () => {
    expect(roundRetailPrice(499)).toBe(499);
    expect(roundRetailPrice(474)).toBe(469);
    expect(roundRetailPrice(347)).toBe(349);
    expect(roundRetailPrice(500)).toBe(499);
    expect(roundRetailPrice(1_234)).toBe(1_199);
    expect(roundRetailPrice(5_600)).toBe(5_599);
    expect(roundRetailPrice(50_000)).toBe(49_999);
  });

  it("never returns a negative or sub-9 price", () => {
    expect(roundRetailPrice(0)).toBe(9);
    expect(roundRetailPrice(-100)).toBe(9);
    expect(roundRetailPrice(1)).toBe(9);
  });
});

describe("demo listing identifiers", () => {
  it("builds deterministic ids and demo-store URLs", () => {
    expect(demoListingId("meridian-oversized-tee", "demokart")).toBe("meridian-oversized-tee__demokart");
    expect(demoListingUrl("demokart", "meridian-oversized-tee__demokart")).toBe(
      "/demo-store/demokart/meridian-oversized-tee__demokart",
    );
  });
});

describe("generateDemoPriceHistory", () => {
  const input = {
    listingId: "meridian-oversized-tee__demokart",
    currentPrice: 899,
    mrp: 1_499,
    pricingProfile: "deal" as const,
    days: 180,
    endDate: END,
  };

  it("generates the requested number of daily points ending at the current price", () => {
    const history = generateDemoPriceHistory(input);
    expect(history).toHaveLength(180);

    const last = history[history.length - 1];
    expect(last.price).toBe(899);
    expect(last.date).toBe("2026-06-15");
    expect(last.recordedAt).toBe(END.toISOString());

    const first = history[0];
    expect(first.date).toBe("2025-12-18");
    expect(new Date(first.recordedAt).getTime()).toBeLessThan(new Date(last.recordedAt).getTime());

    for (let index = 0; index < history.length; index += 1) {
      const point = history[index];
      expect(point.availability).toBe("in_stock");
      expect(point.source).toBe("demo");
      expect(point.date).toBe(localDateKey(point.recordedAt));
      expect(Number.isInteger(point.price)).toBe(true);
      // Clamped between half the current price and MRP.
      expect(point.price).toBeGreaterThanOrEqual(Math.ceil(899 * 0.5) - 1);
      expect(point.price).toBeLessThanOrEqual(1_499);
      if (index > 0) {
        const previous = new Date(history[index - 1].recordedAt).getTime();
        expect(new Date(point.recordedAt).getTime() - previous).toBe(86_400_000);
      }
    }
  });

  it("is deterministic for the same listing and inputs", () => {
    const a = generateDemoPriceHistory(input);
    const b = generateDemoPriceHistory(input);
    expect(b).toEqual(a);
    expect(generateDemoPriceHistory({ ...input, days: 30 })).toHaveLength(30);
    expect(generateDemoPriceHistory({ ...input, days: 30 })).not.toEqual(a.slice(-30));
  });

  it("encodes the pricing profile: deal below median, high above median, fair near median", () => {
    const statsFor = (pricingProfile: "deal" | "fair" | "high") =>
      calculatePriceStats(
        generateDemoPriceHistory({ ...input, pricingProfile }),
        365,
        END,
      );

    const deal = statsFor("deal");
    expect(deal.observations).toBe(180);
    expect(deal.sufficient).toBe(true);
    // A deal listing's typical simulated price sits ~16% above the current price.
    expect(deal.median).toBeGreaterThan(899 * 1.05);
    expect(deal.current).toBe(899);
    expect(deal.lowest).toBeLessThanOrEqual(899);
    expect(deal.vsMedianPct).toBeLessThan(-5);

    const high = statsFor("high");
    expect(high.median).toBeLessThan(899 * 0.95);
    expect(high.vsMedianPct).toBeGreaterThan(5);
    expect(high.highest).toBeGreaterThanOrEqual(899);

    const fair = statsFor("fair");
    expect(fair.median).toBeGreaterThan(899 * 0.9);
    expect(fair.median).toBeLessThan(899 * 1.1);
    expect(Math.abs(fair.vsMedianPct)).toBeLessThan(10);
  });

  it("supports flipkart-style large-ticket products without exceeding MRP", () => {
    const history = generateDemoPriceHistory({
      listingId: "auralis-halo-anc-headphones__shopsphere",
      currentPrice: 8_999,
      mrp: 14_999,
      pricingProfile: "fair",
      days: 120,
      endDate: END,
    });
    expect(history).toHaveLength(120);
    expect(history[history.length - 1].price).toBe(8_999);
    expect(Math.max(...history.map((point) => point.price))).toBeLessThanOrEqual(14_999);
    // Larger values round to prices ending in 99.
    for (const point of history.slice(0, -1)) {
      expect(point.price % 100).toBe(99);
    }
  });

  it("treats an MRP below the current price as the current price", () => {
    const history = generateDemoPriceHistory({ ...input, mrp: 500 });
    expect(Math.max(...history.map((point) => point.price))).toBe(899);
  });
});

describe("simulateNextDemoPrice", () => {
  const base = {
    listingId: "volt-20000-power-bank__demokart",
    currentPrice: 1_399,
    medianPrice: 1_599,
    mrp: 1_999,
  };

  it("is deterministic per listing and step", () => {
    expect(simulateNextDemoPrice({ ...base, step: 3 })).toBe(simulateNextDemoPrice({ ...base, step: 3 }));
  });

  it("always produces a fresh, valid retail price for each refresh step", () => {
    for (let step = 0; step < 25; step += 1) {
      const next = simulateNextDemoPrice({ ...base, step });
      expect(Number.isInteger(next)).toBe(true);
      expect(next).not.toBe(base.currentPrice);
      expect(next).toBeLessThanOrEqual(base.mrp);
      expect(next % 100 === 99 || next % 10 === 9).toBe(true);
    }
  });

  it("nudges instead of repeating when the simulated price equals the current price", () => {
    const atMrp = { listingId: "x__y", currentPrice: 999, medianPrice: 999, mrp: 999 };
    for (let step = 0; step < 20; step += 1) {
      const next = simulateNextDemoPrice({ ...atMrp, step });
      expect(next).not.toBe(999);
      expect(next).toBeLessThanOrEqual(999);
      expect(next).toBeGreaterThanOrEqual(9);
    }
  });

  it("handles a missing median by anchoring on the current price", () => {
    const next = simulateNextDemoPrice({ ...base, medianPrice: 0, step: 1 });
    expect(next).toBeGreaterThanOrEqual(9);
    expect(next).toBeLessThanOrEqual(base.mrp);
  });
});

describe("localDateKey", () => {
  it("formats local calendar dates as YYYY-MM-DD", () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
    expect(localDateKey(new Date(2026, 11, 31, 0, 1))).toBe("2026-12-31");
  });
});
