import { describe, expect, it } from "vitest";
import { buildMonthlyReview } from "@/lib/intelligence/review";
import { buildBudgetAllocation } from "@/lib/engine/budgets";
import type { TransactionRecord } from "@/lib/server/plan";
import type { WeightMap } from "@/lib/engine/types";

const WEIGHTS: WeightMap = { clothing: 0.3, dining: 0.2, misc: 0.1, unallocated: 0.4 };
const POOL = 10_000;

const PLAN = {
  income: 65_000,
  essentials: 36_140,
  debt: 5_000,
  savings: 9_750,
  safetyBuffer: 2_000,
  flexiblePool: POOL,
};

function allocation(spentByCategory: Partial<Record<string, number>> = {}) {
  return buildBudgetAllocation({ pool: POOL, weights: WEIGHTS, source: "custom", spentByCategory });
}

let counter = 0;
function txn(partial: Partial<TransactionRecord> & Pick<TransactionRecord, "category" | "amount" | "bucket">): TransactionRecord {
  counter += 1;
  return {
    id: `txn_${counter}`,
    userId: "usr_test",
    description: "Test record",
    isEssential: partial.bucket === "essential",
    occurredOn: "2026-06-10",
    goalId: null,
    source: "manual",
    createdAt: "2026-06-10T10:00:00.000Z",
    ...partial,
  };
}

function review(overrides: Partial<Parameters<typeof buildMonthlyReview>[0]> = {}) {
  return buildMonthlyReview({
    monthKey: "2026-06",
    currentMonthKey: "2026-06",
    transactions: [],
    previousMonthTransactions: null,
    allocation: allocation(),
    plan: PLAN,
    ...overrides,
  });
}

describe("buildMonthlyReview — no activity", () => {
  it("returns an honest empty month without observations", () => {
    const result = review();
    expect(result.monthName).toBe("June 2026");
    expect(result.isCurrentMonth).toBe(true);
    expect(result.hasActivity).toBe(false);
    expect(result.transactionCount).toBe(0);
    expect(result.actual).toEqual({
      income: 65_000,
      incomeSource: "planned",
      essentials: 0,
      lifestyle: 0,
      savings: 0,
      purchases: 0,
      purchaseCount: 0,
    });
    expect(result.variance).toEqual({
      income: 0,
      essentials: -36_140,
      lifestyle: -POOL,
      savings: -9_750,
    });
    expect(result.previous).toBeNull();
    expect(result.observations).toEqual([]);
    for (const category of result.categories) {
      expect(category.actual).toBe(0);
      expect(category.status).toBe("unused");
    }
    const clothing = result.categories.find((category) => category.key === "clothing")!;
    expect(clothing.planned).toBe(3_000);
    expect(clothing.variance).toBe(3_000);
    const travel = result.categories.find((category) => category.key === "travel")!;
    expect(travel.planned).toBe(0);
  });

  it("reports previous-month totals when given an empty previous month", () => {
    const result = review({ previousMonthTransactions: [] });
    expect(result.previous).toEqual({ hasData: false, essentials: 0, lifestyle: 0, savings: 0 });
  });
});

