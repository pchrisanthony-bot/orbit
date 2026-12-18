import { createEmptyProfile } from "@/lib/engine/finance";
import type { FinancialProfile } from "@/lib/engine/types";

/**
 * Mirrors the built-in demo profile (Aarav Mehta) so engine tests exercise the
 * same numbers shown in the app: essentials ₹36,140, savings ₹9,750,
 * safe-to-spend ₹12,110 before lifestyle spending.
 */
export function demoProfile(overrides: Partial<FinancialProfile> = {}): FinancialProfile {
  return {
    ...createEmptyProfile(),
    monthlyTakeHome: 65_000,
    annualCtc: 900_000,
    variableIncome: 5_000,
    incomeType: "fixed",
    salaryDate: 1,
    employmentType: "salaried",
    housingType: "rented",
    rent: 18_000,
    electricity: 2_100,
    water: 300,
    internet: 700,
    householdContribution: 400,
    groceries: 7_200,
    officeMeals: 800,
    eatingOut: 1_800,
    foodDelivery: 1_200,
    transportMode: "metro",
    commute: {
      mode: "metro",
      officeDays: 24,
      dailyCost: 110,
      monthlyPass: 0,
      dailyDistance: 0,
      mileage: 45,
      fuelPrice: 105,
      parking: 0,
      tolls: 0,
      maintenance: 0,
      averageDailyFare: 0,
      otherMonthly: 0,
    },
    personalLoanEmi: 3_500,
    vehicleLoanEmi: 1_500,
    otherEssential: 4_000,
    clothing: 3_000,
    shopping: 2_500,
    grooming: 1_000,
    entertainment: 1_200,
    subscriptions: 600,
    fitness: 1_000,
    hobbies: 800,
    travel: 1_500,
    otherLifestyle: 500,
    savingsAccount: 85_000,
    emergencyFund: 140_000,
    fixedDeposits: 50_000,
    investments: 75_000,
    monthlyEmergencyContribution: 2_000,
    preference: "balanced",
    savingsMode: "percent",
    savingsValue: 15,
    emergencyTargetMonths: 6,
    safetyBuffer: 2_000,
    travelImportance: 5,
    bigPurchasePlanned: true,
    riskComfort: "medium",
    ...overrides,
  };
}

/** Lifestyle spending recorded so far this month in the demo account. */
export const DEMO_SPENT = { clothing: 500, dining: 1_900, entertainment: 499 } as const;

/**
 * Expected category allocations for the demo profile: safe-to-spend ₹12,110
 * split by the blended "balanced" preference weights.
 */
export const DEMO_ALLOCATIONS = {
  clothing: 1_865,
  footwear: 613,
  electronics: 1_260,
  grooming: 753,
  dining: 2_259,
  entertainment: 1_371,
  travel: 1_287,
  home: 954,
  fitness: 753,
  misc: 995,
} as const;
