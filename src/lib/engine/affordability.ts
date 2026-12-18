export interface PurchaseAssessment {
  totalCost: number;
  categoryLabel: string;
  categoryAllocated: number;
  categorySpentBefore: number;
  categoryRemainingBefore: number;
  categorySpentAfter: number;
  categoryRemainingAfter: number;
  /** True only when the full purchase cost fits inside the remaining category budget. */
  affordable: boolean;
  shortfall: number;
  impactLines: string[];
  verdict: string;
}

function rupee(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

/**
 * Purchase affordability check. It deliberately ignores bank balance and the
 * emergency fund: a purchase is affordable only if it fits the remaining
 * category budget derived from safe-to-spend.
 */
export function assessPurchase(params: {
  totalCost: number;
  categoryAllocated: number;
  categorySpent: number;
  categoryLabel: string;
}): PurchaseAssessment {
  const totalCost = Math.max(0, Math.round(Number(params.totalCost) || 0));
  const categoryAllocated = Math.max(0, Math.round(Number(params.categoryAllocated) || 0));
  const categorySpentBefore = Math.max(0, Math.round(Number(params.categorySpent) || 0));
  const categoryRemainingBefore = Math.max(0, categoryAllocated - categorySpentBefore);
  const affordable = totalCost <= categoryRemainingBefore;
  const shortfall = Math.max(0, totalCost - categoryRemainingBefore);
  const categoryRemainingAfter = affordable ? categoryRemainingBefore - totalCost : 0;
  const categorySpentAfter = categorySpentBefore + totalCost;

  const impactLines: string[] = [];
  if (categoryAllocated === 0) {
    impactLines.push(
      `You have no ${params.categoryLabel.toLowerCase()} budget allocated this month, so this purchase does not fit your plan.`,
    );
  } else if (affordable) {
    impactLines.push(
      `Your ${params.categoryLabel.toLowerCase()} budget would decrease from ${rupee(categoryRemainingBefore)} to ${rupee(categoryRemainingAfter)}.`,
    );
  } else {
    impactLines.push(
      `The total cost of ${rupee(totalCost)} is ${rupee(shortfall)} above your remaining ${params.categoryLabel.toLowerCase()} budget of ${rupee(categoryRemainingBefore)}.`,
    );
  }
  impactLines.push("Your emergency fund and other savings goals are not used for this purchase.");

  let verdict: string;
  if (affordable && totalCost === 0) {
    verdict = "No cost recorded for this purchase.";
  } else if (affordable) {
    verdict = `Fits your remaining ${params.categoryLabel.toLowerCase()} budget with ${rupee(categoryRemainingAfter)} left.`;
  } else {
    verdict = `Not affordable from this month's ${params.categoryLabel.toLowerCase()} budget. Add it to a savings goal or reallocate your budget.`;
  }

  return {
    totalCost,
    categoryLabel: params.categoryLabel,
    categoryAllocated,
    categorySpentBefore,
    categoryRemainingBefore,
    categorySpentAfter,
    categoryRemainingAfter,
    affordable,
    shortfall,
    impactLines,
    verdict,
  };
}

/**
 * Simulates moving money between category budgets without exceeding the pool.
 * Used by the budget editor preview.
 */
export function reallocationImpact(params: {
  categoryLabel: string;
  currentAllocation: number;
  newAllocation: number;
  unallocated: number;
}): string {
  const delta = Math.round(params.newAllocation - params.currentAllocation);
  const direction = delta > 0 ? "increase" : delta < 0 ? "decrease" : "keep";
  if (delta === 0) return `${params.categoryLabel} stays at ${rupee(params.currentAllocation)}.`;
  return `${params.categoryLabel} would ${direction} by ${rupee(Math.abs(delta))}. ${rupee(params.unallocated)} of your flexible pool is currently unallocated.`;
}
