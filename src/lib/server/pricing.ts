import { getDb } from "@/lib/db/client";
import { calculatePriceStats, type PriceHistoryPoint } from "@/lib/intelligence/price";
import { demoProvider } from "@/lib/providers/demo";
import { evaluateAlertsForUser } from "./alerts";

export interface PriceRefreshResult {
  simulated: true;
  checkedListings: number;
  changedListings: number;
  priceDrops: number;
  alertsChecked: number;
  alertsTriggered: number;
  notificationsCreated: number;
  alertsSuppressedByPreference: number;
  refreshedAt: string;
  note: string;
}

interface ListingForRefresh {
  id: string;
  current_price: number;
  mrp: number;
  availability: string;
}

interface HistoryRow {
  listing_id: string;
  recorded_price: number;
  availability: string;
  recorded_at: string;
  source: string;
}

/**
 * Demo-mode ingestion step. Stands in for a scheduled background job that
 * would poll authorised retailer feeds:
 *   1. load tracked/catalogue listings
 *   2. ask the provider for the next observation
 *   3. persist valid observations
 *   4. update last-updated timestamps
 *   5. evaluate active price alerts
 *
 * The demo provider SIMULATES each new observation. This must never be wired
 * to a live listing without replacing the provider implementation.
 */
export function refreshDemoPrices(userId: string, now: Date = new Date()): PriceRefreshResult {
  const db = getDb();
  const nowIso = now.toISOString();
  const listings = db
    .prepare("SELECT id, current_price, mrp, availability FROM retailer_listings WHERE data_source = 'demo'")
    .all() as ListingForRefresh[];
  const historyRows = db
    .prepare("SELECT listing_id, recorded_price, availability, recorded_at, source FROM price_history")
    .all() as HistoryRow[];
  const pointsByListing = new Map<string, PriceHistoryPoint[]>();
  for (const row of historyRows) {
    const list = pointsByListing.get(row.listing_id) ?? [];
    list.push({
      date: row.recorded_at.slice(0, 10),
      recordedAt: row.recorded_at,
      price: Number(row.recorded_price),
      availability: row.availability,
      source: row.source,
    });
    pointsByListing.set(row.listing_id, list);
  }

  let changedListings = 0;
  let priceDrops = 0;

  const apply = db.transaction(() => {
    const updateListing = db.prepare(
      "UPDATE retailer_listings SET current_price = ?, last_updated = ? WHERE id = ? AND data_source = 'demo'",
    );
    const insertHistory = db.prepare(
      "INSERT OR IGNORE INTO price_history (listing_id, recorded_price, availability, recorded_at, source) VALUES (?, ?, ?, ?, 'demo')",
    );
    for (const listing of listings) {
      const points = pointsByListing.get(listing.id) ?? [];
      const stats90 = calculatePriceStats(points, 90, now);
      const median = stats90.hasData ? stats90.median : Number(listing.current_price);
      const nextPrice = demoProvider.simulateNextPrice({
        listingId: listing.id,
        currentPrice: Number(listing.current_price),
        medianPrice: median,
        mrp: Number(listing.mrp),
        step: points.length,
      });
      if (nextPrice !== Number(listing.current_price)) changedListings += 1;
      if (nextPrice < Number(listing.current_price)) priceDrops += 1;
      updateListing.run(nextPrice, nowIso, listing.id);
      insertHistory.run(listing.id, nextPrice, listing.availability || "in_stock", nowIso);
    }
  });
  apply();

  const alertResult = evaluateAlertsForUser(userId, { now });

  return {
    simulated: true,
    checkedListings: listings.length,
    changedListings,
    priceDrops,
    alertsChecked: alertResult.checked,
    alertsTriggered: alertResult.signals,
    notificationsCreated: alertResult.notificationsCreated,
    alertsSuppressedByPreference: alertResult.suppressedByPreference,
    refreshedAt: nowIso,
    note: "Simulated demo feed step — no live retailer was contacted. New observations are fictional.",
  };
}
