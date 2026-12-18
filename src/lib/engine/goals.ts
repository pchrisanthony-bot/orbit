import { addMonths, clamp, monthsUntil, parseDateKey, toDateKey } from "@/lib/format";
import type { Goal } from "./types";

export type GoalStatus = "achieved" | "on_track" | "behind" | "needs_plan";

export interface GoalPlan extends Goal {
  remaining: number;
  progressPct: number;
  monthsLeft: number | null;
  requiredMonthly: number | null;
  contributionGap: number;
  onTrack: boolean;
  status: GoalStatus;
  statusLabel: string;
  projectedDate: string | null;
  monthsToFinish: number | null;
  deadlinePassed: boolean;
  note: string;
}

/**
 * Pure goal maths shared by the Goals page, wishlist planner and assistant.
 * All dates are calendar months; contributions are assumed to happen monthly.
 */
export function analyzeGoal(goal: Goal, now: Date = new Date()): GoalPlan {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetAmount = Math.max(0, Math.round(Number(goal.targetAmount) || 0));
  const currentAmount = Math.max(0, Math.round(Number(goal.currentAmount) || 0));
  const monthlyContribution = Math.max(0, Math.round(Number(goal.monthlyContribution) || 0));
  const remaining = Math.max(0, targetAmount - currentAmount);
  const progressPct = targetAmount > 0 ? clamp((currentAmount / targetAmount) * 100, 0, 100) : 0;

  const targetDate = goal.targetDate ? parseDateKey(goal.targetDate) : null;
  const deadlinePassed = targetDate ? targetDate < today && remaining > 0 : false;
  const monthsLeft = targetDate ? monthsUntil(targetDate, today) : null;

  if (remaining === 0) {
    const achievedDate = targetAmount > 0 && currentAmount >= targetAmount ? targetDate ?? today : today;
    return {
      ...goal,
      targetAmount,
      currentAmount,
      monthlyContribution,
      remaining: 0,
      progressPct: 100,
      monthsLeft,
      requiredMonthly: 0,
      contributionGap: 0,
      onTrack: true,
      status: "achieved",
      statusLabel: "Goal reached",
      projectedDate: toDateKey(achievedDate),
      monthsToFinish: 0,
      deadlinePassed: false,
      note: `${goal.name} is fully funded.`,
    };
  }

  let requiredMonthly: number | null;
  let onTrack: boolean;
  let status: GoalStatus;
  let statusLabel: string;
  let monthsToFinish: number | null = null;
  let projectedDate: string | null = null;

  if (monthlyContribution > 0) {
    monthsToFinish = Math.max(1, Math.ceil(remaining / monthlyContribution));
    projectedDate = toDateKey(addMonths(today, monthsToFinish));
  }

  if (targetDate) {
    if (deadlinePassed) {
      requiredMonthly = remaining;
      onTrack = false;
      status = "behind";
      statusLabel = "Deadline passed";
    } else if ((monthsLeft ?? 0) === 0) {
      requiredMonthly = remaining;
      onTrack = monthlyContribution >= remaining;
      status = onTrack ? "on_track" : "behind";
      statusLabel = onTrack ? "On track" : "Behind schedule";
    } else {
      requiredMonthly = Math.ceil(remaining / Math.max(1, monthsLeft ?? 0));
      onTrack = monthlyContribution + 0.5 >= requiredMonthly;
      status = onTrack ? "on_track" : "behind";
      statusLabel = onTrack ? "On track" : "Behind schedule";
    }
  } else if (monthlyContribution > 0) {
    requiredMonthly = monthlyContribution;
    onTrack = true;
    status = "on_track";
    statusLabel = "On track";
  } else {
    requiredMonthly = null;
    onTrack = false;
    status = "needs_plan";
    statusLabel = "Needs a monthly plan";
  }

  const contributionGap = requiredMonthly === null ? 0 : Math.max(0, requiredMonthly - monthlyContribution);

  let note: string;
  if (remaining === 0) {
    note = `${goal.name} is fully funded.`;
  } else if (deadlinePassed) {
    note = `The target date has passed with ${formatPlain(remaining)} still to save. A new date or a fresh monthly plan will get this moving again.`;
  } else if (targetDate && requiredMonthly !== null && contributionGap > 0) {
    note = `Save ${formatPlain(requiredMonthly)} a month to reach this by ${toDateKey(targetDate)}. You are currently ${formatPlain(contributionGap)} short each month.`;
  } else if (targetDate && projectedDate) {
    note = `At ${formatPlain(monthlyContribution)} a month you are on track, with a projected finish around ${projectedDate}.`;
  } else if (projectedDate) {
    note = `At ${formatPlain(monthlyContribution)} a month, the remaining ${formatPlain(remaining)} takes about ${monthsToFinish} month${monthsToFinish === 1 ? "" : "s"}. Add a target date for a deadline-based plan.`;
  } else {
    note = `Add a target date or a monthly contribution to turn this goal into a monthly plan.`;
  }

  return {
    ...goal,
    targetAmount,
    currentAmount,
    monthlyContribution,
    remaining,
    progressPct,
    monthsLeft,
    requiredMonthly,
    contributionGap,
    onTrack,
    status,
    statusLabel,
    projectedDate,
    monthsToFinish,
    deadlinePassed,
    note,
  };
}

