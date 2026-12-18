import { describe, expect, it } from "vitest";
import { analyzeGoal, calculateEmergencyFund, computeSavePlan } from "@/lib/engine/goals";
import type { Goal } from "@/lib/engine/types";

// Local-time date so month/day arithmetic matches the user's calendar.
const NOW = new Date(2026, 0, 15, 12, 0, 0);

function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: "goal_test",
    name: "Japan trip",
    targetAmount: 100_000,
    currentAmount: 52_000,
    targetDate: "2026-12-01",
    monthlyContribution: 5_000,
    priority: "medium",
    category: "travel",
    ...overrides,
  };
}

describe("analyzeGoal", () => {
  it("marks a fully funded goal as achieved", () => {
    const plan = analyzeGoal(makeGoal({ targetAmount: 50_000, currentAmount: 50_000, monthlyContribution: 0 }), NOW);
    expect(plan.status).toBe("achieved");
    expect(plan.statusLabel).toBe("Goal reached");
    expect(plan.remaining).toBe(0);
    expect(plan.progressPct).toBe(100);
    expect(plan.requiredMonthly).toBe(0);
    expect(plan.contributionGap).toBe(0);
    expect(plan.monthsToFinish).toBe(0);
    expect(plan.deadlinePassed).toBe(false);
    expect(plan.note).toContain("fully funded");
  });

  it("clamps progress at 100% when savings exceed the target", () => {
    const plan = analyzeGoal(makeGoal({ targetAmount: 50_000, currentAmount: 75_000 }), NOW);
    expect(plan.status).toBe("achieved");
    expect(plan.progressPct).toBe(100);
    expect(plan.remaining).toBe(0);
  });

  it("shows an on-track goal when the monthly contribution covers the required amount", () => {
    // 10 calendar months until 1 Dec 2026 from 15 Jan 2026; 48,000 remaining → 4,800/month.
    const plan = analyzeGoal(makeGoal(), NOW);
    expect(plan.remaining).toBe(48_000);
    expect(plan.monthsLeft).toBe(10);
    expect(plan.requiredMonthly).toBe(4_800);
    expect(plan.contributionGap).toBe(0);
    expect(plan.onTrack).toBe(true);
    expect(plan.status).toBe("on_track");
    expect(plan.statusLabel).toBe("On track");
    expect(plan.monthsToFinish).toBe(10); // ceil(48,000 / 5,000)
    expect(plan.projectedDate).toBe("2026-11-15");
    expect(plan.progressPct).toBe(52);
  });

  it("flags a behind-schedule goal with the monthly gap", () => {
    const plan = analyzeGoal(makeGoal({ monthlyContribution: 3_000 }), NOW);
    expect(plan.status).toBe("behind");
    expect(plan.statusLabel).toBe("Behind schedule");
    expect(plan.requiredMonthly).toBe(4_800);
    expect(plan.contributionGap).toBe(1_800);
    expect(plan.onTrack).toBe(false);
    expect(plan.monthsToFinish).toBe(16);
    expect(plan.projectedDate).toBe("2027-05-15");
    expect(plan.note).toContain("₹4,800");
    expect(plan.note).toContain("₹1,800");
  });

  it("asks for a plan when there is neither a deadline nor a monthly contribution", () => {
    const plan = analyzeGoal(makeGoal({ targetDate: null, monthlyContribution: 0 }), NOW);
    expect(plan.status).toBe("needs_plan");
    expect(plan.statusLabel).toBe("Needs a monthly plan");
    expect(plan.requiredMonthly).toBeNull();
    expect(plan.contributionGap).toBe(0);
    expect(plan.projectedDate).toBeNull();
    expect(plan.monthsToFinish).toBeNull();
    expect(plan.monthsLeft).toBeNull();
    expect(plan.note).toMatch(/Add a target date or a monthly contribution/);
  });

  it("projects a finish date from the monthly contribution when no deadline is set", () => {
    const plan = analyzeGoal(makeGoal({ targetDate: null, targetAmount: 30_000, currentAmount: 6_000, monthlyContribution: 2_000 }), NOW);
    expect(plan.status).toBe("on_track");
    expect(plan.requiredMonthly).toBe(2_000);
    expect(plan.monthsToFinish).toBe(12);
    expect(plan.projectedDate).toBe("2027-01-15");
    expect(plan.monthsLeft).toBeNull();
    expect(plan.note).toContain("12 months");
  });

  it("marks a passed deadline as behind without projecting a stale date", () => {
    const plan = analyzeGoal(makeGoal({ targetDate: "2025-12-01" }), NOW);
    expect(plan.status).toBe("behind");
    expect(plan.statusLabel).toBe("Deadline passed");
    expect(plan.deadlinePassed).toBe(true);
    expect(plan.monthsLeft).toBe(0);
    expect(plan.requiredMonthly).toBe(48_000);
    expect(plan.note).toMatch(/target date has passed/i);
  });

  it("handles a deadline inside the current month", () => {
    const goal = makeGoal({ targetDate: "2026-01-20", targetAmount: 50_000, currentAmount: 30_000, monthlyContribution: 5_000 });
    const behind = analyzeGoal(goal, NOW);
    expect(behind.monthsLeft).toBe(0);
    expect(behind.requiredMonthly).toBe(20_000);
    expect(behind.status).toBe("behind");
    expect(behind.statusLabel).toBe("Behind schedule");

    const covered = analyzeGoal({ ...goal, monthlyContribution: 25_000 }, NOW);
    expect(covered.onTrack).toBe(true);
    expect(covered.status).toBe("on_track");
  });

  it("does not mutate the input goal", () => {
    const goal = makeGoal();
    const snapshot = JSON.stringify(goal);
    analyzeGoal(goal, NOW);
    expect(JSON.stringify(goal)).toBe(snapshot);
  });
});

