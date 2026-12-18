import type { OpenFoodFactsProduct, OpenPricesObservation } from "./types";

export const SMARTPRIX_GROCERY_URL = "https://www.smartprix.com/grocery";

export const OPEN_FOOD_FACTS_USER_AGENT = "ORBIT-Personal-Finance-MVP/1.0 (zero-cost-open-data; contact@orbit.money)";
export const OPEN_FOOD_FACTS_ATTRIBUTION = "Open Food Facts (ODbL) — open product metadata";
export const OPEN_PRICES_ATTRIBUTION = "Open Prices (ODbL / CC-BY-SA) — historical community observations";

const CACHE_TTL_MS = 10 * 60 * 1000;
const MIN_GAP_MS = 900;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const searchCache = new Map<string, CacheEntry<OpenFoodFactsProduct[]>>();
const barcodeCache = new Map<string, CacheEntry<OpenFoodFactsProduct | null>>();
const pricesCache = new Map<string, CacheEntry<OpenPricesObservation[]>>();
const lastRequestAt = new Map<string, number>();

export function buildSmartprixGroceryUrl(): string {
  return SMARTPRIX_GROCERY_URL;
}

export function clearExternalCaches(): void {
  searchCache.clear();
  barcodeCache.clear();
  pricesCache.clear();
  lastRequestAt.clear();
}

async function throttleProvider(provider: string): Promise<void> {
  const prev = lastRequestAt.get(provider) ?? 0;
  const elapsed = Date.now() - prev;
  if (elapsed < MIN_GAP_MS) {
    await new Promise((resolve) => setTimeout(resolve, MIN_GAP_MS - elapsed));
  }
  lastRequestAt.set(provider, Date.now());
}

function cleanCategory(tags: unknown): string {
  if (!Array.isArray(tags) || tags.length === 0) return "Groceries";
  const last = String(tags[tags.length - 1] ?? "").replace(/^en:/, "").replace(/-/g, " ").trim();
  if (!last) return "Groceries";
  return last[0].toUpperCase() + last.slice(1);
}

export function normalizeOpenFoodFactsProduct(raw: Record<string, unknown>): OpenFoodFactsProduct | null {
  const code = typeof raw.code === "string" ? raw.code.trim() : String(raw.code ?? "").trim();
  const name = typeof raw.product_name === "string" ? raw.product_name.trim() : "";
  if (!code || !name) return null;

  const brand = typeof raw.brands === "string" ? raw.brands.split(",")[0].trim() : "";
  const netQuantity = typeof raw.quantity === "string" ? raw.quantity.trim() : "";
  const imageCandidate =
    typeof raw.image_front_small_url === "string" && raw.image_front_small_url.startsWith("https://")
      ? raw.image_front_small_url
      : typeof raw.image_url === "string" && raw.image_url.startsWith("https://")
        ? raw.image_url
        : null;
  const productUrl =
    typeof raw.url === "string" && raw.url.startsWith("https://")
      ? raw.url
      : `https://world.openfoodfacts.org/product/${encodeURIComponent(code)}`;

  return {
    code,
    name,
    brand,
    netQuantity,
    category: cleanCategory(raw.categories_tags_en),
    imageUrl: imageCandidate,
    productUrl,
    attribution: OPEN_FOOD_FACTS_ATTRIBUTION,
  };
}

export function normalizeOpenPricesEntry(raw: Record<string, unknown>): OpenPricesObservation | null {
  const priceNum = typeof raw.price === "number" ? raw.price : Number(raw.price);
  if (!Number.isFinite(priceNum) || priceNum <= 0) return null;

  const id = String(raw.id ?? `${raw.product_code ?? "item"}-${raw.date ?? Date.now()}`);
  const currency = typeof raw.currency === "string" && raw.currency.trim() ? raw.currency.trim().toUpperCase() : "INR";
  const date = typeof raw.date === "string" && raw.date.trim() ? raw.date.trim() : new Date().toISOString().slice(0, 10);
  const productObj = raw.product && typeof raw.product === "object" ? (raw.product as Record<string, unknown>) : null;
  const locationObj = raw.location && typeof raw.location === "object" ? (raw.location as Record<string, unknown>) : null;
  const proofObj = raw.proof && typeof raw.proof === "object" ? (raw.proof as Record<string, unknown>) : null;

  const locationNameParts = [
    typeof locationObj?.osm_name === "string" ? locationObj.osm_name.trim() : "",
    typeof locationObj?.osm_address_city === "string" ? locationObj.osm_address_city.trim() : "",
  ].filter(Boolean);

  return {
    id,
    productCode: typeof raw.product_code === "string" ? raw.product_code : null,
    productName: typeof productObj?.product_name === "string" ? productObj.product_name : null,
    price: Math.round(priceNum * 100) / 100,
    currency,
    date,
    locationName: locationNameParts.length > 0 ? locationNameParts.join(", ") : null,
    country: typeof locationObj?.osm_address_country === "string" ? locationObj.osm_address_country : null,
    sourceLabel: OPEN_PRICES_ATTRIBUTION,
    dataFreshness: "historical",
    verificationStatus: "community_open_data",
    proofUrl: typeof proofObj?.file_path === "string" ? `https://prices.openfoodfacts.org/img/${proofObj.file_path}` : null,
  };
}

