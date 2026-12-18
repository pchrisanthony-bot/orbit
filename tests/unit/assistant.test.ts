import { describe, expect, it } from "vitest";
import {
  ASSISTANT_STARTERS,
  answerQuestion,
  parseAmount,
  type AssistantContext,
  type AssistantProduct,
  type AssistantTransaction,
} from "@/lib/assistant/engine";
import { calculateFinancials } from "@/lib/engine/finance";
import { getAllocationForUser } from "@/lib/engine/budgets";
import { evaluatePriceRecommendation } from "@/lib/intelligence/recommendation";
import type { PriceStats } from "@/lib/intelligence/price";
import type { BudgetAllocationView, FinancialProfile, Goal } from "@/lib/engine/types";
import type { BudgetCategoryKey } from "@/lib/constants";
import { DEMO_SPENT, demoProfile } from "./helpers";
import { BUDGET_CATEGORY_BY_KEY } from "@/lib/constants";

// 15 Jan 2026, 12:00 local — same reference date used by the goal tests.
const NOW = new Date(2026, 0, 15, 12, 0, 0);

function priceStats(overrides: Partial<PriceStats> = {}): PriceStats {
  return {
    windowDays: 90,
    hasData: true,
    observations: 120,
    current: 1_000,
    lowest: 1_000,
    highest: 1_300,
    average: 1_150,
    median: 1_100,
    stdDev: 80,
    volatilityPct: 7,
    discountFrequencyPct: 20,
    vsMedianPct: -9.1,
    vsLowPct: 0,
    vsHighPct: -23.1,
    firstRecordedAt: "2026-02-01T00:00:00.000Z",
    latestRecordedAt: "2026-05-31T10:00:00.000Z",
    sufficient: true,
    ...overrides,
  };
}

function makeCtx(
  opts: {
    profile?: FinancialProfile;
    goals?: Goal[];
    allocation?: BudgetAllocationView;
    products?: AssistantProduct[];
    currentTransactions?: AssistantTransaction[];
    previousTransactions?: AssistantTransaction[];
    previousMonthKey?: string;
  } = {},
): AssistantContext {
  const profile = opts.profile ?? demoProfile();
  const goals = opts.goals ?? [];
  const summary = calculateFinancials(profile, goals);
  const { allocation } = getAllocationForUser({
    profile,
    summary,
    spentByCategory: { ...DEMO_SPENT },
  });
  return {
    userName: "Aarav Mehta",
    profile,
    summary,
    allocation: opts.allocation ?? allocation,
    goals,
    currentTransactions: opts.currentTransactions ?? [],
    previousTransactions: opts.previousTransactions ?? [],
    currentMonthKey: "2026-01",
    previousMonthKey: opts.previousMonthKey ?? "2025-12",
    products: opts.products ?? [],
    now: NOW,
  };
}

function makeProduct(input: {
  id: string;
  name: string;
  brand: string;
  category: string;
  categoryLabel: string;
  budgetCategory: BudgetCategoryKey;
  currentPrice: number;
  totalCost: number;
  budgetRemaining: number;
  withinBudget: boolean;
  stats: PriceStats;
}): AssistantProduct {
  const recommendation = evaluatePriceRecommendation({
    currentPrice: input.currentPrice,
    stats: input.stats,
    withinBudget: input.withinBudget,
    budgetRemaining: input.budgetRemaining,
    // Mirrors the catalogue service: the budget guard names the budget category.
    categoryLabel: BUDGET_CATEGORY_BY_KEY[input.budgetCategory].label,
    lastUpdated: "2026-05-31T10:00:00.000Z",
    dataSource: "demo",
    now: new Date(2026, 4, 31, 10, 0, 0),
  });
  return {
    id: input.id,
    name: input.name,
    brand: input.brand,
    category: input.category,
    categoryLabel: input.categoryLabel,
    budgetCategory: input.budgetCategory,
    currentPrice: input.currentPrice,
    totalCost: input.totalCost,
    recommendation,
    budgetRemaining: input.budgetRemaining,
  };
}

