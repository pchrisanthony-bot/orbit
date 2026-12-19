import { z } from "zod";
import { BUDGET_CATEGORY_KEYS, PRODUCT_CATEGORIES } from "@/lib/constants";

export const money = z.number().finite().min(0, "Amount cannot be negative").max(1_000_000_000, "Amount is too large");
export const nullableMoney = money.nullable();

function isValidDateKey(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return false;
  // Reject calendar rollovers such as 2026-02-30 becoming 2 March.
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date")
  .refine(isValidDateKey, "Enter a valid date");

const budgetCategory = z.enum(BUDGET_CATEGORY_KEYS as [string, ...string[]]);
const productCategory = z.enum(PRODUCT_CATEGORIES.map((category) => category.key) as [string, ...string[]]);

// ── Auth ───────────────────────────────────────────────────────────────────

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name (at least 2 characters)").max(60, "Name is too long"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(160),
  password: z
    .string()
    .min(8, "Use at least 8 characters for your password")
    .max(72, "Password is too long")
    .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), "Include at least one letter and one number"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password").max(200),
});

// ── Profile ────────────────────────────────────────────────────────────────

const transportModes = ["metro", "public_transport", "bus", "bike", "car", "cab", "walk", "wfh", "mixed"] as const;

export const commuteSchema = z.object({
  mode: z.enum(transportModes),
  officeDays: z.number().int().min(0).max(31),
  dailyCost: money,
  monthlyPass: money,
  dailyDistance: money,
  mileage: money,
  fuelPrice: money,
  parking: money,
  tolls: money,
  maintenance: money,
  averageDailyFare: money,
  otherMonthly: money,
});

export const financialProfileSchema = z.object({
  monthlyTakeHome: money,
  annualCtc: money,
  additionalIncome: money,
  variableIncome: money,
  incomeType: z.enum(["fixed", "variable", "mixed"]),
  salaryDate: z.union([z.number().int().min(1).max(31), z.null()]),
  employmentType: z.string().trim().max(40),

  housingType: z.enum(["with_family", "rented", "owned"]),
  rent: money,
  maintenance: money,
  electricity: money,
  water: money,
  internet: money,
  householdContribution: money,
  propertyCommitments: money,

  groceries: money,
  officeMeals: money,
  otherFood: money,
  eatingOut: money,
  foodDelivery: money,

  transportMode: z.enum(transportModes),
  commute: commuteSchema,
  commuteMonthlyOverride: nullableMoney,

  homeLoanEmi: money,
  personalLoanEmi: money,
  vehicleLoanEmi: money,
  educationLoanEmi: money,
  creditCardPayment: money,
  otherDebtEmi: money,
  insurance: money,
  otherEssential: money,

  clothing: money,
  shopping: money,
  grooming: money,
  entertainment: money,
  subscriptions: money,
  fitness: money,
  hobbies: money,
  travel: money,
  otherLifestyle: money,

  savingsAccount: money,
  emergencyFund: money,
  fixedDeposits: money,
  investments: money,
  monthlyEmergencyContribution: money,

  preference: z.enum(["saver", "balanced", "lifestyle"]),
  savingsMode: z.enum(["percent", "amount"]),
  savingsValue: money,
  emergencyTargetMonths: z.union([z.literal(3), z.literal(6), z.literal(12)]),
  safetyBuffer: money,
  travelImportance: z.number().int().min(1).max(5),
  bigPurchasePlanned: z.boolean(),
  riskComfort: z.enum(["low", "medium", "high", "unsure"]),
});

export const profileUpdateSchema = z.object({
  profile: financialProfileSchema,
  complete: z.boolean().optional(),
});

// ── Allocation ─────────────────────────────────────────────────────────────

export const allocationSchema = z.object({
  weights: z.record(z.string(), z.number().finite().min(0).max(1_000_000)),
});

// ── Goals ──────────────────────────────────────────────────────────────────

