import {
  BUDGET_CATEGORIES,
  BUDGET_CATEGORY_BY_KEY,
  type BudgetCategoryKey,
} from "@/lib/constants";
import { assessPurchase } from "@/lib/engine/affordability";
import { calculateEmergencyFund, analyzeGoal } from "@/lib/engine/goals";
import { simulateIncomeChange } from "@/lib/engine/finance";
import type {
  BudgetAllocationView,
  FinancialProfile,
  FinancialSummary,
  Goal,
} from "@/lib/engine/types";
import type { PriceRecommendation } from "@/lib/intelligence/recommendation";
import { formatINR, formatPercent, roundRupee } from "@/lib/format";

export interface AssistantTransaction {
  category: string;
  description: string;
  amount: number;
  bucket: "essential" | "lifestyle" | "savings" | "income";
  source?: string;
}

export interface AssistantProduct {
  id: string;
  name: string;
  brand: string;
  category: string;
  categoryLabel: string;
  budgetCategory: BudgetCategoryKey;
  currentPrice: number;
  totalCost: number;
  recommendation: PriceRecommendation;
  budgetRemaining: number;
}

export interface AssistantContext {
  userName: string;
  profile: FinancialProfile;
  summary: FinancialSummary;
  allocation: BudgetAllocationView;
  goals: Goal[];
  currentTransactions: AssistantTransaction[];
  previousTransactions: AssistantTransaction[];
  currentMonthKey: string;
  previousMonthKey: string;
  products: AssistantProduct[];
  now?: Date;
}

export interface AssistantReply {
  intent: string;
  title: string;
  answer: string;
  detailLines: string[];
  href: { label: string; url: string } | null;
  disclaimer: string | null;
  computed: Record<string, number | string>;
}

const DEFAULT_DISCLAIMER =
  "Calculated from your ORBIT plan and recorded data. No AI model is inventing figures — answers come from the calculation engine. Demo prices are simulated.";

const STOP_WORDS = new Set([
  "should", "before", "purchasing", "purchase", "buy", "buying", "wait", "waiting", "this", "that", "the", "for", "with", "from", "have", "what", "which", "when", "where", "about", "much", "many", "there", "their", "them", "then", "than", "into", "over", "under", "does", "will", "would", "could", "can", "afford", "increase", "decrease", "budget", "more", "less", "save", "saving", "savings", "month", "monthly", "money", "spend", "spending", "expense", "expenses", "my", "me", "is", "are", "am", "if", "by", "to", "of", "in", "on", "a", "an", "and", "or", "i", "do", "it", "be", "after", "now", "new", "product", "plan",
]);

const CATEGORY_KEYWORDS: { pattern: RegExp; key: BudgetCategoryKey }[] = [
  { pattern: /\b(clothing|clothes|apparel|shirt|t-shirt|tee|kurta|jacket|jeans|fashion)\b/, key: "clothing" },
  { pattern: /\b(footwear|shoes|sneakers|loafers|sandals|slides|boots)\b/, key: "footwear" },
  { pattern: /\b(electronics|gadgets?|phones?|smartphones?|laptops?|headphones?|earbuds?|smartwatch(es)?|power bank|audio|tech)\b/, key: "electronics" },
  { pattern: /\b(grooming|beauty|skincare|perfume|fragrance|trimmer|cosmetics?|serum)\b/, key: "grooming" },
  { pattern: /\b(dining|eating out|restaurants?|food delivery|swiggy|zomato|takeaway)\b/, key: "dining" },
  { pattern: /\b(entertainment|movies?|streaming|subscriptions?|concerts?|events?)\b/, key: "entertainment" },
  { pattern: /\b(travel|trips?|holidays?|vacations?|flights?|luggage|backpack)\b/, key: "travel" },
  { pattern: /\b(home|furniture|appliances?|decor|décor|kitchen|kettle|lamp|cushions?)\b/, key: "home" },
  { pattern: /\b(fitness|gym|workouts?|sports?|yoga|dumbbells?)\b/, key: "fitness" },
  { pattern: /\b(misc|miscellaneous|lifestyle)\b/, key: "misc" },
];

/** Parses Indian-style amounts: ₹20,000 · 20k · 1.5 lakh · 2 crore. */
export function parseAmount(text: string): number | null {
  const match = text.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|crores?|cr)?\b/i);
  if (!match) return null;
  const base = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;
  const unit = (match[2] ?? "").toLowerCase();
  const multiplier =
    unit === "k" || unit === "thousand"
      ? 1_000
      : unit.startsWith("lakh") || unit.startsWith("lac")
        ? 100_000
        : unit.startsWith("cr") || unit.startsWith("crore")
          ? 10_000_000
          : 1;
  return Math.round(base * multiplier);
}

function formatPctChange(part: number, whole: number): string {
  if (whole <= 0) return "—";
  return formatPercent(((part - whole) / whole) * 100, { decimals: 1, signed: true });
}

function spendingCategoryLabel(category: string): string {
  const mapping: Record<string, string> = {
    rent: "Rent",
    utilities: "Utilities",
    groceries: "Groceries",
    commute: "Commute",
    debt: "EMIs",
    other_essential: "Other essentials",
  };
  return mapping[category] ?? BUDGET_CATEGORY_BY_KEY[category as BudgetCategoryKey]?.label ?? category;
}

function categoryFromText(text: string): BudgetCategoryKey | null {
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.pattern.test(text)) return entry.key;
  }
  return null;
}