const TEE_PRODUCT = makeProduct({
  id: "meridian-oversized-tee",
  name: "Meridian Oversized Tee",
  brand: "Meridian",
  category: "clothing",
  categoryLabel: "Clothing",
  budgetCategory: "clothing",
  currentPrice: 899,
  totalCost: 899,
  budgetRemaining: 1_365,
  withinBudget: true,
  stats: priceStats({ current: 899, lowest: 899, median: 1_099, highest: 1_299, vsMedianPct: -18.2 }),
});

const HEADPHONES_PRODUCT = makeProduct({
  id: "auralis-halo-anc-headphones",
  name: "Auralis Halo ANC Headphones",
  brand: "Auralis",
  category: "audio",
  categoryLabel: "Audio",
  budgetCategory: "electronics",
  currentPrice: 8_999,
  totalCost: 8_999,
  budgetRemaining: 1_260,
  withinBudget: false,
  stats: priceStats({
    current: 8_999,
    lowest: 8_499,
    median: 9_999,
    highest: 11_999,
    vsMedianPct: -10,
    vsLowPct: 5.9,
    vsHighPct: -25,
    discountFrequencyPct: 3,
  }),
});

describe("parseAmount", () => {
  it("parses rupee symbols, commas and Indian short units", () => {
    expect(parseAmount("Can I afford a ₹20,000 phone?")).toBe(20_000);
    expect(parseAmount("₹1,25,000")).toBe(125_000);
    expect(parseAmount("Rs. 4,999")).toBe(4_999);
    expect(parseAmount("INR 799")).toBe(799);
    expect(parseAmount("salary increases by 20k")).toBe(20_000);
    expect(parseAmount("3 thousand")).toBe(3_000);
    expect(parseAmount("1.5 lakh")).toBe(150_000);
    expect(parseAmount("1.5lac")).toBe(150_000);
    expect(parseAmount("2 crore")).toBe(20_000_000);
    expect(parseAmount("250")).toBe(250);
  });

  it("returns null when there is no amount", () => {
    expect(parseAmount("how am I doing this month?")).toBeNull();
    expect(parseAmount("")).toBeNull();
  });
});

describe("answerQuestion — help and routing", () => {
  const ctx = makeCtx();

  it("answers greetings and empty input with help", () => {
    expect(answerQuestion("", ctx).intent).toBe("help");
    expect(answerQuestion("   ", ctx).intent).toBe("help");
    expect(answerQuestion("Hello!", ctx).intent).toBe("help");
    expect(answerQuestion("Hey ORBIT", ctx).intent).toBe("help");
    expect(answerQuestion("What can you do?", ctx).intent).toBe("help");
  });

  it("falls back gracefully without inventing an answer", () => {
    const result = answerQuestion("Tell me a joke", ctx);
    expect(result.intent).toBe("fallback");
    expect(result.title).toBe("I didn't quite catch what you want to check");
    expect(result.href).toBeNull();
    expect(result.computed).toEqual({});
    expect(result.disclaimer).toBeTruthy();
  });

  it("includes a calculation disclaimer on every answer", () => {
    for (const starter of ASSISTANT_STARTERS) {
      const reply = answerQuestion(starter, makeCtx({ products: [TEE_PRODUCT, HEADPHONES_PRODUCT] }));
      expect(reply.disclaimer, starter).toBeTruthy();
      expect(reply.title.length, starter).toBeGreaterThan(0);
      expect(reply.answer.length, starter).toBeGreaterThan(0);
    }
  });
});

describe("answerQuestion — salary simulation", () => {
  const ctx = makeCtx();

  it("simulates a raise by amount and shows the flow into savings and safe-to-spend", () => {
    const reply = answerQuestion("What if my salary increases by ₹10,000?", ctx);
    expect(reply.intent).toBe("income_change");
    expect(reply.title).toBe("If take-home rises by ₹10,000");
    expect(reply.computed).toMatchObject({
      delta: 10_000,
      newIncome: 75_000,
      newSafeToSpend: 20_610,
      deltaSafeToSpend: 8_500,
      deltaSavings: 1_500,
    });
    expect(reply.detailLines).toContain("Safe-to-spend: ₹12,110 → ₹20,610 (+₹8,500).");
    expect(reply.detailLines).toContain("This is a simulation only — your saved plan has not been changed.");
    expect(reply.href?.url).toBe("/money");
  });

  it("accepts short units and 'increases to' phrasing", () => {
    const byShortUnit = answerQuestion("What if my salary increases by 20k?", ctx);
    expect(byShortUnit.title).toBe("If take-home rises by ₹20,000");
    expect(byShortUnit.computed.newIncome).toBe(85_000);

    const toTarget = answerQuestion("What if my salary increases to ₹80,000?", ctx);
    expect(toTarget.title).toBe("If take-home rises by ₹15,000");
    expect(toTarget.computed.newIncome).toBe(80_000);
    expect(toTarget.computed.delta).toBe(15_000);
  });

  it("refuses a 'raise' that would lower income", () => {
    const reply = answerQuestion("What if my salary increases to ₹50,000?", ctx);
    expect(reply.intent).toBe("income_change");
    expect(reply.title).toBe("That isn't an increase");
    expect(reply.computed).toEqual({ currentTakeHome: 65_000 });
    expect(reply.answer).toContain("₹65,000");
  });
});

