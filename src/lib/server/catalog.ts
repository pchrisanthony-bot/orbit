import { getDb } from "@/lib/db/client";
import {
  BUDGET_CATEGORY_BY_KEY,
  PRODUCT_CATEGORY_BY_KEY,
  type BudgetCategoryKey,
  type ProductCategoryKey,
} from "@/lib/constants";
import type {
  CatalogProduct,
  ListingView,
  ProductView,
  ShoppingPreferences,
  TrendLabel,
  TrendSignal,
} from "@/lib/catalog/types";
import { EMPTY_SHOPPING_PREFERENCES } from "@/lib/catalog/types";
import {
  calculatePriceStats,
  sliceHistory,
  type PriceHistoryPoint,
  type PriceStats,
} from "@/lib/intelligence/price";
import { evaluatePriceRecommendation } from "@/lib/intelligence/recommendation";
import { rankProduct } from "@/lib/intelligence/ranking";
import { assessPurchase } from "@/lib/engine/affordability";
import { formatINR } from "@/lib/format";
import { getPlanContext, type PlanContext } from "./plan";
import { getShoppingPreferences } from "./preferences";
import { getAlertRows, getWishlistRows, type PriceAlertRow, type WishlistRow } from "./portfolio";

interface ProductRow {
  id: string;
  name: string;
  brand: string;
  category: string;
  budget_category: string;
  description: string;
  image_url: string;
  rating: number;
  review_count: number;
  attributes_json: string;
  colors_json: string;
  tags_json: string;
  gender: string;
  condition: string;
  mrp: number;
  trend_score: number;
  trend_change_pct: number;
  trend_label: string;
  trend_category: string;
  trend_note: string;
  data_source: string;
}

interface ListingRow {
  id: string;
  product_id: string;
  retailer_id: string;
  retailer_name: string;
  retailer_product_id: string;
  product_url: string;
  current_price: number;
  mrp: number;
  shipping_cost: number;
  delivery_days: number;
  availability: string;
  last_updated: string;
  data_source: string;
  pricing_profile: string;
}

