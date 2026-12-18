import { describe, expect, it } from "vitest";
import {
  allocatePool,
  buildBudgetAllocation,
  getAllocationForUser,
  isValidCustomWeights,
  normalizeWeights,
  remainingByCategory,
  resolveAllocationWeights,
  suggestAllocationWeights,
  weightsFromAmounts,
} from "@/lib/engine/budgets";
import { calculateFinancials, createEmptyProfile } from "@/lib/engine/finance";
import { BUDGET_CATEGORIES, BUDGET_CATEGORY_KEYS } from "@/lib/constants";
import type { WeightMap } from "@/lib/engine/types";

const EQUAL_WEIGHTS: WeightMap = Object.fromEntries(BUDGET_CATEGORY_KEYS.map((key) => [key, 1]));

function sumValues(weights: WeightMap): number {
  return Object.values(weights).reduce((total, value) => total + value, 0);
}

describe("allocatePool", () => {
  it("splits a pool without losing a rupee to rounding", () => {
    const amounts = allocatePool(12_110, EQUAL_WEIGHTS);
    for (const key of BUDGET_CATEGORY_KEYS) {
      expect(amounts[key]).toBe(1_211);
    }
    expect(sumValues(amounts)).toBe(12_110);
  });

  it("gives leftover rupees to the largest fractional remainders first", () => {
    const amounts = allocatePool(100, { clothing: 1, misc: 1, unallocated: 1 });
    expect(amounts.clothing).toBe(34);
    expect(amounts.misc).toBe(33);
    expect(amounts.unallocated).toBe(33);
    expect(sumValues(amounts)).toBe(100);
  });

  it("keeps the entire pool when weights are empty or zero", () => {
    const amounts = allocatePool(5_000, {});
    expect(amounts.unallocated).toBe(5_000);
    expect(amounts.clothing ?? 0).toBe(0);
  });

  it("handles a zero pool and negative inputs safely", () => {
    const zero = allocatePool(0, EQUAL_WEIGHTS);
    expect(sumValues(zero)).toBe(0);
    const negative = allocatePool(-500, EQUAL_WEIGHTS);
    expect(sumValues(negative)).toBe(0);
  });

  it("allocates tiny pools to one category without inventing money", () => {
    const amounts = allocatePool(3, EQUAL_WEIGHTS);
    expect(sumValues(amounts)).toBe(3);
    expect(amounts.clothing).toBe(1);
    expect(amounts.footwear).toBe(1);
    expect(amounts.electronics).toBe(1);
  });
});

describe("weights", () => {
  it("normalises arbitrary positive weights to sum to 1", () => {
    const normalized = normalizeWeights({ clothing: 2, dining: 6, unallocated: 2, bogus: 100 });
    expect(normalized.clothing).toBe(0.2);
    expect(normalized.dining).toBe(0.6);
    expect(normalized.unallocated).toBe(0.2);
    expect(sumValues(normalized)).toBeCloseTo(1, 10);
    expect(normalized.bogus).toBeUndefined();
  });

  it("ignores negative and non-finite weights", () => {
    const normalized = normalizeWeights({ clothing: -5, dining: 4, travel: Number.NaN } as WeightMap);
    expect(normalized.clothing).toBe(0);
    expect(normalized.dining).toBe(1);
    expect(sumValues(normalized)).toBe(1);
  });

  it("validates custom weights", () => {
    expect(isValidCustomWeights(null)).toBe(false);
    expect(isValidCustomWeights(undefined)).toBe(false);
    expect(isValidCustomWeights({})).toBe(false);
    expect(isValidCustomWeights({ clothing: 0, dining: 0 })).toBe(false);
    expect(isValidCustomWeights({ clothing: 0.4, dining: 0.6 })).toBe(true);
    expect(isValidCustomWeights({ unknown: 5 })).toBe(false);
  });

  it("suggests weights that sum to 1 for every preference", () => {
    for (const preference of ["saver", "balanced", "lifestyle"] as const) {
      const weights = suggestAllocationWeights({ ...createEmptyProfile(), preference });
      expect(sumValues(weights)).toBeCloseTo(1, 6);
      expect(weights.unallocated).toBe(0);
      for (const key of BUDGET_CATEGORY_KEYS) {
        expect(weights[key]).toBeGreaterThan(0);
      }
    }
  });

  it("shifts suggested weights toward categories with typical spending", () => {
    const base = suggestAllocationWeights(createEmptyProfile());
    const shifted = suggestAllocationWeights({
      ...createEmptyProfile(),
      eatingOut: 8_000,
      foodDelivery: 4_000,
      clothing: 1_000,
    });
    expect(shifted.dining).toBeGreaterThan(base.dining);
    expect(sumValues(shifted)).toBeCloseTo(1, 6);
    // The minimum-weight categories shrink when spending is concentrated.
    const totalOther = (["travel", "fitness", "home"] as const).reduce((total, key) => total + shifted[key], 0);
    expect(shifted.dining).toBeGreaterThan(totalOther);
  });

  it("prefers valid custom weights over suggested weights", () => {
    const profile = createEmptyProfile();
    const custom = resolveAllocationWeights(profile, { clothing: 50, dining: 50 });
    expect(custom.source).toBe("custom");
    expect(custom.weights.clothing).toBe(0.5);
    expect(custom.weights.dining).toBe(0.5);

    const fallback = resolveAllocationWeights(profile, { clothing: 0 });
    expect(fallback.source).toBe("suggested");
    expect(sumValues(fallback.weights)).toBeCloseTo(1, 6);
  });
});

