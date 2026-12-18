import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_KEYS,
  BUDGET_CATEGORY_BY_KEY,
  isBudgetCategory,
  type BudgetCategoryKey,
} from "@/lib/constants";
import type {
  BudgetAllocationView,
  CategoryAllocationView,
  FinancialProfile,
  FinancialSummary,
  WeightMap,
} from "./types";

const ALL_KEYS = [...BUDGET_CATEGORY_KEYS, "unallocated"] as const;

/**
 * Base discretionary weights by financial preference. These only decide how the
 * already-protected safe-to-spend pool is split — they never reduce savings.
 */
const BASE_WEIGHTS: Record<FinancialProfile["preference"], Record<BudgetCategoryKey, number>> = {
  saver: {
    clothing: 0.12,
    footwear: 0.06,
    electronics: 0.08,
    grooming: 0.06,
    dining: 0.16,
    entertainment: 0.1,
    travel: 0.08,
    home: 0.12,
    fitness: 0.08,
    misc: 0.14,
  },
  balanced: {
    clothing: 0.13,
    footwear: 0.06,
    electronics: 0.12,
    grooming: 0.06,
    dining: 0.18,
    entertainment: 0.11,
    travel: 0.11,
    home: 0.09,
    fitness: 0.06,
    misc: 0.08,
  },
  lifestyle: {
    clothing: 0.15,
    footwear: 0.07,
    electronics: 0.14,
    grooming: 0.08,
    dining: 0.2,
    entertainment: 0.13,
    travel: 0.1,
    home: 0.05,
    fitness: 0.04,
    misc: 0.04,
  },
};