function reply(input: Omit<AssistantReply, "disclaimer"> & { disclaimer?: string | null }): AssistantReply {
  return { ...input, disclaimer: input.disclaimer === undefined ? DEFAULT_DISCLAIMER : input.disclaimer };
}

function helpReply(): AssistantReply {
  return reply({
    intent: "help",
    title: "I can turn your ORBIT plan into a straight answer",
    answer:
      "Ask me about affordability, your flexible budgets, savings goals, month-on-month spending or whether a specific demo product is worth buying now. I always calculate from your plan before answering.",
    detailLines: [
      "“Can I afford a ₹20,000 phone?”",
      "“How much should I save every month for a holiday?”",
      "“Can I increase my clothing budget by ₹500?”",
      "“Which expenses increased this month?”",
      "“Should I wait before buying the Auralis headphones?”",
      "“What if my salary increases by ₹10,000?”",
      "“How much can I spend this weekend?”",
    ],
    href: null,
    computed: {},
  });
}

// ── Intent: income change ────────────────────────────────────────────────────
function incomeChangeReply(text: string, ctx: AssistantContext): AssistantReply {
  const amount = parseAmount(text);
  if (amount === null || amount <= 0) {
    return reply({
      intent: "income_change",
      title: "Tell me the salary change amount",
      answer:
        "Share the monthly take-home increase — for example, “What if my salary increases by ₹10,000?” — and I'll re-run your plan with the same expenses, goals and buffer.",
      detailLines: [],
      href: { label: "Open My Money", url: "/money" },
      computed: {},
    });
  }
  const targetMatch = text.match(/(?:increase[sd]?|rise[s]?|goes? up|jump[s]?|hike[s]?|raise[sd]?|to|becomes?)\s*(?:to|becomes?)?\s*(?:₹|rs\.?|inr)?\s*[\d,.]+\s*(?:k|thousand|lakhs?|lacs?|cr|crores?)?/i);
  const upTo = /(?:to|becomes?|reaches?)\s*(?:₹|rs\.?|inr)?\s*[\d,.]+\s*(?:k|thousand|lakhs?|lacs?|cr|crores?)?/i.test(text);
  const current = ctx.profile.monthlyTakeHome;
  let delta: number;
  if (upTo || /increase[sd]?\s+to|rise[s]?\s+to|becomes?\s+/.test(text)) {
    delta = amount - current;
    targetMatch;
  } else {
    delta = amount;
  }
  if (delta <= 0) {
    return reply({
      intent: "income_change",
      title: "That isn't an increase",
      answer: `Your current monthly take-home is ${formatINR(current)}. Give me an amount above that — or phrase it as “increases by ₹10,000” — and I'll simulate it.`,
      detailLines: [],
      href: null,
      computed: { currentTakeHome: current },
    });
  }
  const whatIf = simulateIncomeChange(ctx.profile, ctx.goals, { takeHomeDelta: delta });
  const deltaSavings = whatIf.deltaSavingsTarget;
  return reply({
    intent: "income_change",
    title: `If take-home rises by ${formatINR(delta)}`,
    answer: whatIf.message,
    detailLines: [
      `Reliable monthly income: ${formatINR(whatIf.baseline.income.reliable)} → ${formatINR(whatIf.summary.income.reliable)}.`,
      `Essentials, EMIs and safety buffer are unchanged.`,
      deltaSavings > 0
        ? `Savings target rises by ${formatINR(deltaSavings)} because it is set as a percentage of income (${ctx.profile.savingsValue}%).`
        : "Savings target is unchanged because it is set as a fixed amount and already covers your goal commitments.",
      `Safe-to-spend: ${formatINR(whatIf.baseline.availableToSpend)} → ${formatINR(whatIf.summary.availableToSpend)} (${whatIf.deltaSafeToSpend >= 0 ? "+" : "−"}${formatINR(Math.abs(whatIf.deltaSafeToSpend))}).`,
      `This is a simulation only — your saved plan has not been changed.`,
    ],
    href: { label: "Edit income in My Money", url: "/money" },
    computed: {
      delta,
      newIncome: whatIf.summary.income.reliable,
      newSafeToSpend: whatIf.summary.availableToSpend,
      deltaSafeToSpend: whatIf.deltaSafeToSpend,
      deltaSavings: deltaSavings,
    },
  });
}