interface HistoryRow {
  listing_id: string;
  recorded_price: number;
  availability: string;
  recorded_at: string;
  source: string;
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** Loads products, listings and price analytics (no user data). */
export function loadCatalog(options?: { productId?: string; includeHistory?: boolean }): CatalogProduct[] {
  const db = getDb();
  const includeHistory = options?.includeHistory ?? false;
  const productRows = (
    options?.productId
      ? db.prepare("SELECT * FROM products WHERE id = ?").all(options.productId)
      : db.prepare("SELECT * FROM products ORDER BY rowid ASC").all()
  ) as ProductRow[];
  if (productRows.length === 0) return [];

  const listingRows = db.prepare("SELECT * FROM retailer_listings ORDER BY rowid ASC").all() as ListingRow[];
  const historyRows = db
    .prepare("SELECT listing_id, recorded_price, availability, recorded_at, source FROM price_history ORDER BY recorded_at ASC")
    .all() as HistoryRow[];

  const historyByListing = new Map<string, PriceHistoryPoint[]>();
  for (const row of historyRows) {
    const list = historyByListing.get(row.listing_id) ?? [];
    list.push({
      date: row.recorded_at.slice(0, 10),
      recordedAt: row.recorded_at,
      price: Number(row.recorded_price),
      availability: row.availability,
      source: row.source,
    });
    historyByListing.set(row.listing_id, list);
  }
  const listingsByProduct = new Map<string, ListingRow[]>();
  for (const row of listingRows) {
    const list = listingsByProduct.get(row.product_id) ?? [];
    list.push(row);
    listingsByProduct.set(row.product_id, list);
  }

  const now = new Date();
  const catalog: CatalogProduct[] = [];
  for (const row of productRows) {
    const category = row.category as ProductCategoryKey;
    const budgetCategory = row.budget_category as BudgetCategoryKey;
    const categoryMeta = PRODUCT_CATEGORY_BY_KEY[category];
    const budgetMeta = BUDGET_CATEGORY_BY_KEY[budgetCategory];
    const productListings: ListingView[] = (listingsByProduct.get(row.id) ?? []).map((listing) => {
      const points = historyByListing.get(listing.id) ?? [];
      const stats: Record<"30" | "90" | "180", PriceStats> = {
        "30": calculatePriceStats(points, 30, now),
        "90": calculatePriceStats(points, 90, now),
        "180": calculatePriceStats(points, 180, now),
      };
      const currentPrice = Number(listing.current_price);
      const mrp = Number(listing.mrp);
      const shippingCost = Number(listing.shipping_cost);
      return {
        id: listing.id,
        productId: row.id,
        retailerId: listing.retailer_id,
        retailerName: listing.retailer_name,
        retailerProductId: listing.retailer_product_id,
        productUrl: listing.product_url,
        price: currentPrice,
        mrp,
        discountPct: mrp > currentPrice ? Math.round(((mrp - currentPrice) / mrp) * 100) : 0,
        shippingCost,
        totalCost: Math.round(currentPrice + shippingCost),
        deliveryDays: Number(listing.delivery_days),
        availability: listing.availability === "out_of_stock" ? "out_of_stock" : "in_stock",
        lastUpdated: listing.last_updated,
        dataSource: "demo",
        pricingProfile:
          listing.pricing_profile === "deal" || listing.pricing_profile === "high"
            ? listing.pricing_profile
            : "fair",
        stats,
        history: includeHistory ? sliceHistory(points, 180, now) : undefined,
      };
    });
    if (productListings.length === 0) continue;

    const trendLabel: TrendLabel =
      row.trend_label === "Rising" || row.trend_label === "Cooling" ? row.trend_label : "Steady";
    const trend: TrendSignal = {
      score: Number(row.trend_score),
      changePct: Number(row.trend_change_pct),
      label: trendLabel,
      category: row.trend_category,
      note: row.trend_note,
      simulated: true,
    };

    catalog.push({
      id: row.id,
      name: row.name,
      brand: row.brand,
      category,
      categoryLabel: categoryMeta?.label ?? category,
      budgetCategory,
      budgetCategoryLabel: budgetMeta?.label ?? budgetCategory,
      description: row.description,
      imageUrl: row.image_url,
      rating: Number(row.rating),
      reviewCount: Number(row.review_count),
      attributes: parseJson<Record<string, string>>(row.attributes_json, {}),
      colors: parseJson<string[]>(row.colors_json, []),
      tags: parseJson<string[]>(row.tags_json, []),
      gender: row.gender === "men" || row.gender === "women" ? row.gender : "unisex",
      condition: row.condition === "refurbished" ? "refurbished" : "new",
      dataSource: "demo",
      trend,
      listings: productListings,
    });
  }
  return catalog;
}

/** Picks the best offer: in-stock first, then lowest total cost, then fastest delivery. */
export function pickBestListing(listings: ListingView[]): ListingView {
  return [...listings].sort((a, b) => {
    const stock = Number(b.availability === "in_stock") - Number(a.availability === "in_stock");
    if (stock !== 0) return stock;
    if (a.totalCost !== b.totalCost) return a.totalCost - b.totalCost;
    if (a.deliveryDays !== b.deliveryDays) return a.deliveryDays - b.deliveryDays;
    return a.price - b.price;
  })[0];
}

function suggestTarget(listing: ListingView): number {
  const stats = listing.stats["90"];
  const current = listing.price;
  if (stats.hasData && stats.lowest > 0 && stats.lowest < current * 0.995) {
    return Math.max(1, Math.round(stats.lowest));
  }
  return Math.max(1, Math.round((current * 0.92) / 10) * 10 - 1);
}

function enrichProduct(
  base: CatalogProduct,
  context: PlanContext,
  preferences: ShoppingPreferences,
  wishlist: WishlistRow | undefined,
  alerts: PriceAlertRow[],
): ProductView {
  const bestListing = pickBestListing(base.listings);
  const stats90 = bestListing.stats["90"];
  const categoryBudget = context.allocation.categories.find((category) => category.key === base.budgetCategory);
  const allocated = categoryBudget?.allocated ?? 0;
  const spent = categoryBudget?.spent ?? 0;
  const remainingBefore = categoryBudget?.remaining ?? 0;
  const assessment = assessPurchase({
    totalCost: bestListing.totalCost,
    categoryAllocated: allocated,
    categorySpent: spent,
    categoryLabel: base.budgetCategoryLabel,
  });
  const fits = assessment.affordable;

  const rank = rankProduct({
    listingPrice: bestListing.price,
    totalCost: bestListing.totalCost,
    categoryRemaining: remainingBefore,
    categoryLabel: base.budgetCategoryLabel,
    rating: base.rating,
    reviewCount: base.reviewCount,
    stats: stats90,
    availability: bestListing.availability,
    deliveryDays: bestListing.deliveryDays,
    brand: base.brand,
    category: base.category,
    colors: base.colors,
    gender: base.gender,
    condition: base.condition,
    trendScore: base.trend.score,
    trendLabel: base.trend.label,
    trendCategory: base.trend.category,
    preference: preferences,
  });

  const activeAlerts = alerts.filter((alert) => alert.product_id === base.id && alert.is_active);
  const targetPrice = activeAlerts.length > 0 ? Math.min(...activeAlerts.map((alert) => Number(alert.target_price))) : wishlist?.target_price ?? null;

  const recommendation = evaluatePriceRecommendation({
    currentPrice: bestListing.price,
    stats: stats90,
    withinBudget: fits,
    budgetRemaining: remainingBefore,
    categoryLabel: base.budgetCategoryLabel,
    targetPrice,
    lastUpdated: bestListing.lastUpdated,
    dataSource: bestListing.dataSource,
  });

  return {
    ...base,
    listings: base.listings,
    bestListing,
    currentPrice: bestListing.price,
    totalCost: bestListing.totalCost,
    recommendation,
    budget: {
      category: base.budgetCategory,
      label: base.budgetCategoryLabel,
      allocated,
      spent,
      remainingBefore,
      fits,
      shortfall: assessment.shortfall,
      remainingAfter: assessment.categoryRemainingAfter,
    },
    rank,
    rankScore: rank.score,
    wishlisted: Boolean(wishlist),
    wishlistId: wishlist?.id ?? null,
    savedAmount: wishlist?.saved_amount ? Number(wishlist.saved_amount) : 0,
    wishlistPriority: wishlist?.priority ?? "medium",
    wishlistDesiredDate: wishlist?.desired_date ?? null,
    alertCount: activeAlerts.length,
    targetPrice: targetPrice === null || targetPrice === undefined ? null : Number(targetPrice),
    suggestedTarget: suggestTarget(bestListing),
  };
}

/**
 * Returns every catalogue product enriched with the user's budget fit,
 * preferences, price recommendation, wishlist and alert state.
 */
export function getProductViews(
  userId: string,
  options?: { productId?: string; includeHistory?: boolean },
): { products: ProductView[]; preferences: ShoppingPreferences; context: PlanContext | null } {
  const context = getPlanContext(userId);
  const preferences = getShoppingPreferences(userId);
  if (!context) return { products: [], preferences, context: null };
  const catalog = loadCatalog({ productId: options?.productId, includeHistory: options?.includeHistory });
  const wishlists = new Map(getWishlistRows(userId).map((row) => [row.product_id, row]));
  const alerts = getAlertRows(userId);
  const products = catalog.map((base) => enrichProduct(base, context, preferences, wishlists.get(base.id), alerts));
  return { products, preferences, context };
}

export function getProductView(
  userId: string,
  productId: string,
  options?: { includeHistory?: boolean },
): { product: ProductView | null; preferences: ShoppingPreferences; context: PlanContext | null } {
  const { products, preferences, context } = getProductViews(userId, {
    productId,
    includeHistory: options?.includeHistory ?? true,
  });
  return { product: products[0] ?? null, preferences, context };
}

/** Compact format helper used in ranking / detail UI copy. */
export function describeBudgetLine(product: ProductView): string {
  if (product.budget.fits) {
    return `${formatINR(product.totalCost)} fits your remaining ${product.budget.label.toLowerCase()} budget, leaving ${formatINR(product.budget.remainingAfter)}.`;
  }
  return `${formatINR(product.totalCost)} is ${formatINR(product.budget.shortfall)} above your remaining ${product.budget.label.toLowerCase()} budget of ${formatINR(product.budget.remainingBefore)}.`;
}

export { EMPTY_SHOPPING_PREFERENCES };
