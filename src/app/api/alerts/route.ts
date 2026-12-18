import { randomUUID } from "node:crypto";
import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { evaluateAlertsForUser } from "@/lib/server/alerts";
import { alertCreateSchema } from "@/lib/validation";

/** Creates an active price alert for a listing and exercises the evaluation rule. */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, alertCreateSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const db = getDb();
  const listing = db
    .prepare("SELECT id, product_id FROM retailer_listings WHERE id = ? AND product_id = ?")
    .get(input.listingId, input.productId);
  if (!listing) return jsonError("That listing isn't available for this product.", 400);

  const duplicate = db
    .prepare("SELECT id FROM price_alerts WHERE user_id = ? AND listing_id = ? AND is_active = 1")
    .get(auth.user.id, input.listingId) as { id: string } | undefined;
  if (duplicate) {
    db.prepare("UPDATE price_alerts SET target_price = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
      Math.round(input.targetPrice),
      new Date().toISOString(),
      duplicate.id,
      auth.user.id,
    );
    const result = evaluateAlertsForUser(auth.user.id, { alertId: duplicate.id });
    return jsonOk({ alertId: duplicate.id, updated: true, evaluation: result });
  }

  const id = `alert_${randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO price_alerts (id, user_id, product_id, listing_id, target_price, is_active, last_notified_at, last_triggered_price, last_checked_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, NULL, NULL, NULL, ?, ?)`,
  ).run(id, auth.user.id, input.productId, input.listingId, Math.round(input.targetPrice), now, now);

  const result = evaluateAlertsForUser(auth.user.id, { alertId: id });
  const fired = result.signals > 0;
  return jsonOk({ alertId: id, updated: false, fired, notificationsCreated: result.notificationsCreated, suppressed: result.suppressedByPreference }, 201);
}
