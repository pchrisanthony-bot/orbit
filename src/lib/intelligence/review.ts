import { formatINR, formatPercent, monthLabel } from "@/lib/format";
import type { BudgetAllocationView } from "@/lib/engine/types";
import { aggregateMonth, type MonthActuals } from "./insights";
import type { TransactionRecord } from "@/lib/server/plan";

export interface ReviewCategoryRow {
  key: string;
  label: string;
  color: string;
  planned: number;
  actual: number;
  variance: number;
  status: "over" | "under" | "on_budget" | "unused";
}

export interface ReviewObservation {
  tone: "positive" | "warning" | "neutral";
  text: string;
}

export interface MonthlyReview {
  monthKey: string;
  monthName: string;
  isCurrentMonth: boolean;
  hasActivity: boolean;
  transactionCount: number;
  plan: {
    income: number;
    essentials: number;
    debt: number;
    savings: number;
    safetyBuffer: number;
    flexiblePool: number;
  };
  actual: {
    income: number;
    incomeSource: "recorded" | "planned";
    essentials: number;
    lifestyle: number;
    savings: number;
    purchases: number;
    purchaseCount: number;
  };
  variance: {
    income: number;
    essentials: number;
    lifestyle: number;
    savings: number;
  };
  categories: ReviewCategoryRow[];
  previous: {
    hasData: boolean;
    essentials: number;
    lifestyle: number;
    savings: number;
  } | null;
  observations: ReviewObservation[];
}

/**
 * Builds the monthly review from recorded transactions and the current plan.
 * Observations are only produced when there is data to support them.
 */
