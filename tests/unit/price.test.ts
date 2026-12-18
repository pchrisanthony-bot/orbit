import { describe, expect, it } from "vitest";
import {
  MIN_OBSERVATIONS_FOR_ANALYSIS,
  calculatePriceStats,
  emptyPriceStats,
  median,
  pricePosition,
  sliceHistory,
  type PriceHistoryPoint,
} from "@/lib/intelligence/price";

const REF = new Date("2026-06-01T12:00:00.000Z");
const DAY = 86_400_000;

function pt(daysAgo: number, price: number, overrides: Partial<PriceHistoryPoint> = {}): PriceHistoryPoint {
  const date = new Date(REF.getTime() - daysAgo * DAY);
  return {
    date: date.toISOString().slice(0, 10),
    recordedAt: date.toISOString(),
    price,
    availability: "in_stock",
    source: "demo",
    ...overrides,
  };
}

describe("median", () => {
  it("returns 0 for an empty list", () => {
    expect(median([])).toBe(0);
  });

  it("handles odd and even counts without mutating input", () => {
    const values = [5, 1, 3];
    expect(median(values)).toBe(3);
    expect(values).toEqual([5, 1, 3]);
    expect(median([10, 2, 8, 4])).toBe(6);
  });
});

describe("emptyPriceStats", () => {
  it("reports no data and remembers the window", () => {
    const stats = emptyPriceStats(90);
    expect(stats.windowDays).toBe(90);
    expect(stats.hasData).toBe(false);
    expect(stats.observations).toBe(0);
    expect(stats.sufficient).toBe(false);
    expect(stats.firstRecordedAt).toBeNull();
    expect(stats.latestRecordedAt).toBeNull();
  });
});

describe("calculatePriceStats", () => {
  // Oldest → newest: 100, 100, 100, 80, 100, 120, 100, 100, 100, 90 (current).
  const series: PriceHistoryPoint[] = [
    pt(9, 100),
    pt(8, 100),
    pt(7, 100),
    pt(6, 80),
    pt(5, 100),
    pt(4, 120),
    pt(3, 100),
    pt(2, 100),
    pt(1, 100),
    pt(0, 90),
  ];

  it("computes summary statistics over the window", () => {
    const stats = calculatePriceStats(series, 90, REF);
    expect(stats.hasData).toBe(true);
    expect(stats.windowDays).toBe(90);
    expect(stats.observations).toBe(10);
    expect(stats.current).toBe(90);
    expect(stats.lowest).toBe(80);
    expect(stats.highest).toBe(120);
    expect(stats.average).toBe(99);
    expect(stats.median).toBe(100);
    expect(stats.vsMedianPct).toBe(-10);
    expect(stats.vsLowPct).toBe(12.5);
    expect(stats.vsHighPct).toBe(-25);
    // Two of ten observations are at least 5% below the median (80 and 90).
    expect(stats.discountFrequencyPct).toBe(20);
    expect(stats.firstRecordedAt).toBe(series[0].recordedAt);
    expect(stats.latestRecordedAt).toBe(series[9].recordedAt);
    expect(stats.sufficient).toBe(false);
    expect(stats.volatilityPct).toBeGreaterThan(0);
  });

  it("sorts unordered input by recorded time before picking the current price", () => {
    const shuffled = [...series].reverse();
    const stats = calculatePriceStats(shuffled, 90, REF);
    expect(stats.current).toBe(90);
    expect(stats.latestRecordedAt).toBe(series[9].recordedAt);
  });

  it("excludes observations outside the rolling window and invalid timestamps", () => {
    const withOld = [
      pt(120, 500), // outside a 90-day window
      ...series,
      { ...pt(0, 999), recordedAt: "not-a-date" },
    ];
    const stats = calculatePriceStats(withOld, 90, REF);
    expect(stats.observations).toBe(10);
    expect(stats.highest).toBe(120);
    expect(stats.lowest).toBe(80);

    // The same data over a 180-day window includes the old 500 observation.
    const wide = calculatePriceStats(withOld, 180, REF);
    expect(wide.observations).toBe(11);
    expect(wide.highest).toBe(500);
  });

  it("returns empty stats when nothing falls inside the window", () => {
    const stats = calculatePriceStats([pt(200, 500)], 30, REF);
    expect(stats.hasData).toBe(false);
    expect(stats.observations).toBe(0);
    expect(stats.windowDays).toBe(30);
  });

  it("requires at least 21 observations before marking data sufficient", () => {
    const twenty = Array.from({ length: MIN_OBSERVATIONS_FOR_ANALYSIS - 1 }, (_, index) => pt(30 - index, 100));
    expect(calculatePriceStats(twenty, 90, REF).sufficient).toBe(false);

    const twentyOne = [...twenty, pt(0, 100)];
    const stats = calculatePriceStats(twentyOne, 90, REF);
    expect(stats.observations).toBe(MIN_OBSERVATIONS_FOR_ANALYSIS);
    expect(stats.sufficient).toBe(true);
  });

  it("never divides by zero for zero-valued history", () => {
    const stats = calculatePriceStats([pt(2, 0), pt(1, 0), pt(0, 0)], 90, REF);
    expect(stats.hasData).toBe(true);
    expect(stats.median).toBe(0);
    expect(stats.vsMedianPct).toBe(0);
    expect(stats.vsLowPct).toBe(0);
    expect(stats.volatilityPct).toBe(0);
  });
});

