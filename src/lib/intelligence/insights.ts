import { formatINR, formatPercent } from "@/lib/format";
import type { BudgetAllocationView, FinancialProfile, FinancialSummary, Goal } from "@/lib/engine/types";
import type { GoalPlan } from "@/lib/engine/goals";
import type { TransactionRecord } from "@/lib/server/plan";

export interface Insight {
  id: string;
  tone: "positive" | "warning" | "neutral";
  title: string;
  body: string;
}

export function sumByBucket(transactions: TransactionRecord[], bucket: TransactionRecord["bucket"]): number {
  return transactions.filter((txn) => txn.bucket === bucket).reduce((total, txn) => total + txn.amount, 0);
}

export function sumByCategory(transactions: TransactionRecord[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const txn of transactions) {
    totals[txn.category] = (totals[txn.category] ?? 0) + txn.amount;
  }
  return totals;
}

/**
 * Generates observations ONLY from data that exists. Every sentence is
 * derived from the user's plan, allocations or recorded transactions.
 */
export function generateInsights(params: {
  profile: FinancialProfile;
  summary: FinancialSummary;
  allocation: BudgetAllocationView;
  goals: Goal[];
  goalPlans: GoalPlan[];
  currentTransactions: TransactionRecord[];
  previousTransactions: TransactionRecord[];
}): Insight[] {
  const { summary, allocation, goalPlans, currentTransactions, previousTransactions } = params;
  const insights: Insight[] = [];

  // 1 — Over-budget categories
  const over = allocation.categories.filter((category) => category.overSpent > 0);
  for (const category of over.slice(0, 2)) {
    insights.push({
      id: `over-${category.key}`,
      tone: "warning",
      title: `${category.label} is over budget by ${formatINR(category.overSpent)}`,
      body: `You've recorded ${formatINR(category.spent)} against a ${formatINR(category.allocated)} allocation this month. Rebalance from another category or slow down here.`,
    });
  }

  // 2 — Heavily used categories (>= 75% but not over)
  const heavy = allocation.categories
    .filter((category) => category.allocated > 0 && category.overSpent === 0 && category.percentUsed >= 75)
    .sort((a, b) => b.percentUsed - a.percentUsed)[0];
  if (heavy && insights.length < 3) {
    insights.push({
      id: `heavy-${heavy.key}`,
      tone: "warning",
      title: `${heavy.label}: ${formatPercent(heavy.percentUsed)} of this month's budget used`,
      body: `${formatINR(heavy.spent)} spent from ${formatINR(heavy.allocated)}, leaving ${formatINR(heavy.remaining)} for the rest of the month.`,
    });
  }

  // 3 — Food delivery / dining month-on-month (only when both months have data)
  const currentFoodDelivery = currentTransactions
    .filter((txn) => txn.bucket === "lifestyle" && txn.category === "dining" && /delivery/i.test(txn.description))
    .reduce((total, txn) => total + txn.amount, 0);
  const previousFoodDelivery = previousTransactions
    .filter((txn) => txn.bucket === "lifestyle" && txn.category === "dining" && /delivery/i.test(txn.description))
    .reduce((total, txn) => total + txn.amount, 0);
  if (currentFoodDelivery > 0 && previousFoodDelivery > 0) {
    const diff = currentFoodDelivery - previousFoodDelivery;
    if (diff > 0) {
      insights.push({
        id: "food-delivery-up",
        tone: "warning",
        title: `Food delivery is already ${formatINR(diff)} higher than all of last month`,
        body: `You've recorded ${formatINR(currentFoodDelivery)} on delivery so far this month, compared with ${formatINR(previousFoodDelivery)} last month.`,
      });
    } else if (diff < 0) {
      insights.push({
        id: "food-delivery-down",
        tone: "positive",
        title: `Food delivery is ${formatINR(Math.abs(diff))} lower than last month`,
        body: `You've recorded ${formatINR(currentFoodDelivery)} on delivery so far this month, compared with ${formatINR(previousFoodDelivery)} in the whole of last month.`,
      });
    }
  }

  // 4 — Goals status
  const achieved = goalPlans.filter((plan) => plan.status === "achieved").length;
  const behind = goalPlans.filter((plan) => plan.status === "behind");
  const needsPlan = goalPlans.filter((plan) => plan.status === "needs_plan");
  if (behind.length > 0) {
    const first = behind[0];
    insights.push({
      id: `goal-behind-${first.id}`,
      tone: "warning",
      title: `${first.name} needs ${formatINR(first.contributionGap)} more per month`,
      body: `Saving ${formatINR(first.requiredMonthly ?? first.contributionGap)} a month keeps it on schedule for ${first.targetDate ?? "its target date"}. You're currently setting aside ${formatINR(first.monthlyContribution)}.`,
    });
  } else if (goalPlans.length > 0 && achieved < goalPlans.length && needsPlan.length === 0) {
    const active = goalPlans.length - achieved;
    insights.push({
      id: "goals-on-track",
      tone: "positive",
      title: `${active} active savings goal${active === 1 ? " is" : "s are"} on track`,
      body: behind.length === 0 ? "Your planned monthly contributions meet every dated target. Keep contributions going to stay on schedule." : "",
    });
  }

  // 5 — Flexible budget remaining
  if (allocation.remainingTotal > 0 && insights.length < 4) {
    const top = [...allocation.categories]
      .filter((category) => category.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining)
      .slice(0, 2)
      .map((category) => `${category.label} ${formatINR(category.remaining)}`);
    insights.push({
      id: "budget-remaining",
      tone: "neutral",
      title: `${formatINR(allocation.remainingTotal)} remains across your flexible budgets`,
      body: top.length > 0 ? `Largest remaining envelopes: ${top.join(" · ")}. This is the money already cleared for lifestyle spending after essentials, EMIs, savings and your buffer.` : "This is the money already cleared for lifestyle spending.",
    });
  }

  // 6 — Commute share of income
  if (summary.income.takeHome > 0 && summary.essentials.commute > 0 && insights.length < 4) {
    const share = (summary.essentials.commute / summary.income.takeHome) * 100;
    insights.push({
      id: "commute-share",
      tone: "neutral",
      title: `Your commute takes ${formatPercent(share, { decimals: 1 })} of take-home pay`,
      body: `${formatINR(summary.essentials.commute)} a month, calculated from your ${params.profile.transportMode.replace("_", " ")} profile${summary.essentials.commuteSource === "manual" ? " using your manual override" : ""}.`,
    });
  }

  return insights.slice(0, 4);
}

