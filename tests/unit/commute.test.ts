import { describe, expect, it } from "vitest";
import { DEFAULT_COMMUTE, estimateCommute, normalizeCommute } from "@/lib/engine/commute";

describe("estimateCommute", () => {
  it("uses a monthly pass instead of adding daily fares on top", () => {
    const result = estimateCommute({
      transportMode: "metro",
      commute: { ...DEFAULT_COMMUTE, officeDays: 22, dailyCost: 60, monthlyPass: 1_200 },
      commuteMonthlyOverride: null,
    });
    expect(result.amount).toBe(1_200);
    expect(result.source).toBe("calculated");
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0].label).toMatch(/Monthly pass/);
  });

  it("multiplies daily fare by office days when there is no pass", () => {
    const result = estimateCommute({
      transportMode: "metro",
      commute: { ...DEFAULT_COMMUTE, officeDays: 22, dailyCost: 60, monthlyPass: 0 },
      commuteMonthlyOverride: null,
    });
    expect(result.amount).toBe(1_320);
    expect(result.lines[0].amount).toBe(1_320);
  });

  it("returns zero when no commute inputs have been entered", () => {
    const result = estimateCommute({
      transportMode: "public_transport",
      commute: null,
      commuteMonthlyOverride: null,
    });
    expect(result.amount).toBe(0);
    expect(result.lines).toHaveLength(0);
    expect(result.explanation).toMatch(/Add a daily fare/);
  });

  it("estimates car fuel plus parking, tolls and maintenance", () => {
    const result = estimateCommute({
      transportMode: "car",
      commute: {
        ...DEFAULT_COMMUTE,
        officeDays: 22,
        dailyDistance: 30,
        mileage: 15,
        fuelPrice: 100,
        parking: 500,
        tolls: 300,
        maintenance: 400,
      },
      commuteMonthlyOverride: null,
    });
    // Fuel = 30 km × 22 days ÷ 15 km/l × ₹100 = ₹4,400.
    expect(result.amount).toBe(5_600);
    expect(result.lines.map((line) => line.label)).toEqual(
      expect.arrayContaining(["Parking", "Tolls", "Maintenance & servicing"]),
    );
    expect(result.lines[0].amount).toBe(4_400);
  });

  it("estimates cab fares from average daily fare × office days", () => {
    const result = estimateCommute({
      transportMode: "cab",
      commute: { ...DEFAULT_COMMUTE, officeDays: 20, averageDailyFare: 250 },
      commuteMonthlyOverride: null,
    });
    expect(result.amount).toBe(5_000);
    expect(result.source).toBe("calculated");
  });

  it("counts only occasional travel for work-from-home", () => {
    const result = estimateCommute({
      transportMode: "wfh",
      commute: { ...DEFAULT_COMMUTE, officeDays: 22, dailyCost: 100, otherMonthly: 800 },
      commuteMonthlyOverride: null,
    });
    expect(result.amount).toBe(800);
  });

  it("returns zero for walking or cycling", () => {
    const result = estimateCommute({
      transportMode: "walk",
      commute: { ...DEFAULT_COMMUTE, officeDays: 22, dailyCost: 50 },
      commuteMonthlyOverride: null,
    });
    expect(result.amount).toBe(0);
    expect(result.lines).toHaveLength(0);
  });

  it("uses a single combined figure for mixed modes", () => {
    const result = estimateCommute({
      transportMode: "mixed",
      commute: { ...DEFAULT_COMMUTE, otherMonthly: 1_500, dailyCost: 50 },
      commuteMonthlyOverride: null,
    });
    expect(result.amount).toBe(1_500);
  });

  it("replaces the calculated estimate with a manual override without adding them together", () => {
    const result = estimateCommute({
      transportMode: "car",
      commute: { ...DEFAULT_COMMUTE, officeDays: 22, dailyDistance: 30, mileage: 15, fuelPrice: 100 },
      commuteMonthlyOverride: 2_500,
    });
    expect(result.amount).toBe(2_500);
    expect(result.calculated).toBe(4_400);
    expect(result.source).toBe("manual");
    expect(result.lines).toEqual([{ label: "Manual monthly override", amount: 2_500 }]);
    expect(result.explanation).toMatch(/never added together/i);
  });

  it("accepts a zero override as a deliberate manual figure", () => {
    const result = estimateCommute({
      transportMode: "metro",
      commute: { ...DEFAULT_COMMUTE, officeDays: 22, dailyCost: 60 },
      commuteMonthlyOverride: 0,
    });
    expect(result.amount).toBe(0);
    expect(result.source).toBe("manual");
  });
});

describe("normalizeCommute", () => {
  it("fills safe defaults and clamps office days", () => {
    const normalized = normalizeCommute({ officeDays: 99, dailyCost: -50, dailyDistance: Number.NaN });
    expect(normalized.officeDays).toBe(31);
    expect(normalized.dailyCost).toBe(0);
    expect(normalized.dailyDistance).toBe(0);
    expect(normalized.mileage).toBe(45);
    expect(normalized.fuelPrice).toBe(105);

    // A zero mileage is a deliberate input and is kept rather than defaulted.
    expect(normalizeCommute({ mileage: 0 }).mileage).toBe(0);
  });

  it("handles null and undefined input", () => {
    expect(normalizeCommute(null)).toEqual(DEFAULT_COMMUTE);
    expect(normalizeCommute(undefined)).toEqual(DEFAULT_COMMUTE);
  });
});