// ── Intent: category budget increase ─────────────────────────────────────────
function budgetIncreaseReply(text: string, ctx: AssistantContext): AssistantReply {
  const categoryKey = categoryFromText(text);
  const amount = parseAmount(text);
  const allocation = ctx.allocation;

  if (!categoryKey) {
    const unallocated = allocation.unallocated;
    const movable = unallocated + allocation.categories.reduce((total, category) => total + category.remaining, 0);
    return reply({
      intent: "budget_increase",
      title: "Tell me which category you mean",
      answer: `Name a category — clothing, footwear, electronics, grooming, dining, entertainment, travel, home, fitness or miscellaneous — and an amount. Across all flexible envelopes, ${formatINR(movable)} is currently unspent and movable without touching savings.`,
      detailLines: [
        `Flexible pool: ${formatINR(allocation.pool)} · allocated ${formatINR(allocation.allocatedTotal)} · unallocated ${formatINR(unallocated)}.`,
      ],
      href: { label: "Adjust category budgets", url: "/money" },
      computed: { movable },
    });
  }

  const category = allocation.categories.find((item) => item.key === categoryKey)!;
  if (amount === null || amount <= 0) {
    return reply({
      intent: "budget_increase",
      title: `How much more for ${category.label}?`,
      answer: `${category.label} is currently allocated ${formatINR(category.allocated)}, with ${formatINR(category.spent)} spent and ${formatINR(category.remaining)} left. Tell me the extra amount — for example, “increase my ${category.label.toLowerCase()} budget by ₹500” — and I'll check what can move without touching savings.`,
      detailLines: [],
      href: { label: "Adjust category budgets", url: "/money" },
      computed: { currentAllocation: category.allocated, remaining: category.remaining },
    });
  }

  const otherRemaining = allocation.categories
    .filter((item) => item.key !== category.key)
    .reduce((total, item) => total + item.remaining, 0);
  const movable = allocation.unallocated + otherRemaining;
  const canIncrease = amount <= movable && allocation.pool > 0;

  if (!canIncrease) {
    return reply({
      intent: "budget_increase",
      title:
        allocation.pool <= 0
          ? "There's no flexible pool to increase right now"
          : `Only ${formatINR(movable)} can move without touching savings`,
      answer:
        allocation.pool <= 0
          ? `Your commitments currently use all of your reliable income, so ${category.label} can't be increased without changing essentials, EMIs, savings or your buffer.`
          : `Increasing ${category.label} by ${formatINR(amount)} exceeds the ${formatINR(movable)} that is still unspent in your other flexible envelopes and unallocated pool. Raising it by ${formatINR(movable)} or less would leave savings, EMIs and essentials untouched; anything beyond that would need a lower savings target or buffer.`,
      detailLines: [
        `${category.label} allocation: ${formatINR(category.allocated)}.`,
        `Unallocated pool: ${formatINR(allocation.unallocated)}.`,
        `Unspent in other flexible categories: ${formatINR(otherRemaining)}.`,
        `Planned savings stays at ${formatINR(ctx.summary.savings.plannedSavings)}.`,
      ],
      href: { label: "Rebalance in My Money", url: "/money" },
      computed: { movable, requested: amount, currentAllocation: category.allocated, plannedSavings: ctx.summary.savings.plannedSavings },
    });
  }

  return reply({
    intent: "budget_increase",
    title: `Yes — ${category.label} can go up by ${formatINR(amount)}`,
    answer: `You can raise ${category.label} from ${formatINR(category.allocated)} to ${formatINR(category.allocated + amount)} by moving unspent money from other flexible envelopes and/or your unallocated pool. Your savings target of ${formatINR(ctx.summary.savings.plannedSavings)}, EMIs, essentials and safety buffer stay untouched.`,
    detailLines: [
      `Movable without touching savings: ${formatINR(movable)} (${formatINR(allocation.unallocated)} unallocated + ${formatINR(otherRemaining)} unspent elsewhere).`,
      `After the move, ${formatINR(Math.max(0, movable - amount))} remains unspent and movable across the rest of your flexible plan.`,
      `Nothing changes until you save the new allocation in My Money.`,
    ],
    href: { label: "Rebalance category budgets", url: "/money" },
    computed: {
      requested: amount,
      currentAllocation: category.allocated,
      newAllocation: category.allocated + amount,
      movable,
      plannedSavings: ctx.summary.savings.plannedSavings,
    },
  });
}