describe("calculateEmergencyFund", () => {
  it("targets essential months and projects the completion date", () => {
    const plan = calculateEmergencyFund({
      current: 80_000,
      essentialMonthly: 36_140,
      targetMonths: 6,
      monthlyContribution: 5_000,
      now: NOW,
    });
    expect(plan.target).toBe(216_840);
    expect(plan.gap).toBe(136_840);
    expect(plan.monthsToTarget).toBe(28);
    // 15 Jan 2026 + 28 months = 15 May 2028.
    expect(plan.completionDate).toBe("2028-05-15");
    expect(plan.progressPct).toBeCloseTo((80_000 / 216_840) * 100, 5);
    expect(plan.isProtected).toBe(true);
  });

  it("reports a fully funded cushion", () => {
    const plan = calculateEmergencyFund({
      current: 250_000,
      essentialMonthly: 36_140,
      targetMonths: 6,
      monthlyContribution: 5_000,
      now: NOW,
    });
    expect(plan.gap).toBe(0);
    expect(plan.monthsToTarget).toBe(0);
    expect(plan.completionDate).toBe("2026-01-15");
    expect(plan.progressPct).toBe(100);
  });

  it("returns no projection when nothing is contributed", () => {
    const plan = calculateEmergencyFund({
      current: 80_000,
      essentialMonthly: 36_140,
      targetMonths: 6,
      monthlyContribution: 0,
      now: NOW,
    });
    expect(plan.gap).toBe(136_840);
    expect(plan.monthsToTarget).toBeNull();
    expect(plan.completionDate).toBeNull();
  });

  it("supports 3 and 12 month targets", () => {
    const base = { current: 0, essentialMonthly: 10_000, monthlyContribution: 10_000, now: NOW };
    expect(calculateEmergencyFund({ ...base, targetMonths: 3 }).target).toBe(30_000);
    expect(calculateEmergencyFund({ ...base, targetMonths: 12 }).target).toBe(120_000);
    expect(calculateEmergencyFund({ ...base, targetMonths: 12 }).monthsToTarget).toBe(12);
  });
});

describe("computeSavePlan", () => {
  it("computes remaining money and progress without a date", () => {
    const plan = computeSavePlan({ cost: 10_000, saved: 2_000, now: NOW });
    expect(plan.remaining).toBe(8_000);
    expect(plan.progressPct).toBe(20);
    expect(plan.monthsLeft).toBeNull();
    expect(plan.monthlyNeeded).toBeNull();
    expect(plan.projectedDate).toBeNull();
    expect(plan.deadlinePassed).toBe(false);
  });

  it("calculates the monthly amount needed for a desired date", () => {
    const plan = computeSavePlan({ cost: 10_000, saved: 2_000, desiredDate: "2026-04-15", now: NOW });
    expect(plan.monthsLeft).toBe(3);
    expect(plan.remaining).toBe(8_000);
    expect(plan.monthlyNeeded).toBe(2_667);
    expect(plan.projectedDate).toBe("2026-04-15");
    expect(plan.deadlinePassed).toBe(false);
  });

  it("rounds monthly savings up so the goal is actually reached", () => {
    const plan = computeSavePlan({ cost: 10_000, saved: 0, desiredDate: "2026-04-15", now: NOW });
    expect(plan.monthlyNeeded).toBe(3_334);
    expect(plan.monthlyNeeded! * 3).toBeGreaterThanOrEqual(10_000);
  });

  it("flags a desired date that has already passed", () => {
    const plan = computeSavePlan({ cost: 10_000, saved: 2_000, desiredDate: "2025-12-01", now: NOW });
    expect(plan.deadlinePassed).toBe(true);
    expect(plan.monthlyNeeded).toBe(8_000);
    expect(plan.projectedDate).toBe("2026-02-15");
  });

  it("handles a desired date that is today as a one-month plan", () => {
    const plan = computeSavePlan({ cost: 4_500, saved: 500, desiredDate: "2026-01-15", now: NOW });
    expect(plan.deadlinePassed).toBe(false);
    expect(plan.monthlyNeeded).toBe(4_000);
    expect(plan.projectedDate).toBe("2026-02-15");
  });

  it("reports a fully saved item", () => {
    const plan = computeSavePlan({ cost: 10_000, saved: 12_000, desiredDate: "2026-04-15", now: NOW });
    expect(plan.remaining).toBe(0);
    expect(plan.progressPct).toBe(100);
    expect(plan.monthlyNeeded).toBe(0);
    expect(plan.projectedDate).toBe("2026-01-15");
    expect(plan.deadlinePassed).toBe(false);
  });
});
