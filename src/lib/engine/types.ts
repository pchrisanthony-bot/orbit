import type { BudgetCategoryKey } from "@/lib/constants";

export type FinancialPreference = "saver" | "balanced" | "lifestyle";
export type HousingType = "with_family" | "rented" | "owned";
export type IncomeType = "fixed" | "variable" | "mixed";
export type TransportMode =
  | "metro"
  | "public_transport"
  | "bus"
  | "bike"
  | "car"
  | "cab"
  | "walk"
  | "wfh"
  | "mixed";

export type SavingsMode = "percent" | "amount";
export type EmergencyTargetMonths = 3 | 6 | 12;

export interface CommuteDetails {
  mode: TransportMode;
  officeDays: number;
  // Public transport / metro / bus
  dailyCost: number;
  monthlyPass: number;
  // Bike / car (dailyDistance = round-trip km)
  dailyDistance: number;
  mileage: number;
  fuelPrice: number;
  parking: number;
  tolls: number;
  maintenance: number;
  // Cab / auto
  averageDailyFare: number;
  // WFH / mixed / walk extras
  otherMonthly: number;
}

export interface FinancialProfile {
  monthlyTakeHome: number;
  annualCtc: number;
  additionalIncome: number;
  variableIncome: number;
  incomeType: IncomeType;
  salaryDate: number | null;
  employmentType: string;

  housingType: HousingType;
  rent: number;
  maintenance: number;
  electricity: number;
  water: number;
  internet: number;
  householdContribution: number;
  propertyCommitments: number;

  groceries: number;
  officeMeals: number;
  otherFood: number;
  eatingOut: number;
  foodDelivery: number;

  transportMode: TransportMode;
  commute: CommuteDetails;
  commuteMonthlyOverride: number | null;

  homeLoanEmi: number;
  personalLoanEmi: number;
  vehicleLoanEmi: number;
  educationLoanEmi: number;
  creditCardPayment: number;
  otherDebtEmi: number;
  insurance: number;
  otherEssential: number;

  clothing: number;
  shopping: number;
  grooming: number;
  entertainment: number;
  subscriptions: number;
  fitness: number;
  hobbies: number;
  travel: number;
  otherLifestyle: number;

  savingsAccount: number;
  emergencyFund: number;
  fixedDeposits: number;
  investments: number;
  monthlyEmergencyContribution: number;

  preference: FinancialPreference;
  savingsMode: SavingsMode;
  savingsValue: number;
  emergencyTargetMonths: EmergencyTargetMonths;
  safetyBuffer: number;
  travelImportance: number;
  bigPurchasePlanned: boolean;
  riskComfort: "low" | "medium" | "high" | "unsure";
}

export interface Goal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string | null;
  monthlyContribution: number;
  priority: "high" | "medium" | "low";
  category: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface EssentialLine {
  key: string;
  label: string;
  amount: number;
  group: "housing" | "food" | "commute" | "protection" | "other";
}

export interface FinancialSummary {
  income: {
    takeHome: number;
    additionalIncome: number;
    reliable: number;
    variable: number;
    variableExcluded: true;
    annualCtc: number;
    note: string;
  };
  essentials: {
    housing: number;
    food: number;
    commute: number;
    protection: number;
    other: number;
    total: number;
    lines: EssentialLine[];
    commuteSource: "calculated" | "manual" | "calculated-overridden";
  };
  debt: {
    total: number;
    lines: { key: string; label: string; amount: number }[];
  };
  disposableIncome: number;
  savings: {
    targetFromInput: number;
    emergencyCommitment: number;
    goalCommitments: number;
    commitmentsTotal: number;
    plannedSavings: number;
    drivenByCommitments: boolean;
    savingsRatePct: number;
  };
  safetyBuffer: number;
  /** Income − essentials − debt − planned savings − safety buffer. May be negative. */
  rawSafeToSpend: number;
  /** The amount shown as available to spend (never below zero). */
  availableToSpend: number;
  shortfall: number;
  isOvercommitted: boolean;
  hasZeroIncome: boolean;
  /** Total committed outflows excluding discretionary spending. */
  committedOutflows: number;
  totalEssentialsAndDebt: number;
  discretionaryTypicalTotal: number;
}

export interface CommuteEstimate {
  amount: number;
  calculated: number;
  source: "calculated" | "manual" | "calculated-overridden";
  lines: { label: string; amount: number }[];
  explanation: string;
}

export interface WeightMap {
  [key: string]: number;
}

export interface CategoryAllocationView {
  key: BudgetCategoryKey;
  label: string;
  color: string;
  description: string;
  share: number;
  allocated: number;
  spent: number;
  remaining: number;
  overSpent: number;
  percentUsed: number;
}

export interface BudgetAllocationView {
  pool: number;
  categories: CategoryAllocationView[];
  allocatedTotal: number;
  unallocated: number;
  spentTotal: number;
  remainingTotal: number;
  source: "suggested" | "custom";
  weights: WeightMap;
}