describe("answerQuestion — category budgets", () => {
  const ctx = makeCtx();

  it("confirms a budget increase that can be funded from unspent flexible money", () => {
    const reply = answerQuestion("Can I increase my clothing budget by ₹500?", ctx);
    expect(reply.intent).toBe("budget_increase");
    expect(reply.title).toBe("Yes — Clothing can go up by ₹500");
    expect(reply.computed).toEqual({
      requested: 500,
      currentAllocation: 1_865,
      newAllocation: 2_365,
      movable: 7_846,
      plannedSavings: 9_750,
    });
    expect(reply.answer).toContain("from ₹1,865 to ₹2,365");
    expect(reply.answer).toContain("savings target of ₹9,750");
    expect(reply.detailLines[1]).toBe("After the move, ₹7,346 remains unspent and movable across the rest of your flexible plan.");
  });

  it("refuses an increase larger than the movable flexible money", () => {
    const reply = answerQuestion("Can I increase my clothing budget by ₹10,000?", ctx);
    expect(reply.intent).toBe("budget_increase");
    expect(reply.title).toBe("Only ₹7,846 can move without touching savings");
    expect(reply.computed).toMatchObject({ requested: 10_000, movable: 7_846, currentAllocation: 1_865, plannedSavings: 9_750 });
    expect(reply.answer).toContain("Raising it by ₹7,846 or less would leave savings, EMIs and essentials untouched");
    expect(reply.detailLines).toContain("Planned savings stays at ₹9,750.");
  });

  it("asks for the missing amount or category", () => {
    const noAmount = answerQuestion("Increase my clothing budget", ctx);
    expect(noAmount.title).toBe("How much more for Clothing?");
    expect(noAmount.computed).toEqual({ currentAllocation: 1_865, remaining: 1_365 });

    const noCategory = answerQuestion("Increase my budget by ₹500", ctx);
    expect(noCategory.title).toBe("Tell me which category you mean");
    expect(noCategory.computed).toEqual({ movable: 9_211 });
    expect(noCategory.answer).toContain("₹9,211 is currently unspent and movable without touching savings");
  });

  it("explains when there is no flexible pool at all", () => {
    const overcommitted = makeCtx({ profile: demoProfile({ rent: 80_000 }) });
    const reply = answerQuestion("Can I increase my clothing budget by ₹500?", overcommitted);
    expect(reply.title).toBe("There's no flexible pool to increase right now");
    expect(reply.answer).toContain("can't be increased without changing essentials, EMIs, savings or your buffer");
    expect(reply.computed).toMatchObject({ movable: 0, requested: 500 });
  });
});

