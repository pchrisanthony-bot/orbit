import { getDb } from "@/lib/db/client";
import {
  BUDGET_CATEGORY_KEYS,
  isBudgetCategory,
  type BudgetCategoryKey,
} from "@/lib/constants";
import { normalizeCommute } from "@/lib/engine/commute";
import { calculateFinancials, createEmptyProfile } from "@/lib/engine/finance";
import { getAllocationForUser } from "@/lib/engine/budgets";
import { analyzeGoal, calculateEmergencyFund, type EmergencyFundPlan, type GoalPlan } from "@/lib/engine/goals";
import type {
  BudgetAllocationView,
  CommuteDetails,
  EmergencyTargetMonths,
  FinancialPreference,
  FinancialProfile,
  FinancialSummary,
  Goal,
  HousingType,
  IncomeType,
  SavingsMode,
  TransportMode,
  WeightMap,
} from "@/lib/engine/types";

export interface ProfileRow {
  user_id: string;
  monthly_take_home: number;
  annual_ctc: number;
  additional_income: number;
  variable_income: number;
  income_type: string;
  salary_date: number | null;
  employment_type: string;
  housing_type: string;
  rent: number;
  maintenance: number;
  electricity: number;
  water: number;
  internet: number;
  household_contribution: number;
  property_commitments: number;
  groceries: number;
  office_meals: number;
  other_food: number;
  eating_out: number;
  food_delivery: number;
  transport_mode: string;
  commute_json: string;
  commute_monthly_override: number | null;
  home_loan_emi: number;
  personal_loan_emi: number;
  vehicle_loan_emi: number;
  education_loan_emi: number;
  credit_card_payment: number;
  other_debt_emi: number;
  insurance: number;
  other_essential: number;
  clothing: number;
  shopping: number;
  grooming: number;
  entertainment: number;
  subscriptions: number;
  fitness: number;
  hobbies: number;
  travel: number;
  other_lifestyle: number;
  savings_account: number;
  emergency_fund: number;
  fixed_deposits: number;
  investments: number;
  monthly_emergency_contribution: number;
  preference: string;
  savings_mode: string;
  savings_value: number;
  emergency_target_months: number;
  safety_buffer: number;
  travel_importance: number;
  big_purchase_planned: number;
  risk_comfort: string;
  onboarding_complete: number;
  created_at: string;
  updated_at: string;
}

export interface GoalRow {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  monthly_contribution: number;
  priority: string;
  category: string;
  created_at: string;
  updated_at: string;
}

export type TransactionBucket = "essential" | "lifestyle" | "savings" | "income";

export interface TransactionRecord {
  id: string;
  userId: string;
  category: string;
  description: string;
  amount: number;
  bucket: TransactionBucket;
  isEssential: boolean;
  occurredOn: string;
  goalId: string | null;
  source: string;
  createdAt: string;
}