describe("buildMonthlyReview — with activity", () => {
  const current: TransactionRecord[] = [
    txn({ category: "income", description: "Monthly salary", amount: 65_000, bucket: "income" }),
    txn({ category: "clothing", description: "Meridian Oversized Tee", amount: 2_500, bucket: "lifestyle", source: "purchase" }),
    txn({ category: "dining", description: "Weekend dinner", amount: 2_600, bucket: "lifestyle" }),
    txn({ category: "misc", description: "Gift wrap", amount: 970, bucket: "lifestyle" }),
    txn({ category: "savings", description: "Goal contribution", amount: 5_000, bucket: "savings" }),
    txn({ category: "commute", description: "Metro pass", amount: 2_200, bucket: "essential" }),
  ];

  it("aggregates actuals, variances and category statuses", () => {
    const result = review({
      transactions: current,
      allocation: allocation({ clothing: 2_500, dining: 2_600, misc: 970 }),
    });

    expect(result.hasActivity).toBe(true);
    expect(result.transactionCount).toBe(6);
    expect(result.actual).toEqual({
      income: 65_000,
      incomeSource: "recorded",
      essentials: 2_200,
      lifestyle: 6_070,
      savings: 5_000,
      purchases: 2_500,
      purchaseCount: 1,
    });
    expect(result.variance).toEqual({
      income: 0,
      essentials: 2_200 - 36_140,
      lifestyle: 6_070 - POOL,
      savings: 5_000 - 9_750,
    });

    const byKey = Object.fromEntries(result.categories.map((category) => [category.key, category]));
    expect(byKey.clothing).toMatchObject({ planned: 3_000, actual: 2_500, variance: 500, status: "under" });
    expect(byKey.dining).toMatchObject({ planned: 2_000, actual: 2_600, variance: -600, status: "over" });
    expect(byKey.misc).toMatchObject({ planned: 1_000, actual: 970, variance: 30, status: "on_budget" });
    expect(byKey.footwear).toMatchObject({ planned: 0, actual: 0, variance: 0, status: "unused" });
    expect(byKey.footwear.label).toBe("Footwear");
    expect(byKey.clothing.color).toBeTruthy();
  });

  it("writes observation lines for active categories and partial savings", () => {
    const result = review({
      transactions: current,
      allocation: allocation({ clothing: 2_500, dining: 2_600, misc: 970 }),
    });
    expect(result.observations).toEqual([
      {
        tone: "neutral",
        text: "You allocated ₹3,000 for clothing and recorded ₹2,500 so far.",
      },
      {
        tone: "warning",
        text: "You allocated ₹2,000 for dining but recorded ₹2,600 so far — ₹600 over.",
      },
      {
        tone: "neutral",
        text: "You allocated ₹1,000 for miscellaneous and recorded ₹970 so far.",
      },
      {
        tone: "neutral",
        text: "You've recorded ₹5,000 in savings so far, against a monthly target of ₹9,750.",
      },
    ]);
  });

  it("drops 'so far' language when reviewing a completed month", () => {
    const result = review({
      monthKey: "2026-05",
      currentMonthKey: "2026-06",
      transactions: current,
      allocation: allocation({ clothing: 2_500, dining: 2_600, misc: 970 }),
    });
    expect(result.isCurrentMonth).toBe(false);
    expect(result.monthName).toBe("May 2026");
    expect(result.observations[0].text).toBe("You allocated ₹3,000 for clothing and recorded ₹2,500.");
    expect(result.observations[1].text).toBe("You allocated ₹2,000 for dining but recorded ₹2,600 — ₹600 over.");
    expect(result.observations[3].text).toBe("You've recorded ₹5,000 in savings, against a monthly target of ₹9,750.");
    expect(result.observations.join(" ")).not.toMatch(/so far|already/);
  });

  it("uses the planned income when no income was recorded", () => {
    const result = review({ transactions: current.filter((item) => item.bucket !== "income") });
    expect(result.actual.income).toBe(65_000);
    expect(result.actual.incomeSource).toBe("planned");
    expect(result.variance.income).toBe(0);
  });

  it("celebrates savings that reach the monthly target", () => {
    const result = review({
      transactions: [txn({ category: "savings", description: "Savings", amount: 10_000, bucket: "savings" })],
    });
    expect(result.observations).toContainEqual({
      tone: "positive",
      text: "You saved ₹10,000 so far against your ₹9,750 monthly savings target.",
    });
  });

  it("flags a month with no savings contributions yet", () => {
    const result = review({
      transactions: [txn({ category: "clothing", description: "Tee", amount: 500, bucket: "lifestyle" })],
      allocation: allocation({ clothing: 500 }),
    });
    expect(result.observations).toContainEqual({
      tone: "warning",
      text: "No savings contributions are recorded for June 2026 yet. Your plan reserves ₹9,750.",
    });
  });

  it("flags essentials and lifestyle spending above plan", () => {
    const result = review({
      transactions: [
        txn({ category: "debt", description: "EMIs", amount: 40_000, bucket: "essential" }),
        txn({ category: "dining", description: "Dining", amount: 10_500, bucket: "lifestyle" }),
      ],
      allocation: allocation({ dining: 10_500 }),
    });
    expect(result.observations).toContainEqual({
      tone: "warning",
      text: "Essential spending is already ₹3,860 above your ₹36,140 monthly plan so far.",
    });
    expect(result.observations).toContainEqual({
      tone: "warning",
      text: "Flexible lifestyle spending is already ₹500 above your ₹10,000 safe-to-spend pool so far.",
    });
    const dining = result.observations.find((item) => item.text.includes("for dining"));
    expect(dining?.tone).toBe("warning");
    expect(dining?.text).toContain("₹8,500 over");
  });

  it("uses past-tense wording for over-plan lines in a completed month", () => {
    const result = review({
      monthKey: "2026-05",
      currentMonthKey: "2026-06",
      transactions: [
        txn({ category: "debt", description: "EMIs", amount: 40_000, bucket: "essential" }),
        txn({ category: "dining", description: "Dining", amount: 10_500, bucket: "lifestyle" }),
      ],
      allocation: allocation({ dining: 10_500 }),
    });
    expect(result.observations).toContainEqual({
      tone: "warning",
      text: "Essential spending was ₹3,860 above your ₹36,140 monthly plan.",
    });
    expect(result.observations).toContainEqual({
      tone: "warning",
      text: "Flexible lifestyle spending was ₹500 above your ₹10,000 safe-to-spend pool.",
    });
  });

  it("flags spending in a category with zero allocation", () => {
    const result = review({
      transactions: [txn({ category: "travel", description: "Cab to airport", amount: 100, bucket: "lifestyle" })],
      allocation: allocation({ travel: 100 }),
    });
    expect(result.observations).toContainEqual({
      tone: "warning",
      text: "You recorded ₹100 on travel so far even though ₹0 was allocated to it.",
    });
  });

  it("compares commute spending with the previous month only when both months have data", () => {
    const previous = [
      txn({ category: "commute", description: "Metro pass", amount: 1_800, bucket: "essential" }),
      txn({ category: "rent", description: "Rent", amount: 36_000, bucket: "essential" }),
      txn({ category: "dining", description: "Dining", amount: 8_000, bucket: "lifestyle" }),
      txn({ category: "savings", description: "Savings", amount: 9_750, bucket: "savings" }),
    ];

    const higher = review({
      transactions: [txn({ category: "commute", description: "Metro pass", amount: 2_200, bucket: "essential" })],
      previousMonthTransactions: previous,
    });
    expect(higher.previous).toEqual({ hasData: true, essentials: 37_800, lifestyle: 8_000, savings: 9_750 });
    expect(higher.observations).toContainEqual({
      tone: "warning",
      text: "Commute spending is already ₹400 higher than last month (22%).",
    });

    const lower = review({
      transactions: [txn({ category: "commute", description: "Metro pass", amount: 1_500, bucket: "essential" })],
      previousMonthTransactions: previous,
    });
    expect(lower.observations).toContainEqual({
      tone: "positive",
      text: "Commute spending so far is ₹300 lower than last month (−17%).",
    });

    const lowerPast = review({
      monthKey: "2026-05",
      currentMonthKey: "2026-06",
      transactions: [txn({ category: "commute", description: "Metro pass", amount: 1_500, bucket: "essential" })],
      previousMonthTransactions: previous,
    });
    expect(lowerPast.observations).toContainEqual({
      tone: "positive",
      text: "Commute spending was ₹300 lower than last month (−17%).",
    });
  });

  it("skips the commute comparison without previous-month records or when either side is zero", () => {
    const withPreviousButNoCommute = review({
      transactions: [txn({ category: "commute", description: "Metro", amount: 2_200, bucket: "essential" })],
      previousMonthTransactions: [txn({ category: "rent", description: "Rent", amount: 20_000, bucket: "essential" })],
    });
    expect(withPreviousButNoCommute.observations.join(" ")).not.toContain("Commute spending");

    const noCurrentCommute = review({
      transactions: [txn({ category: "rent", description: "Rent", amount: 20_000, bucket: "essential" })],
      previousMonthTransactions: [txn({ category: "commute", description: "Metro", amount: 1_800, bucket: "essential" })],
    });
    expect(noCurrentCommute.observations.join(" ")).not.toContain("Commute spending");

    const noPrevious = review({
      transactions: [txn({ category: "commute", description: "Metro", amount: 2_200, bucket: "essential" })],
    });
    expect(noPrevious.observations.join(" ")).not.toContain("Commute spending");
  });

  it("treats spending within 5% of allocation as on budget", () => {
    // Clothing planned ₹3,000; ₹2,900 and ₹3,100 are both inside the 5% band.
    const under = review({
      transactions: [txn({ category: "clothing", description: "Tee", amount: 2_900, bucket: "lifestyle" })],
      allocation: allocation({ clothing: 2_900 }),
    });
    expect(under.categories.find((category) => category.key === "clothing")!.status).toBe("on_budget");

    const slightOver = review({
      transactions: [txn({ category: "clothing", description: "Tee", amount: 3_100, bucket: "lifestyle" })],
      allocation: allocation({ clothing: 3_100 }),
    });
    // Any overspend is "over" even when it is within 5% of the allocation.
    expect(slightOver.categories.find((category) => category.key === "clothing")!.status).toBe("over");
  });
});
