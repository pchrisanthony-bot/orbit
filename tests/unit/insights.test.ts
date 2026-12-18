import { describe, expect, it } from "vitest";
import { generateInsights } from "@/lib/intelligence/insights";
import { calculateFinancials, createEmptyProfile } from "@/lib/engine/finance";
import { analyzeGoal } from "@/lib/engine/goals";
import { buildBudgetAllocation, getAllocationForUser } from "@/lib/engine/budgets";
import type { BudgetAllocationView, Goal, WeightMap } from "@/lib/engine/types";
import type { TransactionRecord } from "@/lib/server/plan";
import { DEMO_ALLOCATIONS, DEMO_SPENT, demoProfile } from "./helpers";

const NOW = new Date(2026, 0, 15, 12, 0, 0);

function txn(
  partial: Partial<TransactionRecord> & Pick<TransactionRecord, "category" | "amount" | "bucket">,
): TransactionRecord {
  return {
    id: `txn_${partial.category}_${partial.amount}`,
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

function demoContext(overrides: { spent?: Record<string, number>; goals?: Goal[] } = {}) {
  const profile = demoProfile();
  const goals = overrides.goals ?? [];
  const summary = calculateFinancials(profile, goals);
  const { allocation } = getAllocationForUser({
    profile,
    summary,
    spentByCategory: { ...DEMO_SPENT, ...(overrides.spent ?? {}) },
  });
  return { profile, summary, allocation, goals };
}

function insightsFor(params: {
  profile?: ReturnType<typeof demoProfile>;
  summary: ReturnType<typeof calculateFinancials>;
  allocation: BudgetAllocationView;
  goals?: Goal[];
  goalPlans?: ReturnType<typeof analyzeGoal>[];
  currentTransactions?: TransactionRecord[];
  previousTransactions?: TransactionRecord[];
}) {
  return generateInsights({
    profile: params.profile ?? demoProfile(),
    summary: params.summary,
    allocation: params.allocation,
    goals: params.goals ?? [],
    goalPlans: params.goalPlans ?? [],
    currentTransactions: params.currentTransactions ?? [],
    previousTransactions: params.previousTransactions ?? [],
  });
}

const CUSTOM_WEIGHTS: WeightMap = { clothing: 0.3, dining: 0.2, misc: 0.1, unallocated: 0.4 };

function customAllocation(spent: Record<string, number>): BudgetAllocationView {
  return buildBudgetAllocation({ pool: 10_000, weights: CUSTOM_WEIGHTS, source: "custom", spentByCategory: spent });
}

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: "goal_test",
    name: "Japan trip",
    targetAmount: 100_000,
    currentAmount: 52_000,
    targetDate: "2026-12-01",
    monthlyContribution: 3_000,
    priority: "medium",
    category: "travel",
    ...overrides,
  };
}

describe("generateInsights — demo profile", () => {
  it("splits the safe-to-spend pool into the documented demo envelopes", () => {
    const { summary, allocation } = demoContext();
    expect(summary.availableToSpend).toBe(12_110);
    for (const [key, allocated] of Object.entries(DEMO_ALLOCATIONS)) {
      expect(allocation.categories.find((category) => category.key === key)!.allocated, key).toBe(allocated);
    }
    expect(allocation.remainingTotal).toBe(9_211);
    const byKey = Object.fromEntries(allocation.categories.map((category) => [category.key, category]));
    expect(byKey.clothing).toMatchObject({ spent: 500, remaining: 1_365, overSpent: 0 });
    expect(byKey.dining).toMatchObject({ spent: 1_900, remaining: 359, overSpent: 0 });
    expect(byKey.entertainment).toMatchObject({ spent: 499, remaining: 872, overSpent: 0 });
    expect(byKey.electronics).toMatchObject({ spent: 0, remaining: 1_260, overSpent: 0 });
  });

  it("reports only observations that the recorded data supports", () => {
    const { profile, summary, allocation } = demoContext();
    const insights = insightsFor({ profile, summary, allocation });

    expect(insights.map((insight) => insight.id)).toEqual(["heavy-dining", "budget-remaining", "commute-share"]);
    expect(insights[0]).toMatchObject({
      tone: "warning",
      title: "Dining: 84% of this month's budget used",
      body: "₹1,900 spent from ₹2,259, leaving ₹359 for the rest of the month.",
    });
    expect(insights[1]).toMatchObject({
      tone: "neutral",
      title: "₹9,211 remains across your flexible budgets",
      body: "Largest remaining envelopes: Clothing ₹1,365 · Travel ₹1,287. This is the money already cleared for lifestyle spending after essentials, EMIs, savings and your buffer.",
    });
    expect(insights[2]).toMatchObject({
      tone: "neutral",
      title: "Your commute takes 4.1% of take-home pay",
      body: "₹2,640 a month, calculated from your metro profile.",
    });
  });

  it("produces no insights when there is no data at all", () => {
    const profile = createEmptyProfile();
    const summary = calculateFinancials(profile);
    const { allocation } = getAllocationForUser({ profile, summary });
    expect(insightsFor({ profile, summary, allocation })).toEqual([]);
  });
});

