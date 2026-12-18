import type { PriceStats, PriceHistoryPoint } from "@/lib/intelligence/price";
import type { PriceRecommendation } from "@/lib/intelligence/recommendation";
import type { ProductCategoryKey, BudgetCategoryKey } from "@/lib/constants";

export type ProductCondition = "new" | "refurbished";
export type TrendLabel = "Rising" | "Steady" | "Cooling";

export interface TrendSignal {
  score: number;
  changePct: number;
  label: TrendLabel;
  category: string;
  note: string;
  simulated: true;
}

export interface ShoppingPreferences {
  categories: string[];
  brands: string[];
  retailers: string[];
  colors: string[];
  sizes: Record<string, string>;
  gender: "any" | "men" | "women" | "unisex";
  minPrice: number | null;
  maxPrice: number | null;
  minRating: number | null;
  condition: "any" | "new" | "refurbished";
}

export const EMPTY_SHOPPING_PREFERENCES: ShoppingPreferences = {
  categories: [],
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

export interface ListingView {
  id: string;
  productId: string;
  retailerId: string;
  retailerName: string;
  retailerProductId: string;
  productUrl: string;
  price: number;
  mrp: number;
  discountPct: number;
  shippingCost: number;
  totalCost: number;
  deliveryDays: number;
  availability: "in_stock" | "out_of_stock";
  lastUpdated: string;
  dataSource: "demo";
  pricingProfile: "deal" | "fair" | "high";
  stats: Record<"30" | "90" | "180", PriceStats>;
  history?: PriceHistoryPoint[];
}

export interface RankingFactor {
  key: string;
  label: string;
  score: number;
  weight: number;
  weighted: number;
  detail: string;
}

export interface ProductRanking {
  score: number;
  factors: RankingFactor[];
  reasons: string[];
}

/** Product + listing data before user-specific budget and ranking enrichment. */
export interface CatalogProduct {
  id: string;
  name: string;
  brand: string;
  category: ProductCategoryKey;
  categoryLabel: string;
  budgetCategory: BudgetCategoryKey;
  budgetCategoryLabel: string;
  description: string;
  imageUrl: string;
  rating: number;
  reviewCount: number;
  attributes: Record<string, string>;
  colors: string[];
  tags: string[];
  gender: "men" | "women" | "unisex";
  condition: ProductCondition;
  dataSource: "demo";
  trend: TrendSignal;
  listings: ListingView[];
}

export interface ProductView {
  id: string;
  name: string;
  brand: string;
  category: ProductCategoryKey;
  categoryLabel: string;
  budgetCategory: BudgetCategoryKey;
  budgetCategoryLabel: string;
  description: string;
  imageUrl: string;
  rating: number;
  reviewCount: number;
  attributes: Record<string, string>;
  colors: string[];
  tags: string[];
  gender: "men" | "women" | "unisex";
  condition: ProductCondition;
  dataSource: "demo";
  trend: TrendSignal;
  listings: ListingView[];
  bestListing: ListingView;
  currentPrice: number;
  totalCost: number;
  recommendation: PriceRecommendation;
  budget: {
    category: BudgetCategoryKey;
    label: string;
    allocated: number;
    spent: number;
    remainingBefore: number;
    fits: boolean;
    shortfall: number;
    remainingAfter: number;
  };
  rank: ProductRanking;
  rankScore: number;
  wishlisted: boolean;
  wishlistId: string | null;
  savedAmount: number;
  wishlistPriority: "high" | "medium" | "low";
  wishlistDesiredDate: string | null;
  alertCount: number;
  targetPrice: number | null;
  suggestedTarget: number;
}
