import { DEMO_PRODUCTS, DEMO_PRODUCT_BY_ID, type DemoProductSeed } from "@/lib/demo/catalog";
import { DEMO_RETAILER_BY_ID, type DemoRetailerId } from "@/lib/constants";
import type { PriceHistoryPoint } from "@/lib/intelligence/price";
import {
  demoListingId,
  generateDemoPriceHistory,
  simulateNextDemoPrice,
} from "./demo-pricing";
import type {
  ProviderCapabilities,
  ProviderOffer,
  ProviderPrice,
  ProviderTrend,
  ShoppingProvider,
} from "./types";

function findListing(listingId: string): { product: DemoProductSeed; offer: ProviderOffer } | null {
  for (const product of DEMO_PRODUCTS) {
    for (const listing of product.listings) {
      const id = demoListingId(product.id, listing.retailerId);
      if (id === listingId) {
        const retailer = DEMO_RETAILER_BY_ID[listing.retailerId as DemoRetailerId];
        return {
          product,
          offer: {
            externalId: id,
            retailerId: listing.retailerId,
            retailerName: retailer.name,
            price: listing.price,
            mrp: product.mrp,
            shippingCost: listing.shippingCost,
            deliveryDays: listing.deliveryDays,
            availability: listing.availability,
            pricingProfile: listing.pricingProfile,
          },
        };
      }
    }
  }
  return null;
}

/**
 * Demonstration shopping provider backed by the fictional ORBIT catalogue.
 * No external network calls are made and no real retailer prices are claimed.
 */
export class DemoShoppingProvider implements ShoppingProvider {
  readonly id = "demo";
  readonly displayName = "ORBIT Demo Feed";
  readonly isDemo = true;
  readonly capabilities: ProviderCapabilities = {
    search: true,
    productDetails: true,
    offers: true,
    priceHistory: true,
    priceTracking: true,
    trends: true,
    live: false,
  };

  async searchProducts(query: string): Promise<DemoProductSeed[]> {
    const needle = query.trim().toLowerCase();
    if (!needle) return DEMO_PRODUCTS;
    return DEMO_PRODUCTS.filter((product) =>
      [product.name, product.brand, product.category, product.description, ...product.tags]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }

  async getProductDetails(productId: string): Promise<DemoProductSeed | null> {
    return DEMO_PRODUCT_BY_ID[productId] ?? null;
  }

  async getProductPrice(listingId: string): Promise<ProviderPrice | null> {
    const found = findListing(listingId);
    if (!found) return null;
    return {
      externalId: listingId,
      price: found.offer.price,
      availability: found.offer.availability,
      observedAt: new Date().toISOString(),
    };
  }

  async getAvailableOffers(productId: string): Promise<ProviderOffer[]> {
    const product = DEMO_PRODUCT_BY_ID[productId];
    if (!product) return [];
    return product.listings.map((listing) => {
      const retailer = DEMO_RETAILER_BY_ID[listing.retailerId as DemoRetailerId];
      return {
        externalId: demoListingId(product.id, listing.retailerId),
        retailerId: listing.retailerId,
        retailerName: retailer.name,
        price: listing.price,
        mrp: product.mrp,
        shippingCost: listing.shippingCost,
        deliveryDays: listing.deliveryDays,
        availability: listing.availability,
        pricingProfile: listing.pricingProfile,
      };
    });
  }

  async getProductAvailability(listingId: string): Promise<"in_stock" | "out_of_stock" | "unknown"> {
    return findListing(listingId)?.offer.availability ?? "unknown";
  }

  async getPriceHistory(listingId: string, days = 180): Promise<PriceHistoryPoint[]> {
    const found = findListing(listingId);
    if (!found) return [];
    return generateDemoPriceHistory({
      listingId,
      currentPrice: found.offer.price,
      mrp: found.offer.mrp,
      pricingProfile: found.offer.pricingProfile,
      days,
    });
  }

  async subscribeToPriceTracking(listingId: string): Promise<{ supported: boolean; subscriptionId: string | null }> {
    const found = findListing(listingId);
    return found ? { supported: true, subscriptionId: `demo-track-${listingId}` } : { supported: false, subscriptionId: null };
  }

  async getCategoryTrends(category?: string): Promise<ProviderTrend[]> {
    const products = category ? DEMO_PRODUCTS.filter((product) => product.budgetCategory === category) : DEMO_PRODUCTS;
    const groups = new Map<string, { total: number; change: number; count: number; note: string }>();
    for (const product of products) {
      const existing = groups.get(product.trendCategory) ?? { total: 0, change: 0, count: 0, note: product.trendNote };
      existing.total += product.trendScore;
      existing.change += product.trendChangePct;
      existing.count += 1;
      groups.set(product.trendCategory, existing);
    }
    return Array.from(groups.entries()).map(([trendCategory, group]) => {
      const score = Math.round(group.total / group.count);
      const changePct = Math.round((group.change / group.count) * 10) / 10;
      return {
        category: trendCategory,
        trendScore: score,
        changePct,
        label: changePct > 3 ? "Rising" : changePct < 0 ? "Cooling" : "Steady",
        note: group.note,
      };
    });
  }

  /**
   * Demo-only operation used by the simulated refresh endpoint. A real adapter
   * would fetch the next observation from its approved feed instead.
   */
  simulateNextPrice(params: { listingId: string; currentPrice: number; medianPrice: number; mrp: number; step: number }): number {
    return simulateNextDemoPrice(params);
  }
}

export const demoProvider = new DemoShoppingProvider();