export function buildMonthlyReview(params: {
  monthKey: string;
  currentMonthKey: string;
  transactions: TransactionRecord[];
  previousMonthTransactions: TransactionRecord[] | null;
  allocation: BudgetAllocationView;
  plan: {
    income: number;
    essentials: number;
    debt: number;
    savings: number;
    safetyBuffer: number;
    flexiblePool: number;
  };
}): MonthlyReview {
  const actuals: MonthActuals = aggregateMonth(params.transactions);
  const prevActuals: MonthActuals | null = params.previousMonthTransactions
    ? aggregateMonth(params.previousMonthTransactions)
    : null;
  const isCurrentMonth = params.monthKey === params.currentMonthKey;
  const hasActivity = params.transactions.length > 0;
  const incomeSource: "recorded" | "planned" = actuals.incomeRecorded > 0 ? "recorded" : "planned";
  const actualIncome = incomeSource === "recorded" ? actuals.incomeRecorded : params.plan.income;

  const categories: ReviewCategoryRow[] = params.allocation.categories.map((category) => {
    const planned = category.allocated;
    const actual = Math.max(0, Math.round(actuals.lifestyleByCategory[category.key] ?? 0));
    const variance = planned - actual;
    let status: ReviewCategoryRow["status"];
    if (actual === 0) status = "unused";
    else if (variance < 0) status = "over";
    else if (planned > 0 && Math.abs(variance) <= planned * 0.05) status = "on_budget";
    else status = "under";
    return { key: category.key, label: category.label, color: category.color, planned, actual, variance, status };
  });

  const observations: ReviewObservation[] = [];
  const monthName = monthLabel(params.monthKey);

  if (!hasActivity) {
    return {
      monthKey: params.monthKey,
      monthName,
      isCurrentMonth,
      hasActivity: false,
      transactionCount: 0,
      plan: params.plan,
      actual: {
        income: actualIncome,
        incomeSource,
        essentials: 0,
        lifestyle: 0,
        savings: 0,
        purchases: 0,
        purchaseCount: 0,
      },
      variance: {
        income: actualIncome - params.plan.income,
        essentials: -params.plan.essentials,
        lifestyle: -params.plan.flexiblePool,
        savings: -params.plan.savings,
      },
      categories,
      previous: prevActuals
        ? {
            hasData: (params.previousMonthTransactions?.length ?? 0) > 0,
            essentials: prevActuals.essential,
            lifestyle: prevActuals.lifestyle,
            savings: prevActuals.savings,
          }
        : null,
      observations: [],
    };
  }

  const partial = isCurrentMonth ? " so far" : "";
  for (const category of categories) {
    if (category.actual > 0) {
      if (category.planned === 0) {
        observations.push({
          tone: "warning",
          text: `You recorded ${formatINR(category.actual)} on ${category.label.toLowerCase()}${partial} even though ${formatINR(0)} was allocated to it.`,
        });
      } else {
        const conjunction = category.variance >= 0 ? "and" : "but";
        observations.push({
          tone: category.status === "over" ? "warning" : "neutral",
          text: `You allocated ${formatINR(category.planned)} for ${category.label.toLowerCase()} ${conjunction} recorded ${formatINR(category.actual)}${partial}${category.variance < 0 ? ` — ${formatINR(Math.abs(category.variance))} over` : ""}.`,
        });
      }
    }
  }

  // Savings achievement
  if (params.plan.savings > 0) {
    if (actuals.savings >= params.plan.savings) {
      observations.push({
        tone: "positive",
        text: `You saved ${formatINR(actuals.savings)}${partial} against your ${formatINR(params.plan.savings)} monthly savings target.`,
      });
    } else if (actuals.savings === 0) {
      observations.push({
        tone: "warning",
        text: isCurrentMonth
          ? `No savings contributions are recorded for ${monthName} yet. Your plan reserves ${formatINR(params.plan.savings)}.`
          : `No savings contributions are recorded for ${monthName}. Your plan reserves ${formatINR(params.plan.savings)}.`,
      });
    } else {
      observations.push({
        tone: "neutral",
        text: `You've recorded ${formatINR(actuals.savings)} in savings${partial}, against a monthly target of ${formatINR(params.plan.savings)}.`,
      });
    }
  }

  // Essentials vs plan
  if (actuals.essential > params.plan.essentials) {
    observations.push({
      tone: "warning",
      text: `Essential spending${isCurrentMonth ? " is already" : " was"} ${formatINR(actuals.essential - params.plan.essentials)} above your ${formatINR(params.plan.essentials)} monthly plan${partial}.`,
    });
  }

  // Lifestyle (flexible pool) vs plan
  if (actuals.lifestyle > params.plan.flexiblePool) {
    observations.push({
      tone: "warning",
      text: `Flexible lifestyle spending${isCurrentMonth ? " is already" : " was"} ${formatINR(actuals.lifestyle - params.plan.flexiblePool)} above your ${formatINR(params.plan.flexiblePool)} safe-to-spend pool${partial}.`,
    });
  }

  // Commute comparison — only when both months have commute records
  if (params.previousMonthTransactions) {
    const currentCommute = actuals.byCategory["commute"] ?? 0;
    const previousCommute = prevActuals?.byCategory["commute"] ?? 0;
    if (currentCommute > 0 && previousCommute > 0 && currentCommute !== previousCommute) {
      const diff = currentCommute - previousCommute;
      if (diff > 0) {
        observations.push({
          tone: "warning",
          text: `Commute spending${isCurrentMonth ? " is already" : " was"} ${formatINR(diff)} higher than last month (${formatPercent((diff / previousCommute) * 100)}).`,
        });
      } else {
        observations.push({
          tone: "positive",
          text: `Commute spending${isCurrentMonth ? " so far is" : " was"} ${formatINR(Math.abs(diff))} lower than last month (${formatPercent((diff / previousCommute) * 100)}).`,
        });
      }
    }
  }

  return {
    monthKey: params.monthKey,
    monthName,
    isCurrentMonth,
    hasActivity: true,
    transactionCount: params.transactions.length,
    plan: params.plan,
    actual: {
      income: actualIncome,
      incomeSource,
      essentials: actuals.essential,
      lifestyle: actuals.lifestyle,
      savings: actuals.savings,
      purchases: actuals.purchaseTotal,
      purchaseCount: actuals.purchaseCount,
    },
    variance: {
      income: actualIncome - params.plan.income,
      essentials: actuals.essential - params.plan.essentials,
      lifestyle: actuals.lifestyle - params.plan.flexiblePool,
      savings: actuals.savings - params.plan.savings,
    },
    categories,
    previous: prevActuals
      ? {
          hasData: (params.previousMonthTransactions?.length ?? 0) > 0,
          essentials: prevActuals.essential,
          lifestyle: prevActuals.lifestyle,
          savings: prevActuals.savings,
        }
      : null,
    observations,
  };
}