describe("buildBudgetAllocation", () => {
  it("tracks spent, remaining and overspend per category", () => {
    const view = buildBudgetAllocation({
      pool: 10_000,
      weights: EQUAL_WEIGHTS,
      source: "custom",
      spentByCategory: { clothing: 500, dining: 1_500, footwear: 1_000 },
    });

    expect(view.pool).toBe(10_000);
    expect(view.allocatedTotal).toBe(10_000);
    expect(view.unallocated).toBe(0);
    expect(view.categories).toHaveLength(BUDGET_CATEGORIES.length);

    const clothing = view.categories.find((category) => category.key === "clothing")!;
    expect(clothing.allocated).toBe(1_000);
    expect(clothing.spent).toBe(500);
    expect(clothing.remaining).toBe(500);
    expect(clothing.overSpent).toBe(0);
    expect(clothing.percentUsed).toBe(50);

    const dining = view.categories.find((category) => category.key === "dining")!;
    expect(dining.spent).toBe(1_500);
    expect(dining.remaining).toBe(0);
    expect(dining.overSpent).toBe(500);
    expect(dining.percentUsed).toBe(150);

    const footwear = view.categories.find((category) => category.key === "footwear")!;
    expect(footwear.remaining).toBe(0);
    expect(footwear.overSpent).toBe(0);
    expect(footwear.percentUsed).toBe(100);
  });

  it("keeps unallocated money out of category budgets", () => {
    const view = buildBudgetAllocation({
      pool: 10_000,
      weights: { clothing: 0.4, dining: 0.4, unallocated: 0.2 },
      source: "custom",
      spentByCategory: { clothing: 2_000 },
    });
    expect(view.allocatedTotal).toBe(8_000);
    expect(view.unallocated).toBe(2_000);
    expect(view.allocatedTotal + view.unallocated).toBe(view.pool);
    expect(view.categories.find((category) => category.key === "clothing")!.remaining).toBe(2_000);
    expect(view.categories.find((category) => category.key === "misc")!.allocated).toBe(0);
  });

  it("never reports negative remaining money", () => {
    const view = buildBudgetAllocation({
      pool: 1_000,
      weights: EQUAL_WEIGHTS,
      source: "suggested",
      spentByCategory: { clothing: 50_000 },
    });
    for (const category of view.categories) {
      expect(category.remaining).toBeGreaterThanOrEqual(0);
    }
    expect(view.remainingTotal).toBeLessThanOrEqual(view.allocatedTotal);
  });

  it("integrates with calculateFinancials via getAllocationForUser", () => {
    const summary = calculateFinancials(createEmptyProfile());
    const { allocation, source } = getAllocationForUser({
      profile: createEmptyProfile(),
      summary,
      spentByCategory: {},
    });
    expect(source).toBe("suggested");
    expect(allocation.pool).toBe(0);
    expect(allocation.allocatedTotal).toBe(0);
    expect(allocation.source).toBe("suggested");
  });

  it("returns remaining rupees by category", () => {
    const view = buildBudgetAllocation({
      pool: 1_000,
      weights: EQUAL_WEIGHTS,
      source: "custom",
      spentByCategory: { home: 150 },
    });
    const remaining = remainingByCategory(view);
    expect(remaining.home).toBe(0);
    expect(remaining.travel).toBe(100);
    expect(Object.keys(remaining).sort()).toEqual([...BUDGET_CATEGORY_KEYS].sort());
  });
});

describe("weightsFromAmounts", () => {
  it("converts edited amounts within the pool into proportional weights", () => {
    const result = weightsFromAmounts({ clothing: 2_000, dining: 6_000, home: 2_000 }, 10_000);
    expect(result).not.toBeNull();
    expect(result!.total).toBe(10_000);
    expect(result!.weights.clothing).toBeCloseTo(0.2, 10);
    expect(result!.weights.dining).toBeCloseTo(0.6, 10);
    expect(result!.weights.home).toBeCloseTo(0.2, 10);
    expect(result!.weights.unallocated).toBe(0);
  });

  it("treats unassigned money as unallocated weight", () => {
    const result = weightsFromAmounts({ clothing: 2_500 }, 10_000);
    expect(result).not.toBeNull();
    expect(result!.total).toBe(2_500);
    expect(result!.weights.clothing).toBeCloseTo(0.25, 10);
    expect(result!.weights.unallocated).toBeCloseTo(0.75, 10);
  });

  it("rejects edits that exceed the pool or have no money assigned", () => {
    expect(weightsFromAmounts({ clothing: 12_000 }, 10_000)).toBeNull();
    expect(weightsFromAmounts({ clothing: 0, dining: 0 }, 10_000)).toBeNull();
    expect(weightsFromAmounts({ clothing: 1_000 }, 0)).toBeNull();
  });

  it("allows allocating the full pool exactly", () => {
    const result = weightsFromAmounts({ clothing: 10_000 }, 10_000);
    expect(result).not.toBeNull();
    expect(result!.weights.clothing).toBeCloseTo(1, 10);
    expect(result!.weights.unallocated).toBe(0);
  });
});
