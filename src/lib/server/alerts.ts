import { getDb } from "@/lib/db/client";
import { evaluateAlert } from "@/lib/intelligence/alerts";
import { formatINR } from "@/lib/format";
import { createNotification, type PriceAlertRow } from "./portfolio";
import { getNotificationPreferences } from "./preferences";

export interface AlertCheckResult {
  checked: number;
  signals: number;
  notificationsCreated: number;
  suppressedByPreference: number;
}

interface AlertWithListing extends PriceAlertRow {
  current_price: number;
  availability: string;
  retailer_name: string;
  product_name: string;
  product_image: string;
}

/**
 * Evaluates active price alerts against current listing prices, records the
 * check time, and creates in-app notifications only when the user's price
 * alert preference is enabled. Repeated checks do not duplicate notifications.
 */
export function evaluateAlertsForUser(
  userId: string,
  options?: { alertId?: string; now?: Date },
): AlertCheckResult {
  const db = getDb();
  const nowIso = (options?.now ?? new Date()).toISOString();
  const prefs = getNotificationPreferences(userId);
  const rows = (
    options?.alertId
      ? db
          .prepare(
            `SELECT a.*, l.current_price, l.availability, l.retailer_name, p.name AS product_name, p.image_url AS product_image
             FROM price_alerts a
             JOIN retailer_listings l ON l.id = a.listing_id
             JOIN products p ON p.id = a.product_id
             WHERE a.user_id = ? AND a.id = ? AND a.is_active = 1`,
          )
          .all(userId, options.alertId)
      : db
          .prepare(
            `SELECT a.*, l.current_price, l.availability, l.retailer_name, p.name AS product_name, p.image_url AS product_image
             FROM price_alerts a
             JOIN retailer_listings l ON l.id = a.listing_id
             JOIN products p ON p.id = a.product_id
             WHERE a.user_id = ? AND a.is_active = 1`,
          )
          .all(userId)
  ) as AlertWithListing[];

  const result: AlertCheckResult = { checked: 0, signals: 0, notificationsCreated: 0, suppressedByPreference: 0 };

  for (const row of rows) {
    result.checked += 1;
    const evaluation = evaluateAlert({
      targetPrice: Number(row.target_price),
      currentPrice: Number(row.current_price),
      availability: row.availability,
      isActive: Boolean(row.is_active),
      lastNotifiedAt: row.last_notified_at,
      lastTriggeredPrice: row.last_triggered_price === null ? null : Number(row.last_triggered_price),
    });

    db.prepare("UPDATE price_alerts SET last_checked_at = ? WHERE id = ? AND user_id = ?").run(nowIso, row.id, userId);

    if (!evaluation.shouldTrigger) continue;
    result.signals += 1;

    if (!prefs.priceAlerts) {
      result.suppressedByPreference += 1;
      continue;
    }

    const current = Number(row.current_price);
    const target = Number(row.target_price);
    db.prepare(
      "UPDATE price_alerts SET last_notified_at = ?, last_triggered_price = ?, updated_at = ? WHERE id = ? AND user_id = ?",
    ).run(nowIso, current, nowIso, row.id, userId);

    createNotification({
      userId,
      title: `${row.product_name} hit your target price`,
      message: `${row.retailer_name} shows ${formatINR(current)} for this demo listing — at or below your ${formatINR(target)} target. Simulated price data, not a live retailer offer.`,
      type: "price_alert",
      href: `/shopping/${row.product_id}`,
      createdAt: nowIso,
    });
    result.notificationsCreated += 1;
  }

  return result;
}