export const goalCreateSchema = z.object({
  name: z.string().trim().min(2, "Give the goal a name").max(80, "Goal name is too long"),
  targetAmount: money.refine((value) => value > 0, "Target amount must be more than zero"),
  currentAmount: money.optional().default(0),
  targetDate: dateKey.nullable().optional(),
  monthlyContribution: money.optional().default(0),
  priority: z.enum(["high", "medium", "low"]).optional().default("medium"),
  category: z
    .enum(["travel", "electronics", "home", "education", "vehicle", "emergency", "gadget", "other"])
    .optional()
    .default("other"),
});

export const goalUpdateSchema = z.object({
  name: z.string().trim().min(2, "Give the goal a name").max(80, "Goal name is too long").optional(),
  targetAmount: money.refine((value) => value > 0, "Target amount must be more than zero").optional(),
  currentAmount: money.optional(),
  targetDate: dateKey.nullable().optional(),
  monthlyContribution: money.optional(),
  priority: z.enum(["high", "medium", "low"]).optional(),
  category: z
    .enum(["travel", "electronics", "home", "education", "vehicle", "emergency", "gadget", "other"])
    .optional(),
});

export const goalContributionSchema = z.object({
  amount: money.refine((value) => value > 0, "Enter an amount above zero"),
});

// ── Transactions ───────────────────────────────────────────────────────────

export const transactionCreateSchema = z.object({
  category: budgetCategory,
  description: z.string().trim().min(2, "Add a short description").max(90, "Description is too long"),
  amount: money.refine((value) => value > 0, "Enter an amount above zero"),
  occurredOn: dateKey.optional(),
});

const statementCategory = z.enum([
  ...(BUDGET_CATEGORY_KEYS as [string, ...string[]]),
  "rent",
  "utilities",
  "groceries",
  "commute",
  "debt",
  "other_essential",
  "savings",
  "income",
]);

export const statementImportSchema = z.object({
  items: z
    .array(
      z.object({
        category: statementCategory,
        description: z.string().trim().min(2, "Description is required").max(90),
        amount: money.refine((value) => value > 0, "Amount must be above zero"),
        bucket: z.enum(["essential", "lifestyle", "savings", "income"]),
        occurredOn: dateKey,
        source: z.enum(["statement_import", "cash_estimate"]).default("statement_import"),
      }),
    )
    .min(1, "Select at least one transaction or cash estimate line to import")
    .max(250, "Import up to 250 entries at once"),
});

// ── Wishlist / alerts / purchases ───────────────────────────────────────────

export const wishlistCreateSchema = z.object({
  productId: z.string().trim().min(1).max(120),
  listingId: z.string().trim().min(1).max(160).nullable().optional(),
  targetPrice: money.nullable().optional(),
  priority: z.enum(["high", "medium", "low"]).optional().default("medium"),
  desiredDate: dateKey.nullable().optional(),
  savedAmount: money.optional().default(0),
});

export const wishlistUpdateSchema = z.object({
  targetPrice: money.nullable().optional(),
  priority: z.enum(["high", "medium", "low"]).optional(),
  desiredDate: dateKey.nullable().optional(),
  savedAmount: money.optional(),
  listingId: z.string().trim().min(1).max(160).nullable().optional(),
});

export const wishlistConvertSchema = z.object({
  monthlyContribution: money.optional(),
});

export const alertCreateSchema = z.object({
  productId: z.string().trim().min(1).max(120),
  listingId: z.string().trim().min(1).max(160),
  targetPrice: money.refine((value) => value > 0, "Set a target price above zero"),
});

export const alertUpdateSchema = z.object({
  isActive: z.boolean().optional(),
  targetPrice: money.refine((value) => value > 0, "Set a target price above zero").optional(),
});

export const purchaseSchema = z.object({
  productId: z.string().trim().min(1).max(120),
  listingId: z.string().trim().min(1).max(160),
});

// ── Settings ────────────────────────────────────────────────────────────────

export const notificationPreferencesSchema = z.object({
  priceAlerts: z.boolean(),
  goalUpdates: z.boolean(),
  monthlyReview: z.boolean(),
  emailAlerts: z.boolean(),
});

