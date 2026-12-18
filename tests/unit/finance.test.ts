import { describe, expect, it } from "vitest";
import { calculateFinancials, createEmptyProfile, savingsTargetFromInput, simulateIncomeChange } from "@/lib/engine/finance";
import type { FinancialProfile, Goal } from "@/lib/engine/types";

/**
 * Builds a deterministic profile whose essentials total exactly ₹36,140 and
 * whose safe-to-spend works out to the documented demo figure of ₹12,110.
 */
function testProfile(overrides: Partial<FinancialProfile> = {}): FinancialProfile {
  return {
    ...createEmptyProfile(),
    monthlyTakeHome: 65_000,
    variableIncome: 12_000,
    rent: 20_000,
    maintenance: 1_500,
    electricity: 1_400,
    water: 300,
    internet: 999,
    groceries: 5_200,
    officeMeals: 1_200,
    otherFood: 600,
    transportMode: "metro",
    commuteMonthlyOverride: 1_800,
    insurance: 2_400,
    otherEssential: 741,
    personalLoanEmi: 3_000,
    educationLoanEmi: 2_000,
    monthlyEmergencyContribution: 1_500,
    savingsMode: "percent",
    savingsValue: 15,
    safetyBuffer: 2_000,
    ...overrides,
  };
}

function goal(monthlyContribution: number): Goal {
  return {
    id: "goal_test",
    name: "Test goal",
    targetAmount: 100_000,
    currentAmount: 10_000,
    targetDate: null,
    monthlyContribution,
    priority: "medium",
    category: "other",
  };
}

describe("calculateFinancials", () => {
  it("derives reliable income, essential totals, planned savings and safe-to-spend", () => {
    const summary = calculateFinancials(testProfile());

    expect(summary.income.takeHome).toBe(65_000);
    expect(summary.income.reliable).toBe(65_000);
    expect(summary.essentials.housing).toBe(24_199);
    expect(summary.essentials.food).toBe(7_000);
    expect(summary.essentials.commute).toBe(1_800);
    expect(summary.essentials.protection).toBe(2_400);
    expect(summary.essentials.other).toBe(741);
    expect(summary.essentials.total).toBe(36_140);
    expect(summary.debt.total).toBe(5_000);
    expect(summary.savings.targetFromInput).toBe(9_750);
    expect(summary.savings.plannedSavings).toBe(9_750);
    expect(summary.safetyBuffer).toBe(2_000);
    expect(summary.availableToSpend).toBe(12_110);
    expect(summary.rawSafeToSpend).toBe(12_110);
    expect(summary.shortfall).toBe(0);
    expect(summary.isOvercommitted).toBe(false);
    expect(summary.hasZeroIncome).toBe(false);
  });

  it("excludes variable income from reliable income and safe-to-spend", () => {
    const summary = calculateFinancials(testProfile({ variableIncome: 500_000 }));

    expect(summary.income.variable).toBe(500_000);
    expect(summary.income.variableExcluded).toBe(true);
    expect(summary.income.reliable).toBe(65_000);
    expect(summary.availableToSpend).toBe(12_110);
    expect(summary.income.note).toMatch(/excluded/i);
  });

  it("counts reliable additional income toward the plan", () => {
    const summary = calculateFinancials(testProfile({ additionalIncome: 5_000 }));

    expect(summary.income.reliable).toBe(70_000);
    // Savings target is 15% of reliable income: 10,500.
    expect(summary.savings.targetFromInput).toBe(10_500);
    expect(summary.availableToSpend).toBe(70_000 - 36_140 - 5_000 - 10_500 - 2_000);
  });

  it("never reports negative safe-to-spend when commitments exceed income", () => {
    const summary = calculateFinancials(testProfile({ rent: 60_000 }));

    expect(summary.availableToSpend).toBe(0);
    expect(summary.rawSafeToSpend).toBeLessThan(0);
    expect(summary.shortfall).toBeGreaterThan(0);
    expect(summary.isOvercommitted).toBe(true);
  });

  it("uses the larger of the savings target and total goal commitments", () => {
    const below = calculateFinancials(testProfile(), [goal(6_000)]);
    // 1,500 emergency + 6,000 goal = 7,500 < 9,750 income-based target.
    expect(below.savings.goalCommitments).toBe(6_000);
    expect(below.savings.commitmentsTotal).toBe(7_500);
    expect(below.savings.plannedSavings).toBe(9_750);
    expect(below.savings.drivenByCommitments).toBe(false);

    const above = calculateFinancials(testProfile(), [goal(9_000)]);
    // 1,500 + 9,000 = 10,500 > 9,750 target.
    expect(above.savings.plannedSavings).toBe(10_500);
    expect(above.savings.drivenByCommitments).toBe(true);
    expect(above.availableToSpend).toBe(65_000 - 36_140 - 5_000 - 10_500 - 2_000);
  });

  it("supports a fixed-amount savings target", () => {
    const summary = calculateFinancials(testProfile({ savingsMode: "amount", savingsValue: 12_000 }));
    expect(summary.savings.targetFromInput).toBe(12_000);
    expect(summary.availableToSpend).toBe(65_000 - 36_140 - 5_000 - 12_000 - 2_000);
  });

  it("handles zero income without inventing money", () => {
    const summary = calculateFinancials(createEmptyProfile());
    expect(summary.income.reliable).toBe(0);
    expect(summary.hasZeroIncome).toBe(true);
    expect(summary.availableToSpend).toBe(0);
    expect(summary.essentials.total).toBe(0);
  });

  it("treats negative or non-finite inputs as zero", () => {
    const summary = calculateFinancials(
      testProfile({ rent: -500, groceries: Number.NaN, insurance: Number.POSITIVE_INFINITY }),
    );
    expect(summary.essentials.housing).toBe(4_199);
    expect(summary.essentials.food).toBe(1_800);
    expect(summary.essentials.protection).toBe(0);
  });

  it("does not double count a manual commute override with the calculated estimate", () => {
    const summary = calculateFinancials(
      testProfile({
        transportMode: "car",
        commute: {
          mode: "car",
          officeDays: 22,
          dailyCost: 0,
          monthlyPass: 0,
          dailyDistance: 30,
          mileage: 15,
          fuelPrice: 100,
          parking: 500,
          tolls: 300,
          maintenance: 400,
          averageDailyFare: 0,
          otherMonthly: 0,
        },
        commuteMonthlyOverride: 2_500,
      }),
    );
    expect(summary.essentials.commute).toBe(2_500);
    expect(summary.essentials.commuteSource).toBe("manual");
    // The ₹1,800 base override is replaced (not added to) by the ₹2,500 manual figure.
    expect(summary.essentials.total).toBe(36_840);
    expect(summary.availableToSpend).toBe(65_000 - 36_840 - 5_000 - 9_750 - 2_000);
  });
});