describe("sliceHistory", () => {
  it("filters to the window and returns points oldest-first", () => {
    const points = [pt(0, 90), pt(45, 100), pt(10, 95), pt(200, 80)];
    const sliced = sliceHistory(points, 30, REF);
    expect(sliced.map((point) => point.price)).toEqual([95, 90]);
  });
});

describe("pricePosition", () => {
  const stats = calculatePriceStats(
    Array.from({ length: 30 }, (_, index) => pt(29 - index, index === 0 ? 800 : index === 29 ? 1000 : 1000)),
    90,
    REF,
  );

  it("reports no history when there is no data", () => {
    expect(pricePosition(100, emptyPriceStats(90))).toEqual({ label: "No price history", tone: "muted" });
  });

  it("flags prices at the observed low", () => {
    const atLow = calculatePriceStats([pt(2, 800), pt(1, 1000), pt(0, 810)], 90, REF);
    expect(pricePosition(810, atLow)).toEqual({ label: "90-day low", tone: "positive" });
  });

  it("flags prices at the observed high", () => {
    expect(pricePosition(1000, stats)).toEqual({ label: "90-day high", tone: "warning" });
  });

  it("describes prices below and above the median", () => {
    // The current price (920 / 1050) is below / above the median (1000) but
    // still well inside the observed range (800–1000 / 1000–1300).
    const longs = Array.from({ length: 21 }, (_, index) => pt(20 - index, 1000));
    longs.push(pt(40, 800));
    longs.push(pt(0, 920));
    const below = pricePosition(920, calculatePriceStats(longs, 90, REF));
    expect(below.label).toBe("8% below median");
    expect(below.tone).toBe("positive");

    const highs = Array.from({ length: 21 }, (_, index) => pt(20 - index, 1000));
    highs.push(pt(40, 1300));
    highs.push(pt(0, 1050));
    const above = pricePosition(1050, calculatePriceStats(highs, 90, REF));
    expect(above.label).toBe("5% above median");
    expect(above.tone).toBe("warning");
  });

  it("calls prices within a narrow band around the median 'usual'", () => {
    const flat = Array.from({ length: 21 }, (_, index) => pt(20 - index, 1000));
    flat.push(pt(40, 800));
    flat.push(pt(30, 1200));
    flat.push(pt(0, 1010));
    const result = pricePosition(1010, calculatePriceStats(flat, 90, REF));
    expect(result).toEqual({ label: "Near usual price", tone: "neutral" });
  });
});