export async function searchOpenFoodFacts(
  query: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ products: OpenFoodFactsProduct[]; cached: boolean; error: string | null }> {
  const cleaned = query.trim();
  if (cleaned.length < 2) {
    return { products: [], cached: false, error: null };
  }

  const cacheKey = cleaned.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { products: cached.value, cached: true, error: null };
  }

  try {
    await throttleProvider("openfoodfacts");
    const url = new URL("https://world.openfoodfacts.org/api/v2/search");
    url.searchParams.set("search_terms", cleaned);
    url.searchParams.set("page_size", "8");
    url.searchParams.set("fields", "code,product_name,brands,quantity,categories_tags_en,image_front_small_url,image_url,url");

    const response = await fetchImpl(url.toString(), {
      headers: {
        "User-Agent": OPEN_FOOD_FACTS_USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        products: [],
        cached: false,
        error: `Open Food Facts returned status ${response.status}. Try again shortly.`,
      };
    }

    const payload = (await response.json()) as { products?: Record<string, unknown>[] };
    const products = (payload.products ?? [])
      .map(normalizeOpenFoodFactsProduct)
      .filter((item): item is OpenFoodFactsProduct => item !== null);

    searchCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: products });
    return { products, cached: false, error: null };
  } catch {
    return {
      products: [],
      cached: false,
      error: "Could not reach Open Food Facts right now. You can still enter product details manually.",
    };
  }
}

export async function lookupOpenFoodFactsBarcode(
  barcode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ product: OpenFoodFactsProduct | null; cached: boolean; error: string | null }> {
  const cleaned = barcode.replace(/\s+/g, "").trim();
  if (!/^\d{6,14}$/.test(cleaned)) {
    return { product: null, cached: false, error: "Enter a valid 6–14 digit barcode." };
  }

  const cached = barcodeCache.get(cleaned);
  if (cached && cached.expiresAt > Date.now()) {
    return { product: cached.value, cached: true, error: null };
  }

  try {
    await throttleProvider("openfoodfacts");
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleaned)}?fields=code,product_name,brands,quantity,categories_tags_en,image_front_small_url,image_url,url`;
    const response = await fetchImpl(url, {
      headers: {
        "User-Agent": OPEN_FOOD_FACTS_USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        product: null,
        cached: false,
        error: `Open Food Facts returned status ${response.status}.`,
      };
    }

    const payload = (await response.json()) as { status?: number; product?: Record<string, unknown> };
    const product = payload.status === 1 && payload.product ? normalizeOpenFoodFactsProduct({ ...payload.product, code: cleaned }) : null;
    barcodeCache.set(cleaned, { expiresAt: Date.now() + CACHE_TTL_MS, value: product });
    return {
      product,
      cached: false,
      error: product ? null : `No Open Food Facts entry found for barcode ${cleaned}.`,
    };
  } catch {
    return {
      product: null,
      cached: false,
      error: "Could not reach Open Food Facts right now.",
    };
  }
}

export async function fetchOpenPricesByBarcode(
  barcode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ prices: OpenPricesObservation[]; cached: boolean; error: string | null }> {
  const cleaned = barcode.replace(/\s+/g, "").trim();
  if (!/^\d{6,14}$/.test(cleaned)) {
    return { prices: [], cached: false, error: null };
  }

  const cached = pricesCache.get(cleaned);
  if (cached && cached.expiresAt > Date.now()) {
    return { prices: cached.value, cached: true, error: null };
  }

  try {
    await throttleProvider("openprices");
    const url = new URL("https://prices.openfoodfacts.org/api/v1/prices");
    url.searchParams.set("product_code", cleaned);
    url.searchParams.set("size", "12");

    const response = await fetchImpl(url.toString(), {
      headers: {
        "User-Agent": OPEN_FOOD_FACTS_USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        prices: [],
        cached: false,
        error: `Open Prices returned status ${response.status}.`,
      };
    }

    const payload = (await response.json()) as { items?: Record<string, unknown>[] };
    const prices = (payload.items ?? [])
      .map(normalizeOpenPricesEntry)
      .filter((item): item is OpenPricesObservation => item !== null);

    pricesCache.set(cleaned, { expiresAt: Date.now() + CACHE_TTL_MS, value: prices });
    return { prices, cached: false, error: null };
  } catch {
    return {
      prices: [],
      cached: false,
      error: "Could not reach Open Prices right now.",
    };
  }
}