// ── Intent: affordability ────────────────────────────────────────────────────
function affordabilityReply(text: string, ctx: AssistantContext): AssistantReply {
  const amount = parseAmount(text);
  if (amount === null || amount <= 0) {
    return reply({
      intent: "affordability",
      title: "What does it cost?",
      answer:
        "Tell me the total price — for example, “Can I afford a ₹20,000 phone?” — and I'll check it against your remaining flexible budgets. I never count your emergency fund as spendable.",
      detailLines: [],
      href: null,
      computed: {},
    });
  }

  const categoryKey = categoryFromText(text);
  const allocation = ctx.allocation;

  if (categoryKey) {
    const category = allocation.categories.find((item) => item.key === categoryKey)!;
    const assessment = assessPurchase({
      totalCost: amount,
      categoryAllocated: category.allocated,
      categorySpent: category.spent,
      categoryLabel: category.label,
    });
    const title = assessment.affordable
      ? `Yes — ${formatINR(amount)} fits your ${category.label.toLowerCase()} budget`
      : `Not from this month's ${category.label.toLowerCase()} budget`;
    const answer = assessment.affordable
      ? `${formatINR(amount)} fits inside the ${formatINR(category.remaining)} you have left for ${category.label.toLowerCase()} this month. After the purchase you'd have ${formatINR(assessment.categoryRemainingAfter)} left in that envelope.`
      : `${formatINR(amount)} is ${formatINR(assessment.shortfall)} more than the ${formatINR(category.remaining)} remaining in your ${category.label.toLowerCase()} budget this month. ORBIT won't call it affordable by dipping into savings or your emergency fund. You could add it to a savings goal or rebalance unspent flexible budgets.`;
    return reply({
      intent: "affordability",
      title,
      answer,
      detailLines: [
        `Monthly flexible pool: ${formatINR(allocation.pool)}.`,
        `${category.label} allocation: ${formatINR(category.allocated)}; recorded spending ${formatINR(category.spent)}; remaining ${formatINR(category.remaining)}.`,
        assessment.affordable
          ? `Remaining after purchase: ${formatINR(assessment.categoryRemainingAfter)}.`
          : `Shortfall against this category: ${formatINR(assessment.shortfall)}.`,
        `Savings of ${formatINR(ctx.summary.savings.plannedSavings)} and the ${formatINR(ctx.summary.safetyBuffer)} buffer stay protected.`,
        `Emergency fund (${formatINR(ctx.profile.emergencyFund)}) is never treated as spendable.`,
      ],
      href: {
        label: category.key === "electronics" || category.key === "footwear" || category.key === "clothing" ? "Browse within budget" : "Open My Money",
        url: ["electronics", "footwear", "clothing", "grooming", "travel", "home", "fitness", "misc"].includes(category.key)
          ? `/shopping?category=${category.key}`
          : "/money",
      },
      computed: {
        amount,
        category: category.key,
        remainingBefore: category.remaining,
        affordable: assessment.affordable ? 1 : 0,
        shortfall: assessment.shortfall,
        remainingAfter: assessment.categoryRemainingAfter,
      },
    });
  }

  // No category identified — test against the total unspent flexible pool
  const remainingTotal = allocation.remainingTotal;
  const fits = amount <= remainingTotal && allocation.pool > 0;
  return reply({
    intent: "affordability",
    title: fits ? `Yes — ${formatINR(amount)} fits your remaining flexible budgets` : `Not without changing your plan`,
    answer: fits
      ? `${formatINR(amount)} fits inside the ${formatINR(remainingTotal)} still unspent across your flexible categories this month, leaving ${formatINR(remainingTotal - amount)}. Tell me the category (phone, clothing, travel…) if you want the stricter category check.`
      : `${formatINR(amount)} is more than the ${formatINR(remainingTotal)} still available across all flexible categories this month. ORBIT won't count your emergency fund, savings or safety buffer as spending money.`,
    detailLines: [
      `Flexible pool: ${formatINR(allocation.pool)}; spent so far ${formatINR(allocation.spentTotal)}; remaining across categories ${formatINR(remainingTotal)}.`,
      `Savings of ${formatINR(ctx.summary.savings.plannedSavings)} and safety buffer of ${formatINR(ctx.summary.safetyBuffer)} are already protected.`,
      ...(fits ? [] : [`Shortfall against flexible budgets: ${formatINR(amount - remainingTotal)}.`]),
    ],
    href: { label: "See flexible budgets", url: "/money" },
    computed: { amount, remainingTotal, fits: fits ? 1 : 0, shortfall: Math.max(0, amount - remainingTotal) },
  });
}