describe("generateInsights — budgets", () => {
  it("flags the most overspent categories first, then the most heavily used one", () => {
    const summary = calculateFinancials(demoProfile());
    // Clothing ₹3,000 allocated / ₹2,500 spent (83.3%); dining ₹2,000 / ₹2,600 (over by ₹600);
    // miscellaneous ₹1,000 / ₹500 (50%).
    const allocation = customAllocation({ clothing: 2_500, dining: 2_600, misc: 500 });
    const insights = insightsFor({ summary, allocation });

    expect(insights.map((insight) => insight.id)).toEqual([
      "over-dining",
      "heavy-clothing",
      "budget-remaining",
      "commute-share",
    ]);
    expect(insights[0]).toMatchObject({
      tone: "warning",
      title: "Dining is over budget by ₹600",
      body: "You've recorded ₹2,600 against a ₹2,000 allocation this month. Rebalance from another category or slow down here.",
    });
    expect(insights[1]).toMatchObject({
      tone: "warning",
      title: "Clothing: 83% of this month's budget used",
      body: "₹2,500 spent from ₹3,000, leaving ₹500 for the rest of the month.",
    });
    expect(insights[2].title).toBe("₹1,000 remains across your flexible budgets");
    expect(insights[2].body).toContain("Largest remaining envelopes: Clothing ₹500 · Miscellaneous ₹500");
  });

  it("caps overspend callouts at two and skips the heavy-usage line when a category is over", () => {
    const summary = calculateFinancials(demoProfile());
    // Clothing and dining are over; miscellaneous still has ₹500 left.
    const allocation = customAllocation({ clothing: 3_600, dining: 2_600, misc: 500 });
    const insights = insightsFor({ summary, allocation });
    const ids = insights.map((insight) => insight.id);
    expect(ids).toEqual(["over-clothing", "over-dining", "budget-remaining", "commute-share"]);
    expect(ids.find((id) => id.startsWith("heavy-"))).toBeUndefined();
    expect(insights[0].title).toBe("Clothing is over budget by ₹600");
    expect(insights[1].title).toBe("Dining is over budget by ₹600");
    expect(insights[2].title).toBe("₹500 remains across your flexible budgets");
    expect(insights[2].body).toContain("Largest remaining envelopes: Miscellaneous ₹500");
    expect(insights[3].id).toBe("commute-share");
  });

  it("skips the remaining-budget line when nothing is left and flags fully used envelopes", () => {
    const summary = calculateFinancials(demoProfile());
    const allocation = customAllocation({ clothing: 3_000, dining: 2_000, misc: 1_000 });
    const insights = insightsFor({ summary, allocation });
    expect(insights.map((insight) => insight.id)).toEqual(["heavy-clothing", "commute-share"]);
    expect(insights[0].title).toBe("Clothing: 100% of this month's budget used");
    expect(insights.some((insight) => insight.id === "budget-remaining")).toBe(false);
  });
});

describe("generateInsights — food delivery month on month", () => {
  const allocation = buildBudgetAllocation({
    pool: 10_000,
    weights: { dining: 1 },
    source: "custom",
    spentByCategory: { dining: 900 },
  });
  const summary = calculateFinancials(demoProfile());

  it("warns when delivery spending has already passed last month", () => {
    const insights = insightsFor({
      summary,
      allocation,
      currentTransactions: [txn({ category: "dining", description: "Food delivery via Swiggy", amount: 900, bucket: "lifestyle" })],
      previousTransactions: [txn({ category: "dining", description: "Food delivery", amount: 500, bucket: "lifestyle" })],
    });
    expect(insights[0]).toEqual({
      id: "food-delivery-up",
      tone: "warning",
      title: "Food delivery is already ₹400 higher than all of last month",
      body: "You've recorded ₹900 on delivery so far this month, compared with ₹500 last month.",
    });
  });

  it("celebrates lower delivery spending", () => {
    const lowerAllocation = buildBudgetAllocation({
      pool: 10_000,
      weights: { dining: 1 },
      source: "custom",
      spentByCategory: { dining: 400 },
    });
    const insights = insightsFor({
      summary,
      allocation: lowerAllocation,
      currentTransactions: [txn({ category: "dining", description: "Food delivery", amount: 400, bucket: "lifestyle" })],
      previousTransactions: [txn({ category: "dining", description: "Swiggy delivery", amount: 700, bucket: "lifestyle" })],
    });
    expect(insights[0]).toEqual({
      id: "food-delivery-down",
      tone: "positive",
      title: "Food delivery is ₹300 lower than last month",
      body: "You've recorded ₹400 on delivery so far this month, compared with ₹700 in the whole of last month.",
    });
  });

  it("stays silent unless both months have delivery records", () => {
    const onlyCurrent = insightsFor({
      summary,
      allocation,
      currentTransactions: [txn({ category: "dining", description: "Food delivery", amount: 900, bucket: "lifestyle" })],
      previousTransactions: [txn({ category: "dining", description: "Dinner with friends", amount: 2_000, bucket: "lifestyle" })],
    });
    expect(onlyCurrent.map((insight) => insight.id)).not.toContain("food-delivery-up");

    const onlyPrevious = insightsFor({
      summary,
      allocation,
      previousTransactions: [txn({ category: "dining", description: "Food delivery", amount: 500, bucket: "lifestyle" })],
    });
    expect(onlyPrevious.map((insight) => insight.id)).not.toContain("food-delivery-down");
  });
});

