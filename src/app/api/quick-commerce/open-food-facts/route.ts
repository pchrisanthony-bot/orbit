import { jsonError, jsonOk, requireApiUser } from "@/lib/api/http";
import { checkRateLimit } from "@/lib/api/rate-limit";
import {
  fetchOpenPricesByBarcode,
  lookupOpenFoodFactsBarcode,
  searchOpenFoodFacts,
} from "@/lib/quick-commerce/external";

/**
 * Queries Open Food Facts (ODbL) and Open Prices (historical community observations)
 * with per-user rate limiting and caching. Never returns live quick-commerce prices.
 */
export async function GET(req: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const rate = checkRateLimit(`off:${auth.user.id}`, 15, 60_000);
  if (!rate.allowed) {
    return jsonError(
      `Open Food Facts lookup rate limit reached. Try again in ${rate.retryAfterSeconds}s.`,
      429,
    );
  }

  const { searchParams } = new URL(req.url);
  const barcode = searchParams.get("barcode")?.trim() ?? "";
  const query = searchParams.get("q")?.trim() ?? "";

  if (barcode) {
    const [off, prices] = await Promise.all([
      lookupOpenFoodFactsBarcode(barcode),
      fetchOpenPricesByBarcode(barcode),
    ]);
    return jsonOk({
      mode: "barcode",
      products: off.product ? [off.product] : [],
      openPrices: prices.prices,
      cached: off.cached && prices.cached,
      error: off.error ?? prices.error,
    });
  }

  if (query.length < 2) {
    return jsonError("Enter at least 2 characters or a barcode to search Open Food Facts.", 400);
  }

  const off = await searchOpenFoodFacts(query);
  const firstCode = off.products[0]?.code;
  const prices = firstCode ? await fetchOpenPricesByBarcode(firstCode) : { prices: [], cached: false, error: null };

  return jsonOk({
    mode: "search",
    products: off.products,
    openPrices: prices.prices,
    cached: off.cached,
    error: off.error,
  });
}