// ── Intent: which expenses increased ─────────────────────────────────────────
function expenseChangeReply(ctx: AssistantContext): AssistantReply {
  const aggregate = (transactions: AssistantTransaction[]) => {
    const totals = new Map<string, number>();
    for (const txn of transactions) {
      if (txn.bucket === "savings" || txn.bucket === "income") continue;
      totals.set(txn.category, (totals.get(txn.category) ?? 0) + txn.amount);
    }
    return totals;
  };
  const current = aggregate(ctx.currentTransactions);
  const previous = aggregate(ctx.previousTransactions);
  if (previous.size === 0) {
    return reply({
      intent: "expense_change",
      title: "No previous month to compare yet",
      answer:
        "There are no recorded expenses for last month, so I can't make an honest month-on-month comparison. Once you have two months of data, ask again.",
      detailLines: [`Expenses recorded so far this month: ${formatINR(ctx.currentTransactions.filter((t) => t.bucket !== "savings").reduce((sum, t) => sum + t.amount, 0))}.`],
      href: { label: "Open monthly review", url: "/review" },
      computed: {},
    });
  }
  const keys = new Set([...current.keys(), ...previous.keys()]);
  const rows = Array.from(keys)
    .map((key) => ({ key, current: current.get(key) ?? 0, previous: previous.get(key) ?? 0 }))
    .map((row) => ({ ...row, diff: row.current - row.previous }))
    .filter((row) => row.diff !== 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

  const increases = rows.filter((row) => row.diff > 0);
  const decreases = rows.filter((row) => row.diff < 0);

  const detailLines = rows.slice(0, 7).map((row) => {
    const label = spendingCategoryLabel(row.key);
    const direction = row.diff > 0 ? "up" : "down";
    const note = row.diff > 0 ? "already higher than all of last month" : "lower so far this month than last month";
    return `${label}: ${direction} ${formatINR(Math.abs(row.diff))} (${formatINR(row.current)} so far vs ${formatINR(row.previous)} last month) — ${note}${row.previous > 0 ? `, ${formatPctChange(row.current, row.previous)}` : ""}.`;
  });

  let answer: string;
  if (increases.length === 0 && decreases.length === 0) {
    answer = "No category has changed compared with last month so far.";
  } else if (increases.length === 0) {
    answer = `Nothing is higher than last month so far. The biggest reduction is ${spendingCategoryLabel(rows[0].key)} at ${formatINR(Math.abs(rows[0].diff))} lower.`;
  } else {
    const top = increases[0];
    answer = `${spendingCategoryLabel(top.key)} is the biggest increase: ${formatINR(top.diff)} higher than last month, with ${formatINR(top.current)} recorded so far this month versus ${formatINR(top.previous)} in the whole of last month.`;
    if (decreases.length > 0) {
      answer += ` The biggest reduction is ${spendingCategoryLabel(decreases[0].key)}, down ${formatINR(Math.abs(decreases[0].diff))}.`;
    }
  }

  return reply({
    intent: "expense_change",
    title: increases.length > 0 ? `${increases.length} spending categor${increases.length === 1 ? "y is" : "ies are"} running higher` : "No spending category is running higher",
    answer,
    detailLines,
    href: { label: "Open monthly review", url: "/review" },
    computed: Object.fromEntries(rows.slice(0, 5).map((row) => [row.key, row.diff])),
  });
}

// ── Intent: product buy/wait ─────────────────────────────────────────────────
function findProduct(text: string, products: AssistantProduct[]): AssistantProduct | null {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
  if (tokens.length === 0) return null;
  let best: { product: AssistantProduct; score: number } | null = null;
  for (const product of products) {
    const nameTokens = product.name.toLowerCase().split(/\s+/);
    const brand = product.brand.toLowerCase();
    const haystack = [product.name, product.brand, product.categoryLabel, product.category].join(" ").toLowerCase();
    let score = 0;
    for (const token of tokens) {
      const stem = token.replace(/s$/, "");
      if (nameTokens.some((word) => word === token || word.replace(/s$/, "") === stem) || haystack.includes(stem)) {
        score += 1;
      }
      if (brand.includes(token) || token === brand) score += 3;
    }
    // A category-only match should not beat a specific product name.
    if (score > 0 && (!best || score > best.score)) best = { product, score };
  }
  // A single generic word ("phone", "sneakers", "laptop") only identifies a
  // category, not a listing. Buy-or-wait calls need a name or brand (score ≥ 2).
  return best && best.score >= 2 ? best.product : null;
}

function productReply(product: AssistantProduct | null, ctx: AssistantContext): AssistantReply {
  if (!product) {
    return reply({
      intent: "product_timing",
      title: "I couldn't match that to a product in the demo catalogue",
      answer:
        "I only give buy-or-wait calls for a specific listing with recorded price history. Open Smart Shopping, search for the item and ask me using its name — or check the price recommendation on the product page.",
      detailLines: [
        `Right now I can see ${ctx.products.length} demo products across audio, phones, laptops, fashion, home, fitness and travel.`,
      ],
      href: { label: "Browse Smart Shopping", url: "/shopping" },
      computed: {},
    });
  }
  const rec = product.recommendation;
  const actionTitles: Record<string, string> = {
    BUY_NOW: `Buy now looks reasonable for ${product.name}`,
    WAIT: `Wait before buying ${product.name}`,
    TRACK_PRICE: `Track ${product.name} rather than rushing in`,
    INSUFFICIENT_DATA: `Not enough price history for ${product.name}`,
  };
  return reply({
    intent: "product_timing",
    title: actionTitles[rec.action] ?? `Price view for ${product.name}`,
    answer: `${rec.label.toUpperCase()} · ${rec.summary}`,
    detailLines: [
      ...rec.reasons.slice(0, 4),
      `Best demo offer right now: ${formatINR(product.totalCost)} total including delivery. Remaining ${BUDGET_CATEGORY_BY_KEY[product.budgetCategory].label.toLowerCase()} budget: ${formatINR(product.budgetRemaining)}.`,
      `Confidence: ${rec.confidenceLabel} · based on ${rec.observations} observations over ${rec.windowDays} days · last updated ${new Date(rec.lastUpdated).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.`,
    ],
    href: { label: "See price history and set an alert", url: `/shopping/${product.id}` },
    disclaimer:
      "Price observations are simulated demo data (DEMO DATA — NOT A LIVE RETAILER OFFER). The call is rule-based and never promises a future price.",
    computed: {
      productId: product.id,
      action: rec.action,
      currentPrice: rec.currentPrice,
      median: rec.median,
      lowest: rec.lowest,
      bestTotalCost: product.totalCost,
      budgetRemaining: product.budgetRemaining,
    },
  });
}

// ── Intent: holiday / goal savings ───────────────────────────────────────────
function monthsFromText(text: string): number | null {
  const monthMatch = text.match(/(\d+(?:\.\d+)?)\s*months?/);
  if (monthMatch) return Math.max(1, Math.round(Number(monthMatch[1])));
  const yearMatch = text.match(/(\d+(?:\.\d+)?)\s*(years?|yrs?)/);
  if (yearMatch) return Math.max(1, Math.round(Number(yearMatch[1]) * 12));
  if (/\b(a|one|next)\s+year\b/.test(text)) return 12;
  if (/\bhalf a year\b/.test(text)) return 6;
  return null;
}

function savingsReply(text: string, ctx: AssistantContext): AssistantReply {
  const now = ctx.now ?? new Date();
  const emergencyMatch = /\bemergency\b/.test(text);
  if (emergencyMatch) {
    const plan = calculateEmergencyFund({
      current: ctx.profile.emergencyFund,
      essentialMonthly: ctx.summary.essentials.total,
      targetMonths: ctx.profile.emergencyTargetMonths,
      monthlyContribution: ctx.profile.monthlyEmergencyContribution,
      now,
    });
    return reply({
      intent: "savings",
      title: `Emergency fund: ${plan.gap === 0 ? "fully funded" : `${formatINR(plan.gap)} to go`}`,
      answer:
        plan.gap === 0
          ? `Your ${formatINR(plan.current)} emergency fund covers ${plan.targetMonths} months of essential expenses (${formatINR(plan.essentialMonthly)} a month). Keep it separate from spending.`
          : `Your target is ${plan.targetMonths} months of essentials: ${formatINR(plan.target)}. You have ${formatINR(plan.current)}, leaving ${formatINR(plan.gap)}. At ${formatINR(plan.monthlyContribution)} a month, it's projected to complete around ${plan.completionDate ?? "—"}.`,
      detailLines: [
        `Essential monthly expenses used: ${formatINR(plan.essentialMonthly)}.`,
        `Progress: ${formatPercent(plan.progressPct, { decimals: 1 })}.`,
        ...(plan.monthlyContribution === 0 ? ["Add a monthly emergency contribution on the Goals page to get a completion date."] : []),
      ],
      href: { label: "Open Goals & Savings", url: "/goals" },
      computed: { target: plan.target, gap: plan.gap, progressPct: plan.progressPct },
    });
  }

  const category = categoryFromText(text);
  const amount = parseAmount(text);
  const months = monthsFromText(text);
  const lower = text.toLowerCase();
  const matchedGoal =
    ctx.goals.find((goal) => {
      const words = goal.name.toLowerCase().split(/\s+/).filter((word) => word.length >= 4);
      return words.some((word) => lower.includes(word));
    }) ??
    (category || /\b(holiday|trip|vacation|travel)\b/.test(lower)
      ? ctx.goals.find((goal) => goal.category === category || (/\b(holiday|trip|vacation|travel)\b/.test(lower) && goal.category === "travel"))
      : undefined);

  // Explicit ad-hoc scenario: target amount + months given in the question
  if (amount !== null && amount > 0 && months !== null) {
    const monthly = Math.ceil(amount / months);
    const goalNote = matchedGoal ? ` Your existing goal “${matchedGoal.name}” already has ${formatINR(matchedGoal.currentAmount)} set aside.` : "";
    return reply({
      intent: "savings",
      title: `${formatINR(monthly)} a month for ${months} month${months === 1 ? "" : "s"}`,
      answer: `To reach ${formatINR(amount)} in ${months} month${months === 1 ? "" : "s"}, you'd need to set aside ${formatINR(monthly)} a month (${formatINR(amount)} ÷ ${months}), assuming no growth or inflation.${goalNote}`,
      detailLines: [
        `That works out to ${formatINR(monthly * months)} contributed in total.`,
        `For comparison, your current plan already reserves ${formatINR(ctx.summary.savings.plannedSavings)} a month for all savings goals together.`,
        matchedGoal
          ? `Your “${matchedGoal.name}” goal needs ${formatINR(Math.max(0, matchedGoal.targetAmount - matchedGoal.currentAmount))} more to reach ${formatINR(matchedGoal.targetAmount)}.`
          : "Create a goal to have ORBIT track this contribution and project a completion date.",
        "This is a savings calculation, not an investment or return projection.",
      ],
      href: { label: "Plan it in Goals & Savings", url: "/goals" },
      computed: { amount, months, monthly },
    });
  }

  if (matchedGoal) {
    const plan = analyzeGoal(matchedGoal, now);
    const remaining = plan.remaining;
    return reply({
      intent: "savings",
      title:
        plan.status === "achieved"
          ? `${matchedGoal.name} is already fully funded`
          : plan.requiredMonthly !== null
            ? `${formatINR(plan.requiredMonthly)} a month keeps “${matchedGoal.name}” on schedule`
            : `“${matchedGoal.name}” needs a monthly plan`,
      answer:
        plan.status === "achieved"
          ? `You've already set aside ${formatINR(plan.currentAmount)} against the ${formatINR(plan.targetAmount)} target.`
          : plan.status === "behind"
            ? `“${matchedGoal.name}” still needs ${formatINR(remaining)}. To hit ${formatINR(plan.targetAmount)} by ${matchedGoal.targetDate}, save ${formatINR(plan.requiredMonthly ?? remaining)} a month. You're currently contributing ${formatINR(plan.monthlyContribution)}, so that's ${formatINR(plan.contributionGap)} more each month.`
            : `“${matchedGoal.name}” still needs ${formatINR(remaining)} for its ${formatINR(plan.targetAmount)} target. ${plan.requiredMonthly !== null ? `Saving ${formatINR(plan.requiredMonthly)} a month meets the ${matchedGoal.targetDate ?? "target"}.` : plan.note} ${plan.monthsToFinish !== null ? `At ${formatINR(plan.monthlyContribution)} a month it finishes in about ${plan.monthsToFinish} months (around ${plan.projectedDate}).` : ""}`,
      detailLines: [
        `Saved so far: ${formatINR(plan.currentAmount)} (${formatPercent(plan.progressPct, { decimals: 1 })}).`,
        plan.targetDate ? `Target date: ${plan.targetDate}${plan.monthsLeft !== null ? ` · ${plan.monthsLeft} month${plan.monthsLeft === 1 ? "" : "s"} left` : ""}.` : "No target date set — a monthly contribution still builds a projected finish date.",
        `Current monthly contribution: ${formatINR(plan.monthlyContribution)}.`,
        "Assumes contributions are made monthly with no investment growth or inflation.",
      ],
      href: { label: "Open Goals & Savings", url: "/goals" },
      computed: {
        remaining,
        requiredMonthly: plan.requiredMonthly ?? 0,
        contributionGap: plan.contributionGap,
        progressPct: plan.progressPct,
      },
    });
  }

  // General guidance — never invent a target amount
  return reply({
    intent: "savings",
    title: "Give me a target amount and timeline",
    answer:
      "I can work out a monthly saving amount, but I won't guess what your holiday costs. Tell me something like “How much should I save every month for a ₹60,000 holiday in 8 months?” — or pick an existing goal and I'll use its numbers.",
    detailLines: [
      "Formula: monthly saving = amount still needed ÷ months remaining.",
      `Your current plan reserves ${formatINR(ctx.summary.savings.plannedSavings)} a month across all savings.`,
      ctx.goals.length > 0
        ? `Existing goals: ${ctx.goals.map((goal) => `${goal.name} (${formatINR(Math.max(0, goal.targetAmount - goal.currentAmount))} to go)`).join(" · ")}.`
        : "You don't have any savings goals yet.",
    ],
    href: { label: "Create or review goals", url: "/goals" },
    computed: {},
  });
}

// ── Intent: weekend / rest-of-month spend ────────────────────────────────────
function weekendReply(ctx: AssistantContext): AssistantReply {
  const allocation = ctx.allocation;
  const remaining = allocation.remainingTotal;
  const now = ctx.now ?? new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, lastDay - now.getDate() + 1);
  const top = [...allocation.categories]
    .filter((category) => category.remaining > 0)
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 3)
    .map((category) => `${category.label}: ${formatINR(category.remaining)}`);

  if (remaining <= 0) {
    return reply({
      intent: "weekend_spend",
      title: "Nothing is cleared for flexible spending right now",
      answer:
        allocation.pool <= 0
          ? "Your essentials, EMIs, savings and buffer currently use all of your reliable income, so there's no safe-to-spend pool for extras. Don't pull it from your emergency fund or savings."
          : "Your flexible budgets for this month are fully used or exceeded. Any extra spending would need to come from another category you trim, not from savings or your emergency fund.",
      detailLines: [
        `Flexible pool: ${formatINR(allocation.pool)}; recorded lifestyle spending: ${formatINR(allocation.spentTotal)}.`,
        `Protected: planned savings ${formatINR(ctx.summary.savings.plannedSavings)}, buffer ${formatINR(ctx.summary.safetyBuffer)}.`,
      ],
      href: { label: "Review flexible budgets", url: "/money" },
      computed: { remaining: 0, daysLeft },
    });
  }

  return reply({
    intent: "weekend_spend",
    title: `${formatINR(remaining)} is available across flexible budgets`,
    answer: `You can spend up to ${formatINR(remaining)} in total from your flexible envelopes for the rest of this month — that's the money left after essentials, EMIs, savings and your buffer are protected. With ${daysLeft} day${daysLeft === 1 ? "" : "s"} including today, that averages ${formatINR(roundRupee(remaining / daysLeft))} a day if you want it to last.`,
    detailLines: [
      ...top.map((line) => `Remaining · ${line}`),
      `Already spent from flexible budgets this month: ${formatINR(allocation.spentTotal)} of ${formatINR(allocation.allocatedTotal)}.`,
      `Savings of ${formatINR(ctx.summary.savings.plannedSavings)}, safety buffer of ${formatINR(ctx.summary.safetyBuffer)} and your emergency fund are not included.`,
      "Keeping a little back for the rest of the month is sensible; this is a ceiling, not a target.",
    ],
    href: { label: "See category budgets", url: "/money" },
    computed: { remaining, daysLeft, perDay: roundRupee(remaining / daysLeft) },
  });
}

