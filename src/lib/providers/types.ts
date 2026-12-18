import type { PriceHistoryPoint } from "@/lib/intelligence/price";
import type { DemoProductSeed } from "@/lib/demo/catalog";

export interface ProviderCapabilities {
  search: boolean;
  productDetails: boolean;
  offers: boolean;
  priceHistory: boolean;
  priceTracking: boolean;
  trends: boolean;
  live: boolean;
}

export interface ProviderOffer {
  externalId: string;
  retailerId: string;
  retailerName: string;
  price: number;
  mrp: number;
  shippingCost: number;
  deliveryDays: number;
  availability: "in_stock" | "out_of_stock";
  pricingProfile: "deal" | "fair" | "high";
}

export interface ProviderTrend {
  category: string;
  trendScore: number;
  changePct: number;
  label: "Rising" | "Steady" | "Cooling";
  note: string;
}

export interface ProviderPrice {
  externalId: string;
  price: number;
  availability: "in_stock" | "out_of_stock";
  observedAt: string;
}

export class ProviderNotConfiguredError extends Error {
  readonly providerId: string;
  readonly code = "PROVIDER_NOT_CONFIGURED";
  constructor(providerId: string, reason: string) {
    super(reason);
    this.name = "ProviderNotConfiguredError";
    this.providerId = providerId;
  }
}

/**
 * Common retailer adapter contract. Every integration — demo or production —
 * implements this interface, keeping retailer-specific logic out of the UI
 * and business engines.
 */
export interface ShoppingProvider {
  readonly id: string;
  readonly displayName: string;
  readonly isDemo: boolean;
  readonly capabilities: ProviderCapabilities;
  searchProducts(query: string): Promise<DemoProductSeed[]>;
  getProductDetails(productId: string): Promise<DemoProductSeed | null>;
  getProductPrice(listingId: string): Promise<ProviderPrice | null>;
  getAvailableOffers(productId: string): Promise<ProviderOffer[]>;
  getProductAvailability(listingId: string): Promise<"in_stock" | "out_of_stock" | "unknown">;
  getPriceHistory(listingId: string, days?: number): Promise<PriceHistoryPoint[]>;
  subscribeToPriceTracking(listingId: string): Promise<{ supported: boolean; subscriptionId: string | null }>;
  getCategoryTrends(category?: string): Promise<ProviderTrend[]>;
}

export interface ProviderStatus {
  id: string;
  displayName: string;
  mode: "demo" | "live" | "not_configured";
  isDemo: boolean;
  label: string;
  detail: string;
  capabilities: ProviderCapabilities;
}
