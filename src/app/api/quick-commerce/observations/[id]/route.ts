import { guardMutation, jsonError, jsonOk, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const id = await routeId(context);
  const res = getDb().prepare("DELETE FROM qc_observations WHERE id = ? AND user_id = ?").run(id, auth.user.id);
  if (res.changes === 0) return jsonError("Observation not found.", 404);
  return jsonOk();
}
