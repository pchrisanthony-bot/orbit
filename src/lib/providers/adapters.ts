import type { DemoProductSeed } from "@/lib/demo/catalog";
import type { PriceHistoryPoint } from "@/lib/intelligence/price";
import {
  ProviderNotConfiguredError,
  type ProviderCapabilities,
  type ProviderOffer,
  type ProviderPrice,
  type ProviderTrend,
  type ShoppingProvider,
} from "./types";

const UNAVAILABLE_CAPABILITIES: ProviderCapabilities = {
  search: false,
  productDetails: false,
  offers: false,
  priceHistory: false,
  priceTracking: false,
  trends: false,
  live: false,
};

/**
 * Base class for real retailer adapters. It intentionally fails closed: until
 * approved credentials AND a commercial data-access agreement exist, every
 * method reports that the provider is not configured. Nothing is scraped and
 * no simulated data is ever returned through a live adapter.
 */
export abstract class UnavailableRetailerProvider implements ShoppingProvider {
  abstract readonly id: string;
  abstract readonly displayName: string;
  abstract readonly requiredAccess: string;
  readonly isDemo = false;
  readonly capabilities = UNAVAILABLE_CAPABILITIES;

  protected unavailable(): never {
    throw new ProviderNotConfiguredError(
      this.id,
      `${this.displayName} is not connected. Required: ${this.requiredAccess}. ORBIT never scrapes retailer websites.`,
    );
  }

  async searchProducts(_query: string): Promise<DemoProductSeed[]> {
    return this.unavailable();
  }
  async getProductDetails(_productId: string): Promise<DemoProductSeed | null> {
    return this.unavailable();
  }
  async getProductPrice(_listingId: string): Promise<ProviderPrice | null> {
    return this.unavailable();
  }
  async getAvailableOffers(_productId: string): Promise<ProviderOffer[]> {
    return this.unavailable();
  }
  async getProductAvailability(_listingId: string): Promise<"in_stock" | "out_of_stock" | "unknown"> {
    return this.unavailable();
  }
  async getPriceHistory(_listingId: string, _days?: number): Promise<PriceHistoryPoint[]> {
    return this.unavailable();
  }
  async subscribeToPriceTracking(_listingId: string): Promise<{ supported: boolean; subscriptionId: string | null }> {
    return this.unavailable();
  }
  async getCategoryTrends(_category?: string): Promise<ProviderTrend[]> {
    return this.unavailable();
  }
}

/**
 * Future production adapters. Each one carries its own credential check in a
 * real deployment; the MVP keeps them visibly disconnected so the product
 * never implies a live retailer integration exists.
 */
export class AmazonAdapter extends UnavailableRetailerProvider {
  readonly id = "amazon_in";
  readonly displayName = "Amazon India";
  readonly requiredAccess = "approved Product Advertising API / affiliate feed credentials";
  constructor(_config?: { apiKey?: string; apiSecret?: string }) {
    super();
  }
}

export class FlipkartAdapter extends UnavailableRetailerProvider {
  readonly id = "flipkart";
  readonly displayName = "Flipkart";
  readonly requiredAccess = "approved Flipkart affiliate API credentials";
  constructor(_config?: { apiKey?: string }) {
    super();
  }
}

export class MyntraAdapter extends UnavailableRetailerProvider {
  readonly id = "myntra";
  readonly displayName = "Myntra";
  readonly requiredAccess = "approved Myntra partner / affiliate feed access";
  constructor(_config?: { apiKey?: string }) {
    super();
  }
}

export class AjioAdapter extends UnavailableRetailerProvider {
  readonly id = "ajio";
  readonly displayName = "AJIO";
  readonly requiredAccess = "approved AJIO affiliate feed access";
  constructor(_config?: { apiKey?: string }) {
    super();
  }
}
