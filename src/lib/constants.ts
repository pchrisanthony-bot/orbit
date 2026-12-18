export const APP_NAME = "ORBIT";
export const APP_TAGLINE = "Know what you can afford. Discover what is worth buying.";

export const DEMO_DISCLOSURE = "DEMO DATA — NOT A LIVE RETAILER OFFER";

export const BUDGET_CATEGORIES = [
  { key: "clothing", label: "Clothing", color: "#67E8F9", description: "Apparel and everyday style" },
  { key: "footwear", label: "Footwear", color: "#8B7CFF", description: "Sneakers, loafers and sandals" },
  { key: "electronics", label: "Electronics", color: "#39D5B5", description: "Audio, phones, laptops and wearables" },
  { key: "grooming", label: "Grooming", color: "#F5B942", description: "Grooming, beauty and personal care" },
  { key: "dining", label: "Dining", color: "#FF9E7A", description: "Eating out and food delivery" },
  { key: "entertainment", label: "Entertainment", color: "#C084FC", description: "Streaming, events and subscriptions" },
  { key: "travel", label: "Travel", color: "#5FB6FF", description: "Trips and travel accessories" },
  { key: "home", label: "Home & living", color: "#F472B6", description: "Appliances, furniture and décor" },
  { key: "fitness", label: "Fitness", color: "#4ADE80", description: "Gym, sports and activewear gear" },
  { key: "misc", label: "Miscellaneous", color: "#94A8C4", description: "Everything else that brings joy" },
] as const;

export type BudgetCategoryKey = (typeof BUDGET_CATEGORIES)[number]["key"];

export const BUDGET_CATEGORY_KEYS = BUDGET_CATEGORIES.map((c) => c.key) as BudgetCategoryKey[];

export const BUDGET_CATEGORY_BY_KEY = Object.fromEntries(
  BUDGET_CATEGORIES.map((category) => [category.key, category]),
) as Record<BudgetCategoryKey, (typeof BUDGET_CATEGORIES)[number]>;

export function isBudgetCategory(value: string): value is BudgetCategoryKey {
  return (BUDGET_CATEGORY_KEYS as string[]).includes(value);
}

export const PRODUCT_CATEGORIES = [
  { key: "clothing", label: "Clothing", budgetCategory: "clothing" },
  { key: "footwear", label: "Footwear", budgetCategory: "footwear" },
  { key: "audio", label: "Headphones & audio", budgetCategory: "electronics" },
  { key: "smartphones", label: "Smartphones", budgetCategory: "electronics" },
  { key: "laptops", label: "Laptops & accessories", budgetCategory: "electronics" },
  { key: "wearables", label: "Smartwatches & wearables", budgetCategory: "electronics" },
  { key: "grooming", label: "Grooming", budgetCategory: "grooming" },
  { key: "beauty", label: "Beauty & personal care", budgetCategory: "grooming" },
  { key: "appliances", label: "Home appliances", budgetCategory: "home" },
  { key: "furniture", label: "Furniture & décor", budgetCategory: "home" },
  { key: "sports", label: "Sports & fitness", budgetCategory: "fitness" },
  { key: "travel", label: "Travel accessories", budgetCategory: "travel" },
  { key: "lifestyle", label: "Lifestyle products", budgetCategory: "misc" },
] as const;

export type ProductCategoryKey = (typeof PRODUCT_CATEGORIES)[number]["key"];

export const PRODUCT_CATEGORY_BY_KEY = Object.fromEntries(
  PRODUCT_CATEGORIES.map((category) => [category.key, category]),
) as Record<ProductCategoryKey, (typeof PRODUCT_CATEGORIES)[number]>;

export const BUDGET_CATEGORY_FOR_PRODUCT = Object.fromEntries(
  PRODUCT_CATEGORIES.map((category) => [category.key, category.budgetCategory]),
) as Record<ProductCategoryKey, BudgetCategoryKey>;

export const DEMO_RETAILERS = [
  { id: "demokart", name: "DemoKart", color: "#67E8F9", note: "Simulated marketplace feed" },
  { id: "shopsphere", name: "ShopSphere Demo", color: "#8B7CFF", note: "Simulated marketplace feed" },
  { id: "styleloop", name: "StyleLoop Demo", color: "#F5B942", note: "Simulated fashion feed" },
  { id: "urbancart", name: "UrbanCart Demo", color: "#39D5B5", note: "Simulated home & lifestyle feed" },
] as const;

export type DemoRetailerId = (typeof DEMO_RETAILERS)[number]["id"];

export const DEMO_RETAILER_BY_ID = Object.fromEntries(
  DEMO_RETAILERS.map((retailer) => [retailer.id, retailer]),
) as Record<DemoRetailerId, (typeof DEMO_RETAILERS)[number]>;

export const TRANSPORT_MODES = [
  { value: "metro", label: "Metro", description: "Daily fare or monthly pass" },
  { value: "public_transport", label: "Public transport", description: "Bus, train or combined commute" },
  { value: "bus", label: "Office bus / shuttle", description: "Daily fare or monthly pass" },
  { value: "bike", label: "Bike / scooter", description: "Fuel, parking, tolls and upkeep" },
  { value: "car", label: "Car", description: "Fuel, parking, tolls and upkeep" },
  { value: "cab", label: "Cab / auto", description: "Average daily fare × office days" },
  { value: "walk", label: "Walk / cycle", description: "No regular commute cost" },
  { value: "wfh", label: "Work from home", description: "Occasional work-related travel" },
  { value: "mixed", label: "Mixed modes", description: "Combine modes into one monthly figure" },
] as const;

export const HOUSING_TYPES = [
  { value: "with_family", label: "Live with family", description: "No rent or maintenance" },
  { value: "rented", label: "Rented home", description: "Rent, maintenance and bills" },
  { value: "owned", label: "Owned home", description: "Maintenance and bills" },
] as const;

export const PREFERENCE_META = {
  saver: {
    label: "Saver",
    tagline: "Save first, spend deliberately",
    description: "Tilts your flexible budget toward lower-cost categories while preserving every rupee of your savings target.",
    color: "#39D5B5",
  },
  balanced: {
    label: "Balanced",
    tagline: "Enjoy today, protect tomorrow",
    description: "A steady split across lifestyle categories, shaped by how you already spend.",
    color: "#67E8F9",
  },
  lifestyle: {
    label: "Lifestyle-focused",
    tagline: "More room for what you love",
    description: "Leans your flexible budget toward dining, style and experiences — without touching your savings target or safety buffer.",
    color: "#8B7CFF",
  },
} as const;

export const NOTIFICATION_TYPES = {
  price_alert: "Price alert",
  goal: "Goal update",
  review: "Monthly review",
  system: "ORBIT",
  welcome: "Welcome",
} as const;

export const DEMO_ACCOUNT = {
  name: "Aarav Mehta",
  email: "demo@orbit.money",
} as const;