// ── Intent: overview ─────────────────────────────────────────────────────────
function overviewReply(ctx: AssistantContext): AssistantReply {
  const s = ctx.summary;
  return reply({
    intent: "overview",
    title: `${formatINR(s.availableToSpend)} is cleared for flexible spending this month`,
    answer:
      s.isOvercommitted
        ? `Your reliable income of ${formatINR(s.income.reliable)} doesn't cover essentials, EMIs, planned savings and buffer. Commitments exceed income by ${formatINR(s.shortfall)} a month, so ORBIT isn't recommending purchases.`
        : `From ${formatINR(s.income.reliable)} reliable income, ${formatINR(s.essentials.total)} covers essentials, ${formatINR(s.debt.total)} goes to EMIs, ${formatINR(s.savings.plannedSavings)} is reserved for savings and ${formatINR(s.safetyBuffer)} is your safety buffer. That leaves ${formatINR(s.availableToSpend)} for flexible lifestyle spending.`,
    detailLines: [
      `Essentials breakdown: housing ${formatINR(s.essentials.housing)}, food ${formatINR(s.essentials.food)}, commute ${formatINR(s.essentials.commute)}, other ${formatINR(s.essentials.protection + s.essentials.other)}.`,
      `Savings target: ${formatINR(s.savings.targetFromInput)} from your input; goal + emergency commitments total ${formatINR(s.savings.commitmentsTotal)}; reserved ${formatINR(s.savings.plannedSavings)}.`,
      `Lifestyle spending recorded so far this month: ${formatINR(ctx.allocation.spentTotal)}; ${formatINR(ctx.allocation.remainingTotal)} remains across category envelopes.`,
      ...(s.income.variable > 0 ? [`Variable income of ${formatINR(s.income.variable)} is excluded as upside.`] : []),
    ],
    href: { label: "Open dashboard", url: "/dashboard" },
    computed: { income: s.income.reliable, essentials: s.essentials.total, debt: s.debt.total, savings: s.savings.plannedSavings, buffer: s.safetyBuffer, availableToSpend: s.availableToSpend },
  });
}