describe("answerQuestion — month-on-month expenses", () => {
  it("explains there is nothing to compare without last month's records", () => {
    const reply = answerQuestion("Which expenses increased this month?", makeCtx());
    expect(reply.intent).toBe("expense_change");
    expect(reply.title).toBe("No previous month to compare yet");
    expect(reply.computed).toEqual({});
  });

  it("names the biggest increase and the biggest reduction", () => {
    const ctx = makeCtx({
      currentTransactions: [
        { category: "dining", description: "Dining out", amount: 2_600, bucket: "lifestyle" },
        { category: "clothing", description: "Tee", amount: 2_500, bucket: "lifestyle" },
        { category: "dining", description: "More dining", amount: 0, bucket: "lifestyle" },
        { category: "savings", description: "Savings", amount: 9_750, bucket: "savings" },
      ],
      previousTransactions: [
        { category: "dining", description: "Dining out", amount: 2_000, bucket: "lifestyle" },
        { category: "clothing", description: "Layers", amount: 3_000, bucket: "lifestyle" },
        { category: "income", description: "Salary", amount: 65_000, bucket: "income" },
      ],
    });
    const reply = answerQuestion("Which expenses increased this month?", ctx);
    expect(reply.title).toBe("1 spending category is running higher");
    expect(reply.answer).toBe(
      "Dining is the biggest increase: ₹600 higher than last month, with ₹2,600 recorded so far this month versus ₹2,000 in the whole of last month. The biggest reduction is Clothing, down ₹500.",
    );
    expect(reply.detailLines[0]).toBe(
      "Dining: up ₹600 (₹2,600 so far vs ₹2,000 last month) — already higher than all of last month, +30.0%.",
    );
    expect(reply.detailLines[1]).toBe(
      "Clothing: down ₹500 (₹2,500 so far vs ₹3,000 last month) — lower so far this month than last month, −16.7%.",
    );
    expect(reply.computed).toEqual({ dining: 600, clothing: -500 });
  });

  it("reports when every category is lower than last month", () => {
    const ctx = makeCtx({
      previousTransactions: [
        { category: "clothing", description: "Layers", amount: 3_000, bucket: "lifestyle" },
        { category: "dining", description: "Dinner", amount: 2_000, bucket: "lifestyle" },
      ],
    });
    const reply = answerQuestion("What spending is higher than last month?", ctx);
    expect(reply.title).toBe("No spending category is running higher");
    expect(reply.answer).toBe(
      "Nothing is higher than last month so far. The biggest reduction is Clothing at ₹3,000 lower.",
    );
  });

  it("handles unchanged spending", () => {
    const ctx = makeCtx({
      currentTransactions: [{ category: "dining", description: "Dinner", amount: 2_000, bucket: "lifestyle" }],
      previousTransactions: [{ category: "dining", description: "Dinner", amount: 2_000, bucket: "lifestyle" }],
    });
    const reply = answerQuestion("Which expenses increased this month?", ctx);
    expect(reply.title).toBe("No spending category is running higher");
    expect(reply.answer).toBe("No category has changed compared with last month so far.");
    expect(reply.detailLines).toEqual([]);
  });
});