describe("savingsTargetFromInput", () => {
  it("computes a percentage of income", () => {
    expect(savingsTargetFromInput(65_000, "percent", 15)).toBe(9_750);
    expect(savingsTargetFromInput(65_000, "percent", 0)).toBe(0);
    expect(savingsTargetFromInput(65_000, "percent", 150)).toBe(65_000);
  });

  it("uses a fixed rupee amount", () => {
    expect(savingsTargetFromInput(65_000, "amount", 12_500)).toBe(12_500);
    expect(savingsTargetFromInput(0, "amount", 5_000)).toBe(5_000);
    expect(savingsTargetFromInput(65_000, "amount", -300)).toBe(0);
  });
});

describe("simulateIncomeChange", () => {
  it("shows how a raise flows through the savings target into safe-to-spend", () => {
    const result = simulateIncomeChange(testProfile(), [], { takeHomeDelta: 10_000 });

    expect(result.baseline.availableToSpend).toBe(12_110);
    expect(result.summary.income.reliable).toBe(75_000);
    expect(result.summary.savings.plannedSavings).toBe(11_250);
    expect(result.deltaSavingsTarget).toBe(1_500);
    expect(result.deltaSafeToSpend).toBe(8_500);
    expect(result.summary.availableToSpend).toBe(20_610);
    expect(result.message).toContain("₹8,500");
  });

  it("supports an additional-income change and never drops income below zero", () => {
    const cut = simulateIncomeChange(testProfile(), [], { takeHomeDelta: -100_000 });
    expect(cut.summary.income.reliable).toBe(0);
    expect(cut.summary.availableToSpend).toBe(0);
    expect(cut.deltaSafeToSpend).toBeLessThan(0);
  });
});