/** Aggregated actuals for a month, used by both dashboard and review. */
export interface MonthActuals {
  essential: number;
  lifestyle: number;
  savings: number;
  incomeRecorded: number;
  byCategory: Record<string, number>;
  lifestyleByCategory: Partial<Record<string, number>>;
  purchaseCount: number;
  purchaseTotal: number;
}

export function aggregateMonth(transactions: TransactionRecord[]): MonthActuals {
  const byCategory = sumByCategory(transactions);
  const lifestyleByCategory: Partial<Record<string, number>> = {};
  for (const txn of transactions) {
    if (txn.bucket === "lifestyle") {
      lifestyleByCategory[txn.category] = (lifestyleByCategory[txn.category] ?? 0) + txn.amount;
    }
  }
  const purchases = transactions.filter((txn) => txn.bucket === "lifestyle" && txn.source === "purchase");
  return {
    essential: sumByBucket(transactions, "essential"),
    lifestyle: sumByBucket(transactions, "lifestyle"),
    savings: sumByBucket(transactions, "savings"),
    incomeRecorded: sumByBucket(transactions, "income"),
    byCategory,
    lifestyleByCategory,
    purchaseCount: purchases.length,
    purchaseTotal: purchases.reduce((total, txn) => total + txn.amount, 0),
  };
}