/**
 * Deterministic assistant router. Every numeric answer is produced by the
 * financial engine or price-intelligence modules, never by a language model.
 */
export function answerQuestion(question: string, ctx: AssistantContext): AssistantReply {
  const text = question.trim();
  const lower = text.toLowerCase();
  if (!text) return helpReply();

  if (/^(hi|hello|hey|namaste)\b/.test(lower) || /\b(what can you do|how can you help|help me|what do you know)\b/.test(lower)) {
    return helpReply();
  }

  // Income simulation
  if (
    (/\b(salary|take-home|take home|income|pay)\b/.test(lower) &&
      /\b(increase[sd]?|hike[sd]?|raise[sd]?|rise[s]?|rises|go up|goes up|jump[s]?|what if|if my)\b/.test(lower)) &&
    !/\b(budget|spending|expense|expenses|rent|emi)\b/.test(lower)
  ) {
    return incomeChangeReply(lower, ctx);
  }

  // Budget increase
  if (
    /\b(increase|raise|bump|grow|more)\b/.test(lower) &&
    /\b(budget|allocation|limit)\b/.test(lower) &&
    !/\b(afford|buy|purchase|save for)\b/.test(lower)
  ) {
    return budgetIncreaseReply(lower, ctx);
  }
  if (/\b(increase|raise|bump)\b/.test(lower) && categoryFromText(lower) && /\bby\b/.test(lower) && !/\b(afford|buy|purchase)\b/.test(lower)) {
    return budgetIncreaseReply(lower, ctx);
  }

  // Which expenses increased
  if (
    /\b(which|what)\b.*\b(expense|expenses|spending|spend|costs?)\b.*\b(increase[sd]?|higher|up|change[sd]?|rise|rose)\b/.test(lower) ||
    /\b(expense|expenses|spending|spent)\b.*\b(increase[sd]?|higher|rose|went up)\b/.test(lower) ||
    /\bwhat (got|has got) more expensive\b/.test(lower)
  ) {
    return expenseChangeReply(ctx);
  }

  // Product timing / should I wait
  if (
    /\b(wait|worth buying|worth it|buy now|should i buy|good time to buy|good deal|price (drop|fall)|track this)\b/.test(lower)
  ) {
    const hasExplicitAmount = /₹|rs\.?|inr|\d+\s*(k|thousand|lakh)/i.test(text) && /\bafford\b/.test(lower) === false;
    const product = findProduct(lower, ctx.products);
    if (product || (!hasExplicitAmount && !/\bafford\b/.test(lower))) {
      return productReply(product, ctx);
    }
  }

  // Savings / goal / holiday
  if (
    /\b(emergency fund|emergency savings)\b/.test(lower) ||
    /\b(how much|what should i|how should i|need to|should i)\b.*\b(save|saving|savings|set aside|put away|contribute|contribution)\b/.test(lower) ||
    /\b(save|saving|savings|set aside|put away)\b.*\b(month|monthly|holiday|trip|goal|phone|laptop|car|bike|house|home|wedding|education|vacation|for)\b/.test(lower)
  ) {
    const affordabilityCheck = /\bafford\b/.test(lower) && /\b(holiday|trip|vacation|laptop|phone)\b/.test(lower) && !/\b(save|saving|month|monthly)\b/.test(lower);
    if (!affordabilityCheck) return savingsReply(lower, ctx);
  }

  // General flexible spending (weekend / rest of month)
  if (
    /\b(weekend|this week|rest of (the )?month|how much can i spend|how much can i spend this)\b/.test(lower) ||
    (/\bhow much\b.*\b(spend|use)\b/.test(lower) && !/\b(budget|category|save|saving)\b/.test(lower) && !/\b(salary|income)\b/.test(lower))
  ) {
    return weekendReply(ctx);
  }

  // Affordability
  if (
    /\b(afford|can i buy|should i buy|buy a|buy an|buy this|buy the|purchase a|purchase an|purchase this|go for a)\b/.test(lower) ||
    (/\bafford\b/.test(lower) && parseAmount(lower) !== null)
  ) {
    return affordabilityReply(lower, ctx);
  }

  // Overview fallback for broad "how am I doing" questions
  if (/\b(overview|financial picture|how am i doing|summary|safe to spend|where.*money go|money going|month look like|my finances)\b/.test(lower)) {
    return overviewReply(ctx);
  }

  // If an amount is present without a clearer intent, treat it as affordability
  if (/\b(can i|should i|is it okay|is it ok|do i have enough)\b/.test(lower) && parseAmount(lower) !== null) {
    return affordabilityReply(lower, ctx);
  }

  return reply({
    intent: "fallback",
    title: "I didn't quite catch what you want to check",
    answer:
      "I can answer questions about affordability, flexible category budgets, savings goals, month-on-month spending, weekend spending and buy-or-wait calls on demo products. Try one of the prompts below.",
    detailLines: helpReply().detailLines,
    href: null,
    computed: {},
  });
}

export const ASSISTANT_STARTERS = [
  "Can I afford a ₹20,000 phone?",
  "How much can I spend this weekend?",
  "Can I increase my clothing budget by ₹500?",
  "Which expenses increased this month?",
  "Should I wait before buying the Auralis Halo headphones?",
  "How much should I save every month for a holiday?",
  "What if my salary increases by ₹10,000?",
];

export const ALLOCATION_CATEGORIES = BUDGET_CATEGORIES;