export function mapProfileRow(row: ProfileRow): FinancialProfile {
  const empty = createEmptyProfile();
  let commute: CommuteDetails = empty.commute;
  try {
    commute = normalizeCommute(JSON.parse(row.commute_json || "{}"));
  } catch {
    commute = empty.commute;
  }
  const preferences: FinancialPreference[] = ["saver", "balanced", "lifestyle"];
  const housing: HousingType[] = ["with_family", "rented", "owned"];
  const incomeTypes: IncomeType[] = ["fixed", "variable", "mixed"];
  const transportModes: TransportMode[] = [
    "metro",
    "public_transport",
    "bus",
    "bike",
    "car",
    "cab",
    "walk",
    "wfh",
    "mixed",
  ];
  const savingsModes: SavingsMode[] = ["percent", "amount"];
  const emergencyMonths: EmergencyTargetMonths[] = [3, 6, 12];
  const riskOptions = ["low", "medium", "high", "unsure"] as const;

  return {
    monthlyTakeHome: Number(row.monthly_take_home ?? 0),
    annualCtc: Number(row.annual_ctc ?? 0),
    additionalIncome: Number(row.additional_income ?? 0),
    variableIncome: Number(row.variable_income ?? 0),
    incomeType: incomeTypes.includes(row.income_type as IncomeType) ? (row.income_type as IncomeType) : "fixed",
    salaryDate: row.salary_date === null || row.salary_date === undefined ? null : Number(row.salary_date),
    employmentType: row.employment_type || "salaried",
    housingType: housing.includes(row.housing_type as HousingType) ? (row.housing_type as HousingType) : "rented",
    rent: Number(row.rent ?? 0),
    maintenance: Number(row.maintenance ?? 0),
    electricity: Number(row.electricity ?? 0),
    water: Number(row.water ?? 0),
    internet: Number(row.internet ?? 0),
    householdContribution: Number(row.household_contribution ?? 0),
    propertyCommitments: Number(row.property_commitments ?? 0),
    groceries: Number(row.groceries ?? 0),
    officeMeals: Number(row.office_meals ?? 0),
    otherFood: Number(row.other_food ?? 0),
    eatingOut: Number(row.eating_out ?? 0),
    foodDelivery: Number(row.food_delivery ?? 0),
    transportMode: transportModes.includes(row.transport_mode as TransportMode)
      ? (row.transport_mode as TransportMode)
      : commute.mode,
    commute: { ...commute, mode: transportModes.includes(row.transport_mode as TransportMode) ? (row.transport_mode as TransportMode) : commute.mode },
    commuteMonthlyOverride:
      row.commute_monthly_override === null || row.commute_monthly_override === undefined
        ? null
        : Number(row.commute_monthly_override),
    homeLoanEmi: Number(row.home_loan_emi ?? 0),
    personalLoanEmi: Number(row.personal_loan_emi ?? 0),
    vehicleLoanEmi: Number(row.vehicle_loan_emi ?? 0),
    educationLoanEmi: Number(row.education_loan_emi ?? 0),
    creditCardPayment: Number(row.credit_card_payment ?? 0),
    otherDebtEmi: Number(row.other_debt_emi ?? 0),
    insurance: Number(row.insurance ?? 0),
    otherEssential: Number(row.other_essential ?? 0),
    clothing: Number(row.clothing ?? 0),
    shopping: Number(row.shopping ?? 0),
    grooming: Number(row.grooming ?? 0),
    entertainment: Number(row.entertainment ?? 0),
    subscriptions: Number(row.subscriptions ?? 0),
    fitness: Number(row.fitness ?? 0),
    hobbies: Number(row.hobbies ?? 0),
    travel: Number(row.travel ?? 0),
    otherLifestyle: Number(row.other_lifestyle ?? 0),
    savingsAccount: Number(row.savings_account ?? 0),
    emergencyFund: Number(row.emergency_fund ?? 0),
    fixedDeposits: Number(row.fixed_deposits ?? 0),
    investments: Number(row.investments ?? 0),
    monthlyEmergencyContribution: Number(row.monthly_emergency_contribution ?? 0),
    preference: preferences.includes(row.preference as FinancialPreference)
      ? (row.preference as FinancialPreference)
      : "balanced",
    savingsMode: savingsModes.includes(row.savings_mode as SavingsMode) ? (row.savings_mode as SavingsMode) : "percent",
    savingsValue: Number(row.savings_value ?? 0),
    emergencyTargetMonths: emergencyMonths.includes(row.emergency_target_months as EmergencyTargetMonths)
      ? (row.emergency_target_months as EmergencyTargetMonths)
      : 6,
    safetyBuffer: Number(row.safety_buffer ?? 0),
    travelImportance: Number(row.travel_importance ?? 3),
    bigPurchasePlanned: Boolean(row.big_purchase_planned),
    riskComfort: riskOptions.includes(row.risk_comfort as (typeof riskOptions)[number])
      ? (row.risk_comfort as (typeof riskOptions)[number])
      : "unsure",
  };
}