export const shoppingPreferencesSchema = z.object({
  categories: z.array(productCategory).max(30),
  brands: z.array(z.string().trim().min(1).max(40)).max(40),
  retailers: z.array(z.string().trim().min(1).max(40)).max(20),
  colors: z.array(z.string().trim().min(1).max(30)).max(20),
  sizes: z.record(z.string(), z.string().trim().max(12)),
  gender: z.enum(["any", "men", "women", "unisex"]),
  minPrice: nullableMoney,
  maxPrice: nullableMoney,
  minRating: z.number().finite().min(0).max(5).nullable(),
  condition: z.enum(["any", "new", "refurbished"]),
});

export const accountUpdateSchema = z.object({
  name: z.string().trim().min(2, "Enter your name (at least 2 characters)").max(60, "Name is too long"),
});

export const assistantSchema = z.object({
  question: z.string().trim().min(1, "Type a question first").max(500, "Keep the question under 500 characters"),
});

// ── Quick commerce (zero-cost private & open-data tracking) ─────────────────

const pincodeOptional = z
  .string()
  .nullable()
  .optional()
  .transform((val) => {
    if (typeof val !== "string") return null;
    const cleaned = val.trim();
    return cleaned === "" ? null : cleaned;
  })
  .refine((val) => val === null || /^[1-9]\d{5}$/.test(val), "Enter a valid 6-digit Indian pincode");

export const qcItemCreateSchema = z.object({
  name: z.string().trim().min(2, "Enter a product name (at least 2 characters)").max(140),
  brand: z.string().trim().max(80).default(""),
  barcode: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || /^[A-Za-z0-9]{4,32}$/.test(v), "Barcode must be 4–32 alphanumeric characters"),
  netQuantity: z.string().trim().max(40).default(""),
  category: z.string().trim().max(60).default("Groceries"),
  imageUrl: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || /^https:\/\/.+/i.test(v), "Image URL must use HTTPS"),
  sourceType: z.enum(["manual", "screenshot_ocr", "open_food_facts"]).default("manual"),
  sourceAttribution: z.string().trim().max(160).optional(),
});

export const qcObservationCreateSchema = z.object({
  itemId: z.string().trim().min(1).optional(),
  productName: z.string().trim().min(2, "Enter a product name").max(140).optional(),
  brand: z.string().trim().max(80).optional(),
  barcode: z.string().trim().max(32).nullable().optional(),
  retailer: z.string().trim().min(2, "Select or enter a platform").max(60),
  variant: z.string().trim().max(60).default(""),
  pincode: pincodeOptional,
  listedPrice: z.number().finite().positive("Price must be greater than zero").max(500_000),
  mrp: z.number().finite().positive().max(500_000).nullable().optional(),
  discountText: z.string().trim().max(60).nullable().optional(),
  observedAt: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(new Date(val).getTime()), "Enter a valid observation timestamp")
    .optional(),
  captureMethod: z.enum(["screenshot_ocr", "manual", "open_prices_historical"]),
  verificationStatus: z
    .enum(["user_verified_screenshot", "ocr_unverified", "user_reported", "community_open_data"])
    .optional(),
  sourceLabel: z.string().trim().max(140).optional(),
  sourceUrl: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null))
    .refine((v) => v === null || /^https:\/\/.+/i.test(v), "Source URL must use HTTPS"),
  hasScreenshot: z.boolean().optional(),
  ocrRawText: z.string().max(4000).nullable().optional(),
});

export const qcAlertCreateSchema = z.object({
  itemId: z.string().trim().min(1, "Select a product to watch"),
  targetPrice: z.number().finite().positive("Target price must be greater than zero").max(500_000),
  pincode: pincodeOptional,
  preferredRetailer: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null)),
  recheckIntervalHours: z.number().int().min(1).max(720).default(72),
});

export const qcAlertPatchSchema = z.object({
  targetPrice: z.number().finite().positive().max(500_000).optional(),
  pincode: pincodeOptional.optional(),
  preferredRetailer: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (typeof v === "string" && v.trim() ? v.trim() : null)),
  recheckIntervalHours: z.number().int().min(1).max(720).optional(),
  isActive: z.boolean().optional(),
});
