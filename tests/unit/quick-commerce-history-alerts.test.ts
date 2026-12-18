import { describe, expect, it } from "vitest";
import {
  computeNextRecheckIso,
  evaluateQcAlertForObservation,
  evaluateQcRecheckReminder,
} from "@/lib/quick-commerce/alerts";
import {
  buildSmartprixGroceryUrl,
  clearExternalCaches,
  fetchOpenPricesByBarcode,
  lookupOpenFoodFactsBarcode,
  normalizeOpenFoodFactsProduct,
  normalizeOpenPricesEntry,
  searchOpenFoodFacts,
} from "@/lib/quick-commerce/external";
import {
  MIN_QC_HISTORY_POINTS,
  compareQcObservations,
  summarizeQcHistory,
} from "@/lib/quick-commerce/history";
import type { QcAlert, QcObservation } from "@/lib/quick-commerce/types";

function makeObs(overrides: Partial<QcObservation>): QcObservation {
  return {
    id: "qco_1",
    userId: "usr_1",
    itemId: "qci_1",
    retailer: "Blinkit",
    variant: "500 g",
    pincode: "560001",
    listedPrice: 200,
    mrp: 249,
    discountText: "20% OFF",
    observedAt: "2026-12-10T10:00:00.000Z",
    captureMethod: "manual",
    dataFreshness: "user_reported",
    verificationStatus: "user_reported",
    confidence: "medium",
    sourceLabel: "Manual user observation",
    sourceUrl: null,
    isPrivate: true,
    hasScreenshot: false,
    ocrRawText: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

function makeAlert(overrides: Partial<QcAlert> = {}): QcAlert {
  return {
    id: "qca_1",
    userId: "usr_1",
    itemId: "qci_1",
    targetPrice: 190,
    pincode: "560001",
    preferredRetailer: null,
    recheckIntervalHours: 72,
    nextRecheckAt: "2026-12-20T10:00:00.000Z",
    isActive: true,
    lastNotifiedAt: null,
    lastTriggeredPrice: null,
    lastTriggerReason: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

describe("quick commerce history & comparison", () => {
  it("gates historical chart on at least 3 observations and tracks date range", () => {
    const two = [
      makeObs({ id: "1", listedPrice: 210, observedAt: "2026-12-01T10:00:00.000Z" }),
      makeObs({ id: "2", listedPrice: 195, observedAt: "2026-12-05T10:00:00.000Z" }),
    ];
    const insufficient = summarizeQcHistory(two);
    expect(insufficient.minimumRequired).toBe(MIN_QC_HISTORY_POINTS);
    expect(insufficient.hasEnoughHistory).toBe(false);
    expect(insufficient.observationCount).toBe(2);

    const three = [
      ...two,
      makeObs({ id: "3", listedPrice: 185, observedAt: "2026-12-10T10:00:00.000Z" }),
    ];
    const enough = summarizeQcHistory(three);
    expect(enough.hasEnoughHistory).toBe(true);
    expect(enough.observationCount).toBe(3);
    expect(enough.firstObservedAt).toBe("2026-12-01T10:00:00.000Z");
    expect(enough.lastObservedAt).toBe("2026-12-10T10:00:00.000Z");
    expect(enough.lowestPrice).toBe(185);
    expect(enough.medianPrice).toBe(195);
    expect(enough.highestPrice).toBe(210);
  });

  it("filters history cleanly by variant and compares latest per platform/pincode slot", () => {
    const obs = [
      makeObs({ id: "1", retailer: "Blinkit", variant: "500 g", listedPrice: 210, observedAt: "2026-12-01T10:00:00.000Z" }),
      makeObs({ id: "2", retailer: "Blinkit", variant: "500 g", listedPrice: 190, observedAt: "2026-12-05T10:00:00.000Z" }),
      makeObs({ id: "3", retailer: "Zepto", variant: "500 g", listedPrice: 185, observedAt: "2026-12-06T10:00:00.000Z" }),
      makeObs({ id: "4", retailer: "Zepto", variant: "1 kg", listedPrice: 350, observedAt: "2026-12-06T10:00:00.000Z" }),
    ];
    const comparison = compareQcObservations(obs);
    expect(comparison).toHaveLength(3);
    expect(comparison[0].retailer).toBe("Zepto");
    expect(comparison[0].listedPrice).toBe(185);
    expect(comparison[0].isLowestCurrent).toBe(true);

    const only500g = summarizeQcHistory(obs, { variant: "500 g" });
    expect(only500g.observationCount).toBe(3);
    expect(only500g.highestPrice).toBe(210);
  });
});

describe("quick commerce alerts & recheck reminders", () => {
  it("triggers only on eligible observations meeting target, pincode and retailer", () => {
    const alert = makeAlert({ targetPrice: 190, pincode: "560001", preferredRetailer: "Zepto" });

    expect(evaluateQcAlertForObservation(alert, makeObs({ listedPrice: 185, retailer: "Blinkit" })).shouldTrigger).toBe(false);
    expect(evaluateQcAlertForObservation(alert, makeObs({ listedPrice: 185, retailer: "Zepto", pincode: "400001" })).shouldTrigger).toBe(false);
    expect(evaluateQcAlertForObservation(alert, makeObs({ listedPrice: 195, retailer: "Zepto" })).shouldTrigger).toBe(false);

    const hit = evaluateQcAlertForObservation(alert, makeObs({ listedPrice: 180, retailer: "Zepto" }));
    expect(hit.shouldTrigger).toBe(true);
    expect(hit.reason).toBe("target_met");
  });

  it("evaluates due recheck reminders and computes next recheck timestamp", () => {
    const alert = makeAlert({ nextRecheckAt: "2026-12-18T09:00:00.000Z", recheckIntervalHours: 24 });
    expect(evaluateQcRecheckReminder(alert, new Date("2026-12-18T08:59:00.000Z")).shouldTrigger).toBe(false);
    expect(evaluateQcRecheckReminder(alert, new Date("2026-12-18T09:01:00.000Z")).shouldTrigger).toBe(true);

    const next = computeNextRecheckIso(24, new Date("2026-12-18T09:01:00.000Z"));
    expect(next).toBe("2026-12-19T09:01:00.000Z");
  });
});

describe("external Smartprix, Open Food Facts & Open Prices adapters", () => {
  it("builds the official Smartprix Grocery external comparison URL", () => {
    expect(buildSmartprixGroceryUrl()).toBe("https://www.smartprix.com/grocery");
  });

  it("normalizes Open Food Facts and Open Prices payloads and caches responses", async () => {
    clearExternalCaches();
    const offProduct = normalizeOpenFoodFactsProduct({
      code: "3017624010701",
      product_name: "Nutella",
      brands: "Ferrero, Nutella",
      quantity: "350 g",
      categories_tags_en: ["en:breakfasts", "en:spreads"],
      image_front_small_url: "https://images.openfoodfacts.org/images/products/301/762/401/0701/front_en.400.jpg",
    });
    expect(offProduct?.name).toBe("Nutella");
    expect(offProduct?.brand).toBe("Ferrero");
    expect(offProduct?.netQuantity).toBe("350 g");

    const priceEntry = normalizeOpenPricesEntry({
      id: 42,
      product_code: "3017624010701",
      price: 349,
      currency: "INR",
      date: "2026-11-15",
      location: { osm_name: "Local Mart", osm_address_city: "Bengaluru" },
    });
    expect(priceEntry?.dataFreshness).toBe("historical");
    expect(priceEntry?.verificationStatus).toBe("community_open_data");
    expect(priceEntry?.locationName).toBe("Local Mart, Bengaluru");

    let fetchCalls = 0;
    const mockFetch: typeof fetch = async (input) => {
      fetchCalls += 1;
      const url = String(input);
      if (url.includes("/api/v2/search")) {
        return new Response(
          JSON.stringify({
            products: [{ code: "8901234567890", product_name: "Demo Oats", brands: "Quaker", quantity: "1 kg" }],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/v2/product/")) {
        return new Response(
          JSON.stringify({
            status: 1,
            product: { code: "8901234567890", product_name: "Demo Oats", brands: "Quaker", quantity: "1 kg" },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          items: [{ id: 1, product_code: "8901234567890", price: 189, currency: "INR", date: "2026-11-01" }],
        }),
        { status: 200 },
      );
    };

    const search1 = await searchOpenFoodFacts("oats", mockFetch);
    const search2 = await searchOpenFoodFacts("oats", mockFetch);
    expect(search1.products).toHaveLength(1);
    expect(search2.cached).toBe(true);
    expect(fetchCalls).toBe(1);

    const byCode = await lookupOpenFoodFactsBarcode("8901234567890", mockFetch);
    expect(byCode.product?.name).toBe("Demo Oats");

    const openPrices = await fetchOpenPricesByBarcode("8901234567890", mockFetch);
    expect(openPrices.prices).toHaveLength(1);
    expect(openPrices.prices[0].dataFreshness).toBe("historical");
  });
});