/** Converts a profile into flat DB column values (excluding user/timestamps). */
export function profileToDbValues(profile: FinancialProfile): Record<string, string | number | null> {
  const commute: CommuteDetails = { ...normalizeCommute(profile.commute), mode: profile.transportMode };
  return {
    monthly_take_home: profile.monthlyTakeHome,
    annual_ctc: profile.annualCtc,
    additional_income: profile.additionalIncome,
    variable_income: profile.variableIncome,
    income_type: profile.incomeType,
    salary_date: profile.salaryDate,
    employment_type: profile.employmentType,
    housing_type: profile.housingType,
    rent: profile.housingType === "with_family" ? 0 : profile.rent,
    maintenance: profile.housingType === "with_family" ? 0 : profile.maintenance,
    electricity: profile.electricity,
    water: profile.water,
    internet: profile.internet,
    household_contribution: profile.householdContribution,
    property_commitments: profile.propertyCommitments,
    groceries: profile.groceries,
    office_meals: profile.officeMeals,
    other_food: profile.otherFood,
    eating_out: profile.eatingOut,
    food_delivery: profile.foodDelivery,
    transport_mode: profile.transportMode,
    commute_json: JSON.stringify(commute),
    commute_monthly_override: profile.commuteMonthlyOverride,
    home_loan_emi: profile.homeLoanEmi,
    personal_loan_emi: profile.personalLoanEmi,
    vehicle_loan_emi: profile.vehicleLoanEmi,
    education_loan_emi: profile.educationLoanEmi,
    credit_card_payment: profile.creditCardPayment,
    other_debt_emi: profile.otherDebtEmi,
    insurance: profile.insurance,
    other_essential: profile.otherEssential,
    clothing: profile.clothing,
    shopping: profile.shopping,
    grooming: profile.grooming,
    entertainment: profile.entertainment,
    subscriptions: profile.subscriptions,
    fitness: profile.fitness,
    hobbies: profile.hobbies,
    travel: profile.travel,
    other_lifestyle: profile.otherLifestyle,
    savings_account: profile.savingsAccount,
    emergency_fund: profile.emergencyFund,
    fixed_deposits: profile.fixedDeposits,
    investments: profile.investments,
    monthly_emergency_contribution: profile.monthlyEmergencyContribution,
    preference: profile.preference,
    savings_mode: profile.savingsMode,
    savings_value: profile.savingsValue,
    emergency_target_months: profile.emergencyTargetMonths,
    safety_buffer: profile.safetyBuffer,
    travel_importance: profile.travelImportance,
    big_purchase_planned: profile.bigPurchasePlanned ? 1 : 0,
    risk_comfort: profile.riskComfort,
  };
}

export function getProfileRow(userId: string): ProfileRow | undefined {
  return getDb().prepare("SELECT * FROM profiles WHERE user_id = ?").get(userId) as ProfileRow | undefined;
}

export function getProfile(userId: string): { profile: FinancialProfile; complete: boolean; updatedAt: string } | null {
  const row = getProfileRow(userId);
  if (!row) return null;
  return { profile: mapProfileRow(row), complete: Boolean(row.onboarding_complete), updatedAt: row.updated_at };
}

/** Inserts or updates a profile for a user, always scoping by userId. */
export function saveProfile(
  userId: string,
  profile: FinancialProfile,
  options?: { complete?: boolean },
): void {
  const db = getDb();
  const values = profileToDbValues(profile);
  const existing = db.prepare("SELECT user_id, onboarding_complete FROM profiles WHERE user_id = ?").get(userId) as
    | { user_id: string; onboarding_complete: number }
    | undefined;
  const now = new Date().toISOString();
  if (!existing) {
    const row = {
      ...values,
      user_id: userId,
      onboarding_complete: options?.complete ? 1 : 0,
      created_at: now,
      updated_at: now,
    };
    const columns = Object.keys(row);
    db.prepare(
      `INSERT INTO profiles (${columns.join(", ")}) VALUES (${columns.map((column) => `@${column}`).join(", ")})`,
    ).run(row);
  } else {
    const columns = Object.keys(values);
    const complete = options?.complete === undefined ? existing.onboarding_complete : options.complete ? 1 : 0;
    db.prepare(
      `UPDATE profiles SET ${columns.map((column) => `${column} = @${column}`).join(", ")}, onboarding_complete = @onboarding_complete, updated_at = @updated_at WHERE user_id = @user_id`,
    ).run({ ...values, onboarding_complete: complete, updated_at: now, user_id: userId });
  }
}

export function getGoals(userId: string): Goal[] {
  const rows = getDb()
    .prepare("SELECT * FROM goals WHERE user_id = ? ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, created_at ASC")
    .all(userId) as GoalRow[];
  return rows.map(mapGoalRow);
}

export function mapGoalRow(row: GoalRow): Goal {
  const priorities: Goal["priority"][] = ["high", "medium", "low"];
  return {
    id: row.id,
    name: row.name,
    targetAmount: Number(row.target_amount),
    currentAmount: Number(row.current_amount),
    targetDate: row.target_date,
    monthlyContribution: Number(row.monthly_contribution),
    priority: priorities.includes(row.priority as Goal["priority"]) ? (row.priority as Goal["priority"]) : "medium",
    category: row.category || "other",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getAllocationWeights(userId: string): WeightMap | null {
  const row = getDb().prepare("SELECT weights_json FROM allocation_preferences WHERE user_id = ?").get(userId) as
    | { weights_json: string }
    | undefined;
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.weights_json);
    return parsed && typeof parsed === "object" ? (parsed as WeightMap) : null;
  } catch {
    return null;
  }
}