describe("answerQuestion — product buy-or-wait calls", () => {
  const ctx = makeCtx({ products: [TEE_PRODUCT, HEADPHONES_PRODUCT] });

  it("returns the budget-aware TRACK_PRICE verdict for an unaffordable product", () => {
    const reply = answerQuestion("Should I wait before buying the Auralis Halo headphones?", ctx);
    expect(reply.intent).toBe("product_timing");
    expect(reply.title).toBe("Track Auralis Halo ANC Headphones rather than rushing in");
    expect(reply.answer).toMatch(/^TRACK PRICE · The price signal isn't the blocker — your budget is\./);
    expect(reply.answer).toContain("₹7,739 above your remaining electronics budget of ₹1,260");
    expect(reply.computed).toMatchObject({
      productId: "auralis-halo-anc-headphones",
      action: "TRACK_PRICE",
      currentPrice: 8_999,
      budgetRemaining: 1_260,
    });
    expect(reply.detailLines.join(" ")).toContain("Best demo offer right now: ₹8,999 total including delivery. Remaining electronics budget: ₹1,260.");
    expect(reply.detailLines.join(" ")).toContain("Confidence: High · based on 120 observations over 90 days");
    expect(reply.href).toEqual({ label: "See price history and set an alert", url: "/shopping/auralis-halo-anc-headphones" });
    expect(reply.disclaimer).toBe(
      "Price observations are simulated demo data (DEMO DATA — NOT A LIVE RETAILER OFFER). The call is rule-based and never promises a future price.",
    );
  });

  it("returns BUY_NOW for a product at its observed low that fits the category budget", () => {
    const reply = answerQuestion("Is the Meridian Oversized Tee worth buying?", ctx);
    expect(reply.intent).toBe("product_timing");
    expect(reply.title).toBe("Buy now looks reasonable for Meridian Oversized Tee");
    expect(reply.answer).toBe(
      "BUY NOW · At ₹899, this is a strong observed price and it fits your remaining clothing budget (₹1,365 before this purchase).",
    );
    expect(reply.computed).toMatchObject({ productId: "meridian-oversized-tee", action: "BUY_NOW", bestTotalCost: 899 });
  });

  it("says so when no demo product matches", () => {
    const reply = answerQuestion("Should I wait before buying a Sony television?", ctx);
    expect(reply.intent).toBe("product_timing");
    expect(reply.title).toBe("I couldn't match that to a product in the demo catalogue");
    expect(reply.detailLines[0]).toContain("Right now I can see 2 demo products");
  });

  it("prefers an explicit-amount affordability question over a wait check", () => {
    const reply = answerQuestion("Should I wait to buy a ₹20,000 phone?", ctx);
    expect(reply.intent).toBe("affordability");
    expect(reply.title).toBe("Not from this month's electronics budget");
  });

  it("does not give a product verdict when only a generic category word is named", () => {
    const reply = answerQuestion("Should I wait before buying headphones?", ctx);
    expect(reply.intent).toBe("product_timing");
    expect(reply.title).toBe("I couldn't match that to a product in the demo catalogue");
  });
});

describe("answerQuestion — savings and goals", () => {
  it("asks for a target amount and timeline when none are given", () => {
    const reply = answerQuestion("How much should I save every month for a holiday?", makeCtx());
    expect(reply.intent).toBe("savings");
    expect(reply.title).toBe("Give me a target amount and timeline");
    expect(reply.detailLines).toContain("You don't have any savings goals yet.");
    expect(reply.computed).toEqual({});
  });

  it("divides an explicit target by the number of months", () => {
    const reply = answerQuestion("How much should I save monthly for a ₹60,000 holiday in 8 months?", makeCtx());
    expect(reply.intent).toBe("savings");
    expect(reply.title).toBe("₹7,500 a month for 8 months");
    expect(reply.answer).toBe(
      "To reach ₹60,000 in 8 months, you'd need to set aside ₹7,500 a month (₹60,000 ÷ 8), assuming no growth or inflation.",
    );
    expect(reply.computed).toEqual({ amount: 60_000, months: 8, monthly: 7_500 });
    expect(reply.detailLines).toContain("That works out to ₹60,000 contributed in total.");
    expect(reply.detailLines).toContain(
      "For comparison, your current plan already reserves ₹9,750 a month for all savings goals together.",
    );
  });

  it("understands years and 'a year' as timelines", () => {
    const years = answerQuestion("How much should I save for a ₹1,20,000 laptop in 2 years?", makeCtx());
    expect(years.title).toBe("₹5,000 a month for 24 months");
    expect(years.computed).toMatchObject({ amount: 120_000, months: 24, monthly: 5_000 });

    const oneYear = answerQuestion("I need to save ₹24,000 in a year — how much monthly?", makeCtx());
    expect(oneYear.title).toBe("₹2,000 a month for 12 months");
  });

  it("uses an existing matching goal's numbers and flags the contribution gap", () => {
    const goal: Goal = {
      id: "goal_japan",
      name: "Japan trip",
      targetAmount: 100_000,
      currentAmount: 52_000,
      targetDate: "2026-12-01",
      monthlyContribution: 3_000,
      priority: "high",
      category: "travel",
    };
    const ctx = makeCtx({ goals: [goal] });
    const reply = answerQuestion("How much should I save for my Japan trip?", ctx);
    expect(reply.intent).toBe("savings");
    expect(reply.title).toBe("₹4,800 a month keeps “Japan trip” on schedule");
    expect(reply.answer).toBe(
      "“Japan trip” still needs ₹48,000. To hit ₹1,00,000 by 2026-12-01, save ₹4,800 a month. You're currently contributing ₹3,000, so that's ₹1,800 more each month.",
    );
    expect(reply.computed).toEqual({ remaining: 48_000, requiredMonthly: 4_800, contributionGap: 1_800, progressPct: 52 });
    expect(reply.href?.url).toBe("/goals");
  });

  it("reports a fully funded goal as achieved", () => {
    const goal: Goal = {
      id: "goal_done",
      name: "Home down payment",
      targetAmount: 50_000,
      currentAmount: 55_000,
      targetDate: "2026-12-01",
      monthlyContribution: 0,
      priority: "high",
      category: "home",
    };
    const reply = answerQuestion("How much should I save for my home down payment?", makeCtx({ goals: [goal] }));
    expect(reply.title).toBe("Home down payment is already fully funded");
    expect(reply.answer).toBe("You've already set aside ₹55,000 against the ₹50,000 target.");
    expect(reply.computed.remaining).toBe(0);
  });

  it("projects the emergency fund completion date from the current contribution", () => {
    const reply = answerQuestion("How is my emergency fund doing?", makeCtx());
    expect(reply.intent).toBe("savings");
    expect(reply.title).toBe("Emergency fund: ₹76,840 to go");
    expect(reply.answer).toBe(
      "Your target is 6 months of essentials: ₹2,16,840. You have ₹1,40,000, leaving ₹76,840. At ₹2,000 a month, it's projected to complete around 2029-04-15.",
    );
    expect(reply.computed).toMatchObject({ target: 216_840, gap: 76_840 });
  });

  it("reports a fully funded emergency fund", () => {
    const reply = answerQuestion("How is my emergency fund doing?", makeCtx({ profile: demoProfile({ emergencyFund: 250_000 }) }));
    expect(reply.title).toBe("Emergency fund: fully funded");
    expect(reply.answer).toBe(
      "Your ₹2,50,000 emergency fund covers 6 months of essential expenses (₹36,140 a month). Keep it separate from spending.",
    );
    expect(reply.computed.gap).toBe(0);
  });

  it("asks for a monthly emergency contribution when none is set", () => {
    const reply = answerQuestion(
      "How is my emergency fund doing?",
      makeCtx({ profile: demoProfile({ monthlyEmergencyContribution: 0 }) }),
    );
    expect(reply.title).toContain("to go");
    expect(reply.answer).toContain("projected to complete around —");
    expect(reply.detailLines).toContain("Add a monthly emergency contribution on the Goals page to get a completion date.");
  });
});

describe("answerQuestion — flexible spending for the rest of the month", () => {
  it("spreads the remaining flexible budgets across the days left", () => {
    const reply = answerQuestion("How much can I spend this weekend?", makeCtx());
    expect(reply.intent).toBe("weekend_spend");
    expect(reply.title).toBe("₹9,211 is available across flexible budgets");
    expect(reply.computed).toEqual({ remaining: 9_211, daysLeft: 17, perDay: 542 });
    expect(reply.answer).toContain("With 17 days including today, that averages ₹542 a day if you want it to last.");
    expect(reply.detailLines.slice(0, 3)).toEqual([
      "Remaining · Clothing: ₹1,365",
      "Remaining · Travel: ₹1,287",
      "Remaining · Electronics: ₹1,260",
    ]);
    expect(reply.detailLines.join(" ")).toContain("your emergency fund are not included");
  });

  it("explains an overcommitted plan when the flexible pool is zero", () => {
    const reply = answerQuestion("How much can I spend this weekend?", makeCtx({ profile: demoProfile({ rent: 80_000 }) }));
    expect(reply.intent).toBe("weekend_spend");
    expect(reply.title).toBe("Nothing is cleared for flexible spending right now");
    expect(reply.answer).toContain("there's no safe-to-spend pool for extras");
    expect(reply.computed).toEqual({ remaining: 0, daysLeft: 17 });
  });
});

describe("answerQuestion — affordability", () => {
  const ctx = makeCtx();

  it("checks a category purchase against its remaining envelope and refuses an unaffordable phone", () => {
    const reply = answerQuestion("Can I afford a ₹20,000 phone?", ctx);
    expect(reply.intent).toBe("affordability");
    expect(reply.title).toBe("Not from this month's electronics budget");
    expect(reply.answer).toBe(
      "₹20,000 is ₹18,740 more than the ₹1,260 remaining in your electronics budget this month. ORBIT won't call it affordable by dipping into savings or your emergency fund. You could add it to a savings goal or rebalance unspent flexible budgets.",
    );
    expect(reply.computed).toEqual({
      amount: 20_000,
      category: "electronics",
      remainingBefore: 1_260,
      affordable: 0,
      shortfall: 18_740,
      remainingAfter: 0,
    });
    expect(reply.href).toEqual({ label: "Browse within budget", url: "/shopping?category=electronics" });
    expect(reply.detailLines.join(" ")).toContain("Emergency fund (₹1,40,000) is never treated as spendable.");
  });

  it("confirms a purchase that fits the category's remaining budget", () => {
    const reply = answerQuestion("Can I afford a ₹899 tee?", ctx);
    expect(reply.intent).toBe("affordability");
    expect(reply.title).toBe("Yes — ₹899 fits your clothing budget");
    expect(reply.answer).toBe(
      "₹899 fits inside the ₹1,365 you have left for clothing this month. After the purchase you'd have ₹466 left in that envelope.",
    );
    expect(reply.computed).toMatchObject({
      amount: 899,
      category: "clothing",
      remainingBefore: 1_365,
      affordable: 1,
      shortfall: 0,
      remainingAfter: 466,
    });
    expect(reply.href).toEqual({ label: "Browse within budget", url: "/shopping?category=clothing" });
  });

  it("reports the exact shortfall for a category overspend", () => {
    const reply = answerQuestion("Can I afford a ₹1,500 kurta?", ctx);
    expect(reply.title).toBe("Not from this month's clothing budget");
    expect(reply.answer).toContain("₹1,500 is ₹135 more than the ₹1,365 remaining in your clothing budget this month");
    expect(reply.computed.shortfall).toBe(135);
    expect(reply.computed.remainingAfter).toBe(0);
  });

  it("falls back to the total unspent flexible pool when no category is named", () => {
    const fits = answerQuestion("Can I afford ₹5,000?", ctx);
    expect(fits.title).toBe("Yes — ₹5,000 fits your remaining flexible budgets");
    expect(fits.answer).toContain("fits inside the ₹9,211 still unspent across your flexible categories this month, leaving ₹4,211.");
    expect(fits.computed).toEqual({ amount: 5_000, remainingTotal: 9_211, fits: 1, shortfall: 0 });

    const tooMuch = answerQuestion("Can I afford ₹50,000?", ctx);
    expect(tooMuch.title).toBe("Not without changing your plan");
    expect(tooMuch.answer).toBe(
      "₹50,000 is more than the ₹9,211 still available across all flexible categories this month. ORBIT won't count your emergency fund, savings or safety buffer as spending money.",
    );
    expect(tooMuch.computed).toEqual({ amount: 50_000, remainingTotal: 9_211, fits: 0, shortfall: 40_789 });
    expect(tooMuch.detailLines).toContain("Shortfall against flexible budgets: ₹40,789.");
  });

  it("asks for a price when no amount is given", () => {
    const reply = answerQuestion("Can I afford a new phone?", ctx);
    expect(reply.intent).toBe("affordability");
    expect(reply.title).toBe("What does it cost?");
    expect(reply.computed).toEqual({});
  });
});

describe("answerQuestion — overview", () => {
  it("summarises the protected plan and what is left to spend", () => {
    const reply = answerQuestion("Give me an overview of my finances", makeCtx());
    expect(reply.intent).toBe("overview");
    expect(reply.title).toBe("₹12,110 is cleared for flexible spending this month");
    expect(reply.answer).toBe(
      "From ₹65,000 reliable income, ₹36,140 covers essentials, ₹5,000 goes to EMIs, ₹9,750 is reserved for savings and ₹2,000 is your safety buffer. That leaves ₹12,110 for flexible lifestyle spending.",
    );
    expect(reply.computed).toEqual({
      income: 65_000,
      essentials: 36_140,
      debt: 5_000,
      savings: 9_750,
      buffer: 2_000,
      availableToSpend: 12_110,
    });
    expect(reply.detailLines).toContain("Essentials breakdown: housing ₹21,500, food ₹8,000, commute ₹2,640, other ₹4,000.");
    expect(reply.detailLines).toContain("Variable income of ₹5,000 is excluded as upside.");
  });

  it("explains overcommitment instead of suggesting spending", () => {
    const reply = answerQuestion("How am I doing financially?", makeCtx({ profile: demoProfile({ rent: 80_000 }) }));
    expect(reply.intent).toBe("overview");
    expect(reply.title).toBe("₹0 is cleared for flexible spending this month");
    expect(reply.answer).toContain("Commitments exceed income by ₹49,890 a month, so ORBIT isn't recommending purchases.");
  });
});