function formatPlain(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export interface EmergencyFundPlan {
  current: number;
  essentialMonthly: number;
  targetMonths: number;
  target: number;
  gap: number;
  progressPct: number;
  monthlyContribution: number;
  monthsToTarget: number | null;
  completionDate: string | null;
  isProtected: true;
}

/**
 * Emergency fund target = essential monthly expenses × selected months.
 * The emergency fund is never treated as spendable money.
 */
export function calculateEmergencyFund(params: {
  current: number;
  essentialMonthly: number;
  targetMonths: number;
  monthlyContribution: number;
  now?: Date;
}): EmergencyFundPlan {
  const now = params.now ?? new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const current = Math.max(0, Math.round(Number(params.current) || 0));
  const essentialMonthly = Math.max(0, Math.round(Number(params.essentialMonthly) || 0));
  const targetMonths = Math.max(1, Math.round(Number(params.targetMonths) || 6));
  const target = essentialMonthly * targetMonths;
  const gap = Math.max(0, target - current);
  const monthlyContribution = Math.max(0, Math.round(Number(params.monthlyContribution) || 0));
  const monthsToTarget = gap === 0 ? 0 : monthlyContribution > 0 ? Math.ceil(gap / monthlyContribution) : null;
  return {
    current,
    essentialMonthly,
    targetMonths,
    target,
    gap,
    progressPct: target > 0 ? clamp((current / target) * 100, 0, 100) : 100,
    monthlyContribution,
    monthsToTarget,
    completionDate: monthsToTarget === null ? null : toDateKey(addMonths(today, monthsToTarget)),
    isProtected: true,
  };
}

export interface SavePlan {
  cost: number;
  saved: number;
  remaining: number;
  progressPct: number;
  monthsLeft: number | null;
  monthlyNeeded: number | null;
  deadlinePassed: boolean;
  projectedDate: string | null;
}

/**
 * "Save for it" calculator: how much is still needed and what monthly amount
 * reaches the target by the desired date.
 */
export function computeSavePlan(params: {
  cost: number;
  saved: number;
  desiredDate?: string | null;
  now?: Date;
}): SavePlan {
  const now = params.now ?? new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cost = Math.max(0, Math.round(Number(params.cost) || 0));
  const saved = Math.max(0, Math.round(Number(params.saved) || 0));
  const remaining = Math.max(0, cost - saved);
  const progressPct = cost > 0 ? clamp((saved / cost) * 100, 0, 100) : 100;

  if (remaining === 0) {
    return { cost, saved, remaining: 0, progressPct: 100, monthsLeft: null, monthlyNeeded: 0, deadlinePassed: false, projectedDate: toDateKey(today) };
  }

  if (!params.desiredDate) {
    return { cost, saved, remaining, progressPct, monthsLeft: null, monthlyNeeded: null, deadlinePassed: false, projectedDate: null };
  }

  const target = parseDateKey(params.desiredDate);
  const deadlinePassed = target < today;
  const monthsLeft = monthsUntil(target, today);
  const months = Math.max(1, monthsLeft);
  const monthlyNeeded = Math.ceil(remaining / months);
  const monthsAtNeeded = Math.max(1, Math.ceil(remaining / monthlyNeeded));
  return {
    cost,
    saved,
    remaining,
    progressPct,
    monthsLeft,
    monthlyNeeded,
    deadlinePassed,
    projectedDate: toDateKey(addMonths(today, monthsAtNeeded)),
  };
}