function safe(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** Checks whether a saved custom weight map contains usable category keys. */
export function isValidCustomWeights(weights: WeightMap | null | undefined): weights is WeightMap {
  if (!weights || typeof weights !== "object") return false;
  const entries = Object.entries(weights);
  if (entries.length === 0) return false;
  let total = 0;
  for (const [key, value] of entries) {
    if (!(ALL_KEYS as readonly string[]).includes(key)) continue;
    const amount = safe(value);
    if (!Number.isFinite(amount)) return false;
    total += amount;
  }
  return total > 0;
}

/** Normalises any positive weight map over the ten categories plus `unallocated`. */
export function normalizeWeights(weights: WeightMap): WeightMap {
  const clean: WeightMap = {};
  let total = 0;
  for (const key of ALL_KEYS) {
    const value = safe(weights[key]);
    clean[key] = value;
    total += value;
  }
  if (total <= 0) return clean;
  for (const key of ALL_KEYS) clean[key] = clean[key] / total;
  return clean;
}

/**
 * Blends the preference profile with the user's stated typical spending.
 * If the user hasn't entered lifestyle spending, the clean preference profile
 * is used as-is.
 */
export function suggestAllocationWeights(profile: FinancialProfile): WeightMap {
  const base = BASE_WEIGHTS[profile.preference] ?? BASE_WEIGHTS.balanced;
  const shopping = safe(profile.shopping);
  const typical: Record<BudgetCategoryKey, number> = {
    clothing: safe(profile.clothing),
    footwear: shopping * 0.2,
    electronics: shopping * 0.45,
    home: shopping * 0.35,
    grooming: safe(profile.grooming),
    dining: safe(profile.eatingOut) + safe(profile.foodDelivery),
    entertainment: safe(profile.entertainment) + safe(profile.subscriptions),
    travel: safe(profile.travel),
    fitness: safe(profile.fitness),
    misc: safe(profile.hobbies) + safe(profile.otherLifestyle),
  };
  const typicalTotal = BUDGET_CATEGORY_KEYS.reduce((total, key) => total + typical[key], 0);
  const result: WeightMap = {};
  for (const key of BUDGET_CATEGORY_KEYS) {
    result[key] =
      typicalTotal > 0
        ? Math.round((base[key] * 0.65 + (typical[key] / typicalTotal) * 0.35) * 1_000_000) / 1_000_000
        : base[key];
  }
  result.unallocated = 0;
  return normalizeWeights(result);
}

/**
 * Resolves final weights. A valid custom allocation wins; otherwise the
 * suggested weights are computed from the profile.
 */
export function resolveAllocationWeights(
  profile: FinancialProfile,
  customWeights: WeightMap | null | undefined,
): { weights: WeightMap; source: "suggested" | "custom" } {
  if (isValidCustomWeights(customWeights)) {
    return { weights: normalizeWeights(customWeights), source: "custom" };
  }
  return { weights: suggestAllocationWeights(profile), source: "suggested" };
}

/**
 * Splits an integer rupee pool across weights without losing a rupee to
 * rounding. Sum(category allocations) + unallocated === pool.
 */
export function allocatePool(pool: number, weights: WeightMap): WeightMap {
  const budget = Math.max(0, Math.round(Number.isFinite(pool) ? pool : 0));
  const normalized = normalizeWeights(weights);
  const totalWeight = ALL_KEYS.reduce((total, key) => total + safe(normalized[key]), 0);
  if (totalWeight <= 0) {
    // No weights at all: keep the whole pool unallocated instead of inventing categories.
    const fallback: WeightMap = {};
    for (const key of ALL_KEYS) fallback[key] = key === "unallocated" ? budget : 0;
    return fallback;
  }
  const entries = ALL_KEYS.map((key, index) => {
    const exact = budget * safe(normalized[key]);
    const floor = Math.floor(exact + 1e-9);
    return { key, index, floor, fraction: exact - floor };
  });
  let remaining = budget - entries.reduce((total, entry) => total + entry.floor, 0);
  const ordered = [...entries].sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  const outcome = Object.fromEntries(entries.map((entry) => [entry.key, entry.floor])) as WeightMap;
  for (const entry of ordered) {
    if (remaining <= 0) break;
    outcome[entry.key] += 1;
    remaining -= 1;
  }
  return outcome;
}

/**
 * Builds the category budget view from the safe-to-spend pool, spending inputs
 * and either saved custom weights or suggested weights.
 */
export function buildBudgetAllocation(params: {
  pool: number;
  weights: WeightMap;
  source: "suggested" | "custom";
  spentByCategory?: Partial<Record<BudgetCategoryKey, number>>;
}): BudgetAllocationView {
  const pool = Math.max(0, Math.round(Number.isFinite(params.pool) ? params.pool : 0));
  const weights = normalizeWeights(params.weights);
  const amounts = allocatePool(pool, weights);

  const categories: CategoryAllocationView[] = BUDGET_CATEGORIES.map((category) => {
    const allocated = Math.round(amounts[category.key] ?? 0);
    const spent = Math.max(0, Math.round(safe(params.spentByCategory?.[category.key])));
    const remaining = Math.max(0, allocated - spent);
    const overSpent = Math.max(0, spent - allocated);
    const percentUsed = allocated > 0 ? (spent / allocated) * 100 : spent > 0 ? 999 : 0;
    return {
      key: category.key,
      label: category.label,
      color: category.color,
      description: category.description,
      share: weights[category.key] ?? 0,
      allocated,
      spent,
      remaining,
      overSpent,
      percentUsed,
    };
  });

  return {
    pool,
    categories,
    allocatedTotal: categories.reduce((total, category) => total + category.allocated, 0),
    unallocated: Math.round(amounts.unallocated ?? 0),
    spentTotal: categories.reduce((total, category) => total + category.spent, 0),
    remainingTotal: categories.reduce((total, category) => total + category.remaining, 0),
    source: params.source,
    weights,
  };
}

/** Convenience: resolve weights and build the view in one call. */
export function getAllocationForUser(params: {
  profile: FinancialProfile;
  summary: FinancialSummary;
  customWeights?: WeightMap | null;
  spentByCategory?: Partial<Record<BudgetCategoryKey, number>>;
}): { allocation: BudgetAllocationView; source: "suggested" | "custom" } {
  const resolved = resolveAllocationWeights(params.profile, params.customWeights);
  const allocation = buildBudgetAllocation({
    pool: params.summary.availableToSpend,
    weights: resolved.weights,
    source: resolved.source,
    spentByCategory: params.spentByCategory,
  });
  return { allocation, source: resolved.source };
}

/** Extracts a convenient remaining-rupee lookup from an allocation view. */
export function remainingByCategory(allocation: BudgetAllocationView): Record<BudgetCategoryKey, number> {
  const result = Object.fromEntries(BUDGET_CATEGORY_KEYS.map((key) => [key, 0])) as Record<
    BudgetCategoryKey,
    number
  >;
  for (const category of allocation.categories) {
    if (isBudgetCategory(category.key)) result[category.key] = category.remaining;
  }
  return result;
}

/**
 * Converts edited rupee amounts back into proportional weights for storage.
 * Returns null if the edits exceed the pool or contain no positive values.
 */
export function weightsFromAmounts(
  amounts: Partial<Record<BudgetCategoryKey, number>>,
  pool: number,
): { weights: WeightMap; total: number } | null {
  const budget = Math.max(0, Math.round(Number.isFinite(pool) ? pool : 0));
  if (budget <= 0) return null;
  const clean: WeightMap = {};
  let total = 0;
  for (const key of BUDGET_CATEGORY_KEYS) {
    const amount = Math.max(0, Math.round(safe(amounts[key])));
    clean[key] = amount;
    total += amount;
  }
  if (total > budget + 1) return null;
  if (total <= 0) return null;
  const weights = normalizeWeights({ ...clean, unallocated: Math.max(0, budget - total) });
  return { weights, total };
}

/** Human-friendly explanation of a category's remaining budget. */
export function describeCategoryBudget(category: CategoryAllocationView): string {
  const meta = BUDGET_CATEGORY_BY_KEY[category.key];
  if (category.allocated === 0) {
    return `No budget allocated to ${meta.label.toLowerCase()} this month.`;
  }
  if (category.overSpent > 0) {
    return `${meta.label} is over budget by ₹${category.overSpent.toLocaleString("en-IN")}.`;
  }
  return `₹${category.remaining.toLocaleString("en-IN")} left for ${meta.label.toLowerCase()} from a ₹${category.allocated.toLocaleString("en-IN")} allocation.`;
}