export function mapTransactionRow(row: Record<string, unknown>): TransactionRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    category: String(row.category),
    description: String(row.description),
    amount: Number(row.amount ?? 0),
    bucket: row.bucket as TransactionBucket,
    isEssential: Boolean(row.is_essential),
    occurredOn: String(row.occurred_on),
    goalId: row.goal_id ? String(row.goal_id) : null,
    source: String(row.source ?? "manual"),
    createdAt: String(row.created_at),
  };
}

export function getTransactionsForMonth(userId: string, monthKey?: string): TransactionRecord[] {
  const db = getDb();
  const rows = monthKey
    ? db
        .prepare("SELECT * FROM transactions WHERE user_id = ? AND occurred_on LIKE ? ORDER BY occurred_on DESC, created_at DESC")
        .all(userId, `${monthKey}%`)
    : db.prepare("SELECT * FROM transactions WHERE user_id = ? ORDER BY occurred_on DESC, created_at DESC").all(userId);
  return (rows as Record<string, unknown>[]).map(mapTransactionRow);
}

export function getRecentTransactions(userId: string, limit = 8): TransactionRecord[] {
  return (
    getDb()
      .prepare("SELECT * FROM transactions WHERE user_id = ? ORDER BY occurred_on DESC, created_at DESC LIMIT ?")
      .all(userId, limit) as Record<string, unknown>[]
  ).map(mapTransactionRow);
}

export function getLifestyleSpendByCategory(
  userId: string,
  monthKey: string,
): Partial<Record<BudgetCategoryKey, number>> {
  const rows = getDb()
    .prepare(
      "SELECT category, SUM(amount) AS total FROM transactions WHERE user_id = ? AND bucket = 'lifestyle' AND occurred_on LIKE ? GROUP BY category",
    )
    .all(userId, `${monthKey}%`) as { category: string; total: number }[];
  const result: Partial<Record<BudgetCategoryKey, number>> = {};
  for (const key of BUDGET_CATEGORY_KEYS) result[key] = 0;
  for (const row of rows) {
    if (isBudgetCategory(row.category)) {
      result[row.category] = (result[row.category] ?? 0) + Number(row.total || 0);
    }
  }
  return result;
}

export interface PlanContext {
  profile: FinancialProfile;
  summary: FinancialSummary;
  goals: Goal[];
  goalPlans: GoalPlan[];
  allocation: BudgetAllocationView;
  emergency: EmergencyFundPlan;
  spendingByCategory: Partial<Record<BudgetCategoryKey, number>>;
  monthKey: string;
  profileUpdatedAt: string;
  customAllocation: WeightMap | null;
}

/** Loads everything the financial engine needs for the current month. */
export function getPlanContext(userId: string, now: Date = new Date()): PlanContext | null {
  const loaded = getProfile(userId);
  if (!loaded) return null;
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const profile = loaded.profile;
  const goals = getGoals(userId);
  const summary = calculateFinancials(profile, goals);
  const spendingByCategory = getLifestyleSpendByCategory(userId, monthKey);
  const customAllocation = getAllocationWeights(userId);
  const { allocation } = getAllocationForUser({
    profile,
    summary,
    customWeights: customAllocation,
    spentByCategory: spendingByCategory,
  });
  const emergency = calculateEmergencyFund({
    current: profile.emergencyFund,
    essentialMonthly: summary.essentials.total,
    targetMonths: profile.emergencyTargetMonths,
    monthlyContribution: profile.monthlyEmergencyContribution,
    now,
  });
  const goalPlans = goals.map((goal) => analyzeGoal(goal, now));
  return {
    profile,
    summary,
    goals,
    goalPlans,
    allocation,
    emergency,
    spendingByCategory,
    monthKey,
    profileUpdatedAt: loaded.updatedAt,
    customAllocation,
  };
}

/** For pages rendered before onboarding (should not normally happen). */
export function getOnboardingProfile(userId: string): FinancialProfile {
  return getProfile(userId)?.profile ?? createEmptyProfile();
}
