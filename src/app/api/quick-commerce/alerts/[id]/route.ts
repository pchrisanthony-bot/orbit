import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { computeNextRecheckIso } from "@/lib/quick-commerce/alerts";
import { qcAlertPatchSchema } from "@/lib/validation";

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const id = await routeId(context);
  const parsed = await parseBody(req, qcAlertPatchSchema);
  if ("response" in parsed) return parsed.response;

  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM qc_alerts WHERE id = ? AND user_id = ?")
    .get(id, auth.user.id) as { id: string; recheck_interval_hours: number } | undefined;
  if (!existing) return jsonError("Alert not found.", 404);

  const now = new Date();
  const nowIso = now.toISOString();
  const interval = parsed.data.recheckIntervalHours ?? existing.recheck_interval_hours;
  const nextRecheck = parsed.data.recheckIntervalHours !== undefined ? computeNextRecheckIso(interval, now) : undefined;

  const sets: string[] = ["updated_at = ?"];
  const params: unknown[] = [nowIso];

  if (parsed.data.targetPrice !== undefined) {
    sets.push("target_price = ?");
    params.push(Math.round(parsed.data.targetPrice * 100) / 100);
  }
  if (parsed.data.pincode !== undefined) {
    sets.push("pincode = ?");
    params.push(parsed.data.pincode);
  }
  if (parsed.data.preferredRetailer !== undefined) {
    sets.push("preferred_retailer = ?");
    params.push(parsed.data.preferredRetailer);
  }
  if (parsed.data.recheckIntervalHours !== undefined) {
    sets.push("recheck_interval_hours = ?", "next_recheck_at = ?");
    params.push(interval, nextRecheck);
  }
  if (parsed.data.isActive !== undefined) {
    sets.push("is_active = ?");
    params.push(parsed.data.isActive ? 1 : 0);
  }

  params.push(id, auth.user.id);
  db.prepare(`UPDATE qc_alerts SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`).run(...params);

  return jsonOk();
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const id = await routeId(context);
  const res = getDb().prepare("DELETE FROM qc_alerts WHERE id = ? AND user_id = ?").run(id, auth.user.id);
  if (res.changes === 0) return jsonError("Alert not found.", 404);
  return jsonOk();
}
