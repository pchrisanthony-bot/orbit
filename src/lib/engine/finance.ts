import { formatINR } from "@/lib/format";
import { estimateCommute } from "./commute";
import type {
  EssentialLine,
  FinancialProfile,
  FinancialSummary,
  Goal,
  SavingsMode,
  TransportMode,
} from "./types";
import { DEFAULT_COMMUTE } from "./commute";

function safe(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function round(value: number): number {
  return Math.round(value);
}

/** A blank, valid starting profile used by onboarding and new accounts. */
export function createEmptyProfile(): FinancialProfile {
  return {
    monthlyTakeHome: 0,
    annualCtc: 0,
    additionalIncome: 0,
    variableIncome: 0,
    incomeType: "fixed",
    salaryDate: 1,
    employmentType: "salaried",

    housingType: "rented",
    rent: 0,
    maintenance: 0,
    electricity: 0,
    water: 0,
    internet: 0,
    householdContribution: 0,
    propertyCommitments: 0,

    groceries: 0,
    officeMeals: 0,
    otherFood: 0,
    eatingOut: 0,
    foodDelivery: 0,

    transportMode: "metro",
    commute: { ...DEFAULT_COMMUTE },
    commuteMonthlyOverride: null,

    homeLoanEmi: 0,
    personalLoanEmi: 0,
    vehicleLoanEmi: 0,
    educationLoanEmi: 0,
    creditCardPayment: 0,
    otherDebtEmi: 0,
    insurance: 0,
    otherEssential: 0,

    clothing: 0,
    shopping: 0,
    grooming: 0,
    entertainment: 0,
    subscriptions: 0,
    fitness: 0,
    hobbies: 0,
    travel: 0,
    otherLifestyle: 0,

    savingsAccount: 0,
    emergencyFund: 0,
    fixedDeposits: 0,
    investments: 0,
    monthlyEmergencyContribution: 0,

    preference: "balanced",
    savingsMode: "percent",
    savingsValue: 15,
    emergencyTargetMonths: 6,
    safetyBuffer: 0,
    travelImportance: 3,
    bigPurchasePlanned: false,
    riskComfort: "unsure",
  };
}

export function savingsTargetFromInput(
  income: number,
  mode: SavingsMode,
  value: number,
): number {
  const safeIncome = safe(income);
  const safeValue = safe(value);
  if (mode === "percent") {
    return Math.max(0, round((safeIncome * Math.min(safeValue, 100)) / 100));
  }
  return Math.max(0, round(safeValue));
}

/**
 * The financial calculation engine. Every number on the dashboard, shopping
 * engine and assistant is derived from this function — UI components never
 * calculate balances themselves.
 *
 * Safe-to-spend = reliable income − essential expenses − minimum debt
 * commitments − planned savings − safety buffer.
 */
export function calculateFinancials(profile: FinancialProfile, goals: Goal[] = []): FinancialSummary {
  const takeHome = safe(profile.monthlyTakeHome);
  const additionalIncome = safe(profile.additionalIncome);
  const variable = safe(profile.variableIncome);
  const reliable = round(takeHome + additionalIncome);

  const lines: EssentialLine[] = [];
  const push = (key: string, label: string, amount: number, group: EssentialLine["group"]) => {
    const rounded = round(safe(amount));
    if (rounded > 0) lines.push({ key, label, amount: rounded, group });
  };

  // Housing and utilities
  push("rent", "Rent", profile.rent, "housing");
  push("maintenance", "Home maintenance", profile.maintenance, "housing");
  push("electricity", "Electricity", profile.electricity, "housing");
  push("water", "Water", profile.water, "housing");
  push("internet", "Internet & broadband", profile.internet, "housing");
  push("household_contribution", "Household contribution", profile.householdContribution, "housing");
  push("property_commitments", "Property commitments", profile.propertyCommitments, "housing");

  // Essential food
  push("groceries", "Groceries & kitchen", profile.groceries, "food");
  push("office_meals", "Office meals", profile.officeMeals, "food");
  push("other_food", "Other essential food", profile.otherFood, "food");

  // Commute — never double counted: the override replaces the estimate
  const commute = estimateCommute({
    transportMode: profile.transportMode as TransportMode,
    commute: profile.commute,
    commuteMonthlyOverride: profile.commuteMonthlyOverride,
  });
  push("commute", "Commute", commute.amount, "commute");

  // Protection & other essentials
  push("insurance", "Insurance premiums", profile.insurance, "protection");
  push("other_essential", "Other essential costs", profile.otherEssential, "other");

  const sumGroup = (group: EssentialLine["group"]) =>
    lines.filter((line) => line.group === group).reduce((total, line) => total + line.amount, 0);

  const housing = sumGroup("housing");
  const food = sumGroup("food");
  const commuteTotal = sumGroup("commute");
  const protection = sumGroup("protection");
  const other = sumGroup("other");
  const essentialsTotal = housing + food + commuteTotal + protection + other;

  const debtLines = [
    { key: "home_loan", label: "Home loan EMI", amount: round(safe(profile.homeLoanEmi)) },
    { key: "personal_loan", label: "Personal loan EMI", amount: round(safe(profile.personalLoanEmi)) },
    { key: "vehicle_loan", label: "Vehicle loan EMI", amount: round(safe(profile.vehicleLoanEmi)) },
    { key: "education_loan", label: "Education loan EMI", amount: round(safe(profile.educationLoanEmi)) },
    { key: "credit_card", label: "Credit card payment", amount: round(safe(profile.creditCardPayment)) },
    { key: "other_debt", label: "Other debt obligations", amount: round(safe(profile.otherDebtEmi)) },
  ].filter((line) => line.amount > 0);
  const debtTotal = debtLines.reduce((total, line) => total + line.amount, 0);

  const targetFromInput = savingsTargetFromInput(reliable, profile.savingsMode, profile.savingsValue);
  const emergencyCommitment = round(safe(profile.monthlyEmergencyContribution));
  const goalCommitments = goals.reduce((total, goal) => total + round(safe(goal.monthlyContribution)), 0);
  const commitmentsTotal = emergencyCommitment + goalCommitments;
  const plannedSavings = Math.max(targetFromInput, commitmentsTotal);
  const drivenByCommitments = commitmentsTotal > targetFromInput + 0.5;

  const safetyBuffer = round(safe(profile.safetyBuffer));
  const disposableIncome = reliable - essentialsTotal - debtTotal;
  const rawSafeToSpend = reliable - essentialsTotal - debtTotal - plannedSavings - safetyBuffer;

  const availableToSpend = Math.max(0, rawSafeToSpend);
  const shortfall = Math.max(0, -rawSafeToSpend);
  const discretionaryTypicalTotal = [
    profile.eatingOut,
    profile.foodDelivery,
    profile.clothing,
    profile.shopping,
    profile.grooming,
    profile.entertainment,
    profile.subscriptions,
    profile.fitness,
    profile.hobbies,
    profile.travel,
    profile.otherLifestyle,
  ].reduce((total, amount) => total + round(safe(amount)), 0);

  return {
    income: {
      takeHome,
      additionalIncome,
      reliable,
      variable,
      variableExcluded: true,
      annualCtc: safe(profile.annualCtc),
      note:
        variable > 0
          ? "Variable or one-off income is treated as upside and excluded from this plan."
          : "Only take-home pay and reliable additional income are counted. Gross CTC is never spendable income.",
    },
    essentials: {
      housing,
      food,
      commute: commuteTotal,
      protection,
      other,
      total: essentialsTotal,
      lines,
      commuteSource: commute.source,
    },
    debt: { total: debtTotal, lines: debtLines },
    disposableIncome,
    savings: {
      targetFromInput,
      emergencyCommitment,
      goalCommitments,
      commitmentsTotal,
      plannedSavings,
      drivenByCommitments,
      savingsRatePct: reliable > 0 ? (plannedSavings / reliable) * 100 : 0,
    },
    safetyBuffer,
    rawSafeToSpend,
    availableToSpend,
    shortfall,
    isOvercommitted: rawSafeToSpend < 0,
    hasZeroIncome: reliable <= 0,
    committedOutflows: essentialsTotal + debtTotal + plannedSavings + safetyBuffer,
    totalEssentialsAndDebt: essentialsTotal + debtTotal,
    discretionaryTypicalTotal,
  };
}

export interface IncomeWhatIf {
  summary: FinancialSummary;
  baseline: FinancialSummary;
  deltaSafeToSpend: number;
  deltaSavingsTarget: number;
  message: string;
}

/** Re-runs the engine with a raise or side-income change — used by the assistant. */
export function simulateIncomeChange(
  profile: FinancialProfile,
  goals: Goal[],
  change: { takeHomeDelta?: number; additionalIncomeDelta?: number },
): IncomeWhatIf {
  const baseline = calculateFinancials(profile, goals);
  const next: FinancialProfile = {
    ...profile,
    monthlyTakeHome: Math.max(0, profile.monthlyTakeHome + (change.takeHomeDelta ?? 0)),
    additionalIncome: Math.max(0, profile.additionalIncome + (change.additionalIncomeDelta ?? 0)),
  };
  const summary = calculateFinancials(next, goals);
  const deltaSafeToSpend = summary.availableToSpend - baseline.availableToSpend;
  const deltaSavingsTarget = summary.savings.plannedSavings - baseline.savings.plannedSavings;
  const parts: string[] = [];
  parts.push(
    `Monthly reliable income rises from ${formatINR(baseline.income.reliable)} to ${formatINR(summary.income.reliable)}.`,
  );
  if (deltaSavingsTarget > 0) {
    parts.push(
      `Because your savings target is a percentage of income, planned savings rise by ${formatINR(deltaSavingsTarget)}.`,
    );
  }
  parts.push(
    deltaSafeToSpend > 0
      ? `Your safe-to-spend would increase by ${formatINR(deltaSafeToSpend)} to ${formatINR(summary.availableToSpend)}.`
      : `Your safe-to-spend would not increase${deltaSafeToSpend < 0 ? ` (it falls by ${formatINR(Math.abs(deltaSafeToSpend))})` : ""}.`,
  );
  if (summary.savings.drivenByCommitments) {
    parts.push("Your goal commitments are currently higher than your income-based savings target, so they set the savings reserve.");
  }
  return { summary, baseline, deltaSafeToSpend, deltaSavingsTarget, message: parts.join(" ") };
}
