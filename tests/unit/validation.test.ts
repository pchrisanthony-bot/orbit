import { describe, expect, it } from "vitest";
import {
  accountUpdateSchema,
  alertCreateSchema,
  alertUpdateSchema,
  allocationSchema,
  assistantSchema,
  financialProfileSchema,
  goalContributionSchema,
  goalCreateSchema,
  goalUpdateSchema,
  loginSchema,
  notificationPreferencesSchema,
  profileUpdateSchema,
  purchaseSchema,
  registerSchema,
  shoppingPreferencesSchema,
  transactionCreateSchema,
  wishlistConvertSchema,
  wishlistCreateSchema,
  wishlistUpdateSchema,
} from "@/lib/validation";
import { demoProfile } from "./helpers";

function firstIssue(result: { success: boolean; error?: { issues: { message: string }[] } }): string | null {
  if (result.success) return null;
  return result.error?.issues[0]?.message ?? null;
}

describe("auth schemas", () => {
  it("accepts a valid registration and normalises email casing", () => {
    const parsed = registerSchema.parse({
      name: "  Aarav Mehta ",
      email: "  Aarav@Example.COM ",
      password: "OrbitDemo#2026",
    });
    expect(parsed).toEqual({ name: "Aarav Mehta", email: "aarav@example.com", password: "OrbitDemo#2026" });
  });

  it("explains registration field problems", () => {
    expect(firstIssue(registerSchema.safeParse({ name: "A", email: "a@b.co", password: "OrbitDemo#2026" }))).toBe(
      "Enter your name (at least 2 characters)",
    );
    expect(firstIssue(registerSchema.safeParse({ name: "Aarav", email: "not-an-email", password: "OrbitDemo#2026" }))).toBe(
      "Enter a valid email address",
    );
    expect(firstIssue(registerSchema.safeParse({ name: "Aarav", email: "a@b.co", password: "short1" }))).toBe(
      "Use at least 8 characters for your password",
    );
    expect(firstIssue(registerSchema.safeParse({ name: "Aarav", email: "a@b.co", password: "onlyletters" }))).toBe(
      "Include at least one letter and one number",
    );
    expect(firstIssue(registerSchema.safeParse({ name: "Aarav", email: "a@b.co", password: "12345678" }))).toBe(
      "Include at least one letter and one number",
    );
    expect(firstIssue(registerSchema.safeParse({ name: "Aarav", email: "a@b.co", password: `a1${"x".repeat(71)}` }))).toBe(
      "Password is too long",
    );
    expect(firstIssue(registerSchema.safeParse({ name: "x".repeat(61), email: "a@b.co", password: "OrbitDemo#2026" }))).toBe(
      "Name is too long",
    );
  });

  it("validates login input", () => {
    const parsed = loginSchema.parse({ email: " Demo@Orbit.money ", password: "secret" });
    expect(parsed.email).toBe("demo@orbit.money");
    expect(firstIssue(loginSchema.safeParse({ email: "demo@orbit.money", password: "" }))).toBe("Enter your password");
    expect(firstIssue(loginSchema.safeParse({ email: "nope", password: "x" }))).toBe("Enter a valid email address");
  });
});

describe("profile schemas", () => {
  it("accepts the demo profile wrapped in a profile update", () => {
    const parsed = profileUpdateSchema.parse({ profile: demoProfile(), complete: true });
    expect(parsed.complete).toBe(true);
    expect(parsed.profile.monthlyTakeHome).toBe(65_000);
    expect(parsed.profile.commute.officeDays).toBe(24);
  });

  it("rejects negative money values", () => {
    const negativeRent = firstIssue(financialProfileSchema.safeParse(demoProfile({ rent: -1 })));
    expect(negativeRent).toBe("Amount cannot be negative");

    const negativeGoalSavings = firstIssue(
      financialProfileSchema.safeParse(demoProfile({ monthlyTakeHome: -1 })),
    );
    expect(negativeGoalSavings).toBe("Amount cannot be negative");
  });

  it("requires the full profile shape", () => {
    const partial = { ...demoProfile() } as Record<string, unknown>;
    delete partial.rent;
    expect(financialProfileSchema.safeParse(partial).success).toBe(false);
  });

  it("validates enums, commute limits and emergency target months", () => {
    expect(financialProfileSchema.safeParse(demoProfile({ preference: "spender" as never })).success).toBe(false);
    expect(financialProfileSchema.safeParse(demoProfile({ emergencyTargetMonths: 4 as never })).success).toBe(false);
    expect(financialProfileSchema.safeParse(demoProfile({ emergencyTargetMonths: 3 })).success).toBe(true);
    expect(financialProfileSchema.safeParse(demoProfile({ emergencyTargetMonths: 12 })).success).toBe(true);
    expect(financialProfileSchema.safeParse(demoProfile({ transportMode: "rocket" as never })).success).toBe(false);
    const badCommute = { ...demoProfile().commute, officeDays: 32 };
    expect(financialProfileSchema.safeParse(demoProfile({ commute: badCommute })).success).toBe(false);
    const fractionalCommute = { ...demoProfile().commute, officeDays: 22.5 };
    expect(financialProfileSchema.safeParse(demoProfile({ commute: fractionalCommute })).success).toBe(false);
    expect(financialProfileSchema.safeParse(demoProfile({ salaryDate: null })).success).toBe(true);
    expect(financialProfileSchema.safeParse(demoProfile({ salaryDate: 32 })).success).toBe(false);
  });
});

