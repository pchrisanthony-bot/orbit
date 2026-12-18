import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { evaluateAlertsForUser } from "@/lib/server/alerts";
import { alertUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);

  const parsed = await parseBody(req, alertUpdateSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const db = getDb();
  const existing = db.prepare("SELECT id, is_active FROM price_alerts WHERE id = ? AND user_id = ?").get(id, auth.user.id) as
    | { id: string; is_active: number }
    | undefined;
  if (!existing) return jsonError("Price alert not found.", 404);

  const now = new Date().toISOString();
  if (input.targetPrice !== undefined) {
    db.prepare("UPDATE price_alerts SET target_price = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
      Math.round(input.targetPrice),
      now,
      id,
      auth.user.id,
    );
  }
  if (input.isActive !== undefined) {
    db.prepare("UPDATE price_alerts SET is_active = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
      input.isActive ? 1 : 0,
      now,
      id,
      auth.user.id,
    );
  }
  // A newly activated or retargeted alert should be evaluated immediately.
  if (input.isActive === true || input.targetPrice !== undefined) {
    const wasActive = Boolean(existing.is_active);
    if (input.isActive === false) return jsonOk();
    if (input.isActive === true && !wasActive) {
      // Allow re-notification when re-activating after the user paused it.
      db.prepare("UPDATE price_alerts SET last_notified_at = NULL, last_triggered_price = NULL WHERE id = ? AND user_id = ?").run(id, auth.user.id);
    }
    const result = evaluateAlertsForUser(auth.user.id, { alertId: id });
    return jsonOk({ fired: result.signals > 0, notificationsCreated: result.notificationsCreated });
  }
  return jsonOk();
}

export async function DELETE(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);
  const result = getDb().prepare("DELETE FROM price_alerts WHERE id = ? AND user_id = ?").run(id, auth.user.id);
  if (result.changes === 0) return jsonError("Price alert not found.", 404);
  return jsonOk();
}
