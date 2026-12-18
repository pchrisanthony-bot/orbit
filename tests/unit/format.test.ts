import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  clamp,
  endOfMonth,
  formatINR,
  formatPercent,
  formatSignedINR,
  initials,
  monthKeyFromDateKey,
  monthLabel,
  monthsUntil,
  parseDateKey,
  pluralize,
  previousMonthKey,
  roundRupee,
  startOfMonth,
  toDateKey,
  toMonthKey,
  toNumber,
} from "@/lib/format";

describe("rupee formatting", () => {
  it("formats whole rupees with Indian grouping", () => {
    expect(formatINR(65_000)).toBe("₹65,000");
    expect(formatINR(216_840)).toBe("₹2,16,840");
    expect(formatINR(0)).toBe("₹0");
    expect(formatINR(12_110.4)).toBe("₹12,110");
  });

  it("supports decimals, negative values and compact notation", () => {
    expect(formatINR(1_234.5, { decimals: 2 })).toBe("₹1,234.50");
    expect(formatINR(-450)).toBe("−₹450");
    expect(formatINR(Number.NaN)).toBe("₹0");
    expect(formatINR(1_50_000, { compact: true })).toMatch(/^₹1\.5L$/);
    expect(formatINR(2_500, { compact: true })).toBe("₹2,500");
  });

  it("formats signed deltas", () => {
    expect(formatSignedINR(1_200)).toBe("+₹1,200");
    expect(formatSignedINR(-400)).toBe("−₹400");
    expect(formatSignedINR(0)).toBe("₹0");
    expect(formatSignedINR(0.2)).toBe("₹0");
  });

  it("formats percentages with optional decimals and signs", () => {
    expect(formatPercent(50)).toBe("50%");
    expect(formatPercent(83.333, { decimals: 1 })).toBe("83.3%");
    expect(formatPercent(-16.666, { decimals: 1 })).toBe("−16.7%");
    expect(formatPercent(30, { decimals: 1, signed: true })).toBe("+30.0%");
    expect(formatPercent(-5, { signed: true })).toBe("−5%");
    expect(formatPercent(0, { signed: true })).toBe("0%");
    expect(formatPercent(Number.POSITIVE_INFINITY)).toBe("0%");
  });
});

describe("numbers and text helpers", () => {
  it("parses user input leniently", () => {
    expect(toNumber("₹1,250")).toBe(1_250);
    expect(toNumber(" 42.5 ")).toBe(42.5);
    expect(toNumber("")).toBe(0);
    expect(toNumber("abc", 7)).toBe(7);
    expect(toNumber(Number.NaN, 3)).toBe(3);
    expect(toNumber(99)).toBe(99);
    expect(toNumber(null, 5)).toBe(5);
  });

  it("clamps and rounds", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(roundRupee(541.8)).toBe(542);
    expect(roundRupee(541.2)).toBe(541);
  });

  it("pluralises and derives initials", () => {
    expect(pluralize(1, "day")).toBe("1 day");
    expect(pluralize(2, "day")).toBe("2 days");
    expect(pluralize(0, "goal", "goals")).toBe("0 goals");
    expect(initials("Aarav Mehta")).toBe("AM");
    expect(initials("  priya  ")).toBe("P");
    expect(initials("Rahul Kumar Sharma")).toBe("RK");
    expect(initials("")).toBe("");
  });
});

describe("date helpers", () => {
  it("converts dates to local date and month keys", () => {
    const date = new Date(2026, 6, 9, 18, 30);
    expect(toDateKey(date)).toBe("2026-07-09");
    expect(toMonthKey(date)).toBe("2026-07");
    expect(monthKeyFromDateKey("2026-07-09")).toBe("2026-07");
    expect(toDateKey(parseDateKey("2026-07-09"))).toBe("2026-07-09");
  });

  it("adds days and months across boundaries", () => {
    expect(toDateKey(addDays(new Date(2026, 0, 31), 1))).toBe("2026-02-01");
    expect(toDateKey(addMonths(new Date(2026, 0, 31), 1))).toBe("2026-02-28");
    expect(toDateKey(addMonths(new Date(2026, 11, 15), 1))).toBe("2027-01-15");
    expect(toDateKey(addMonths(new Date(2024, 0, 31), 1))).toBe("2024-02-29");
  });

  it("computes month boundaries", () => {
    const mid = new Date(2026, 1, 14, 10, 0);
    expect(toDateKey(startOfMonth(mid))).toBe("2026-02-01");
    expect(toDateKey(endOfMonth(mid))).toBe("2026-02-28");
    expect(endOfMonth(mid).getHours()).toBe(23);
  });

  it("steps to the previous month across year boundaries", () => {
    expect(previousMonthKey("2026-01")).toBe("2025-12");
    expect(previousMonthKey("2026-06")).toBe("2026-05");
  });

  it("labels months for display", () => {
    expect(monthLabel("2026-06")).toBe("June 2026");
    expect(monthLabel("2027-01")).toBe("January 2027");
  });

  it("counts whole calendar months remaining", () => {
    const from = new Date(2026, 0, 15, 12, 0);
    expect(monthsUntil(new Date(2026, 11, 1), from)).toBe(10);
    expect(monthsUntil(new Date(2026, 11, 15), from)).toBe(11);
    expect(monthsUntil(new Date(2026, 0, 20), from)).toBe(0);
    expect(monthsUntil(new Date(2025, 11, 20), from)).toBe(0);
  });
});