describe("allocation schema", () => {
  it("accepts finite non-negative weights", () => {
    expect(allocationSchema.safeParse({ weights: { clothing: 0.5, dining: 0.5 } }).success).toBe(true);
    expect(allocationSchema.safeParse({ weights: { clothing: 0 } }).success).toBe(true);
  });

  it("rejects negative or non-numeric weights", () => {
    expect(allocationSchema.safeParse({ weights: { clothing: -0.1 } }).success).toBe(false);
    expect(allocationSchema.safeParse({ weights: { clothing: "half" } }).success).toBe(false);
    expect(allocationSchema.safeParse({}).success).toBe(false);
  });
});

describe("goal schemas", () => {
  it("applies defaults when creating a goal", () => {
    const parsed = goalCreateSchema.parse({ name: "Japan trip", targetAmount: 100_000 });
    expect(parsed).toEqual({
      name: "Japan trip",
      targetAmount: 100_000,
      currentAmount: 0,
      monthlyContribution: 0,
      priority: "medium",
      category: "other",
    });
  });

  it("rejects zero targets, short names and malformed dates", () => {
    expect(firstIssue(goalCreateSchema.safeParse({ name: "A", targetAmount: 100 }))).toBe("Give the goal a name");
    expect(firstIssue(goalCreateSchema.safeParse({ name: "Trip", targetAmount: 0 }))).toBe(
      "Target amount must be more than zero",
    );
    expect(firstIssue(goalCreateSchema.safeParse({ name: "Trip", targetAmount: 100, targetDate: "2026-13-40" }))).toBe(
      "Enter a valid date",
    );
    expect(firstIssue(goalCreateSchema.safeParse({ name: "Trip", targetAmount: 100, targetDate: "01-06-2026" }))).toBe(
      "Use a YYYY-MM-DD date",
    );
    expect(goalCreateSchema.safeParse({ name: "Trip", targetAmount: 100, targetDate: null }).success).toBe(true);
    expect(goalCreateSchema.safeParse({ name: "Trip", targetAmount: 100, category: "yacht" }).success).toBe(false);
  });

  it("allows partial goal updates but validates any provided field", () => {
    expect(goalUpdateSchema.parse({ currentAmount: 500 })).toEqual({ currentAmount: 500 });
    expect(goalUpdateSchema.safeParse({ targetAmount: 0 }).success).toBe(false);
    expect(goalUpdateSchema.safeParse({ monthlyContribution: -5 }).success).toBe(false);
    expect(goalUpdateSchema.safeParse({ priority: "urgent" }).success).toBe(false);
    expect(goalUpdateSchema.safeParse({ targetDate: "2027-01-01" }).success).toBe(true);
  });

  it("requires positive contribution amounts", () => {
    expect(firstIssue(goalContributionSchema.safeParse({ amount: 0 }))).toBe("Enter an amount above zero");
    expect(goalContributionSchema.safeParse({ amount: 500.5 }).success).toBe(true);
  });
});

describe("transaction schema", () => {
  it("accepts a lifestyle transaction in a budget category", () => {
    const parsed = transactionCreateSchema.parse({
      category: "dining",
      description: "  Dinner with friends ",
      amount: 1_200,
      occurredOn: "2026-06-10",
    });
    expect(parsed.description).toBe("Dinner with friends");
    expect(transactionCreateSchema.parse({ category: "misc", description: "Gift", amount: 100 }).occurredOn).toBeUndefined();
  });

  it("rejects income/unknown categories, tiny descriptions and zero amounts", () => {
    expect(transactionCreateSchema.safeParse({ category: "income", description: "Salary", amount: 100 }).success).toBe(false);
    expect(transactionCreateSchema.safeParse({ category: "rent", description: "Rent", amount: 100 }).success).toBe(false);
    expect(firstIssue(transactionCreateSchema.safeParse({ category: "misc", description: "x", amount: 100 }))).toBe(
      "Add a short description",
    );
    expect(firstIssue(transactionCreateSchema.safeParse({ category: "misc", description: "Gift", amount: 0 }))).toBe(
      "Enter an amount above zero",
    );
    expect(transactionCreateSchema.safeParse({ category: "misc", description: "Gift", amount: 10, occurredOn: "2026-02-30" }).success).toBe(false);
  });
});