describe("generateInsights — goals", () => {
  const summary = calculateFinancials(demoProfile());
  const allocation = customAllocation({});

  it("quantifies the monthly gap for a goal that is behind schedule", () => {
    const behind = goal();
    const insights = insightsFor({
      summary,
      allocation,
      goals: [behind],
      goalPlans: [analyzeGoal(behind, NOW)],
    });
    expect(insights[0]).toEqual({
      id: "goal-behind-goal_test",
      tone: "warning",
      title: "Japan trip needs ₹1,800 more per month",
      body: "Saving ₹4,800 a month keeps it on schedule for 2026-12-01. You're currently setting aside ₹3,000.",
    });
  });

  it("confirms on-track goals with correct pluralisation", () => {
    const one = goal({ id: "g1", monthlyContribution: 5_000 });
    const single = insightsFor({
      summary,
      allocation,
      goals: [one],
      goalPlans: [analyzeGoal(one, NOW)],
    });
    expect(single[0]).toMatchObject({
      id: "goals-on-track",
      tone: "positive",
      title: "1 active savings goal is on track",
      body: "Your planned monthly contributions meet every dated target. Keep contributions going to stay on schedule.",
    });

    const twoA = goal({ id: "g1", monthlyContribution: 5_000 });
    const twoB = goal({ id: "g2", name: "New laptop", category: "electronics", targetAmount: 70_000, currentAmount: 22_000, targetDate: "2026-12-01", monthlyContribution: 5_000 });
    const double = insightsFor({
      summary,
      allocation,
      goals: [twoA, twoB],
      goalPlans: [analyzeGoal(twoA, NOW), analyzeGoal(twoB, NOW)],
    });
    expect(double[0].title).toBe("2 active savings goals are on track");
  });

  it("ignores achieved goals and goals that still need a plan", () => {
    const achieved = goal({ id: "g_done", currentAmount: 120_000, monthlyContribution: 0 });
    const needsPlan = goal({ id: "g_plan", targetDate: null, monthlyContribution: 0 });
    const achievedInsights = insightsFor({
      summary,
      allocation,
      goals: [achieved],
      goalPlans: [analyzeGoal(achieved, NOW)],
    });
    expect(achievedInsights.map((insight) => insight.id)).not.toContain("goals-on-track");

    const needsPlanInsights = insightsFor({
      summary,
      allocation,
      goals: [needsPlan],
      goalPlans: [analyzeGoal(needsPlan, NOW)],
    });
    expect(needsPlanInsights.map((insight) => insight.id)).not.toContain("goals-on-track");
  });
});

describe("generateInsights — limits and guards", () => {
  it("returns at most four insights, prioritising urgent ones", () => {
    const summary = calculateFinancials(demoProfile());
    const allocation = customAllocation({ clothing: 3_500, dining: 2_600, misc: 500 });
    const behind = goal();
    const insights = insightsFor({
      summary,
      allocation,
      goals: [behind],
      goalPlans: [analyzeGoal(behind, NOW)],
      currentTransactions: [
        txn({ category: "clothing", description: "Tee", amount: 3_500, bucket: "lifestyle" }),
        txn({ category: "dining", description: "Food delivery", amount: 900, bucket: "lifestyle" }),
      ],
      previousTransactions: [txn({ category: "dining", description: "Food delivery", amount: 500, bucket: "lifestyle" })],
    });
    expect(insights).toHaveLength(4);
    expect(insights.map((insight) => insight.id)).toEqual([
      "over-clothing",
      "over-dining",
      "food-delivery-up",
      "goal-behind-goal_test",
    ]);
  });

  it("omits commute commentary when no commute cost or income exists", () => {
    const profile = createEmptyProfile();
    const summary = calculateFinancials(profile);
    const allocation = customAllocation({});
    const insights = insightsFor({ profile, summary, allocation });
    expect(insights.map((insight) => insight.id)).not.toContain("commute-share");
  });

  it("mentions a manual commute override in the commute-share body", () => {
    const profile = demoProfile({ commuteMonthlyOverride: 2_500 });
    const summary = calculateFinancials(profile);
    expect(summary.essentials.commute).toBe(2_500);
    expect(summary.essentials.commuteSource).toBe("manual");
    const allocation = buildBudgetAllocation({ pool: 0, weights: {}, source: "suggested" });
    const insights = insightsFor({ profile, summary, allocation });
    const commute = insights.find((insight) => insight.id === "commute-share")!;
    expect(commute.body).toBe("₹2,500 a month, calculated from your metro profile using your manual override.");
    expect(commute.title).toBe("Your commute takes 3.8% of take-home pay");
  });
});