describe("wishlist, alerts and purchases", () => {
  it("applies wishlist defaults and validates edits", () => {
    const created = wishlistCreateSchema.parse({ productId: "meridian-oversized-tee" });
    expect(created).toMatchObject({ productId: "meridian-oversized-tee", priority: "medium", savedAmount: 0 });
    expect(wishlistCreateSchema.parse({ productId: "p", targetPrice: null, listingId: null }).targetPrice).toBeNull();
    expect(wishlistCreateSchema.safeParse({ productId: "" }).success).toBe(false);
    expect(wishlistCreateSchema.safeParse({ productId: "p", priority: "urgent" }).success).toBe(false);
    expect(wishlistUpdateSchema.parse({ savedAmount: 500 }).savedAmount).toBe(500);
    expect(wishlistConvertSchema.parse({}).monthlyContribution).toBeUndefined();
    expect(wishlistConvertSchema.safeParse({ monthlyContribution: -10 }).success).toBe(false);
  });

  it("requires a positive target price for alerts", () => {
    expect(firstIssue(alertCreateSchema.safeParse({ productId: "p", listingId: "l", targetPrice: 0 }))).toBe(
      "Set a target price above zero",
    );
    expect(alertCreateSchema.safeParse({ productId: "p", listingId: "l", targetPrice: 1_299 }).success).toBe(true);
    expect(alertUpdateSchema.parse({ isActive: false }).isActive).toBe(false);
    expect(firstIssue(alertUpdateSchema.safeParse({ targetPrice: 0 }))).toBe("Set a target price above zero");
  });

  it("validates purchase payloads", () => {
    expect(purchaseSchema.safeParse({ productId: "p", listingId: "p__r" }).success).toBe(true);
    expect(purchaseSchema.safeParse({ productId: "p" }).success).toBe(false);
    expect(purchaseSchema.safeParse({ productId: "p", listingId: "" }).success).toBe(false);
  });
});

describe("settings and assistant schemas", () => {
  it("validates notification preferences", () => {
    const prefs = { priceAlerts: true, goalUpdates: false, monthlyReview: true, emailAlerts: false };
    expect(notificationPreferencesSchema.parse(prefs)).toEqual(prefs);
    expect(notificationPreferencesSchema.safeParse({ ...prefs, priceAlerts: "yes" }).success).toBe(false);
    expect(notificationPreferencesSchema.safeParse({ priceAlerts: true }).success).toBe(false);
  });

  it("validates shopping preferences and filters", () => {
    const minimal = {
      categories: ["audio"],
      brands: [],
      retailers: [],
      colors: [],
      sizes: {},
      gender: "any",
      minPrice: null,
      maxPrice: null,
      minRating: null,
      condition: "any",
    };
    expect(shoppingPreferencesSchema.safeParse(minimal).success).toBe(true);
    expect(shoppingPreferencesSchema.safeParse({ ...minimal, minRating: 6 }).success).toBe(false);
    expect(shoppingPreferencesSchema.safeParse({ ...minimal, condition: "used" }).success).toBe(false);
    expect(shoppingPreferencesSchema.safeParse({ ...minimal, gender: "other" }).success).toBe(false);
    expect(shoppingPreferencesSchema.safeParse({ ...minimal, categories: ["spaceships"] }).success).toBe(false);
    expect(shoppingPreferencesSchema.safeParse({ ...minimal, minPrice: -1 }).success).toBe(false);
    expect(shoppingPreferencesSchema.safeParse({ ...minimal, sizes: { clothing: "L" }, maxPrice: 2_000, minRating: 4.2 }).success).toBe(true);
  });

  it("validates account name updates", () => {
    expect(accountUpdateSchema.parse({ name: "  Aarav Mehta " }).name).toBe("Aarav Mehta");
    expect(firstIssue(accountUpdateSchema.safeParse({ name: "A" }))).toBe("Enter your name (at least 2 characters)");
  });

  it("validates assistant questions", () => {
    expect(firstIssue(assistantSchema.safeParse({ question: "   " }))).toBe("Type a question first");
    expect(firstIssue(assistantSchema.safeParse({ question: "x".repeat(501) }))).toBe("Keep the question under 500 characters");
    expect(assistantSchema.parse({ question: "  Can I afford a ₹20,000 phone?  " }).question).toBe(
      "Can I afford a ₹20,000 phone?",
    );
  });
});
