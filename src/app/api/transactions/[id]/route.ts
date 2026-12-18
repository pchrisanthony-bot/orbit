import { guardMutation, jsonError, jsonOk, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";

type Ctx = { params: Promise<{ id: string }> };

/** Deletes one of the signed-in user's recorded transactions. */
export async function DELETE(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);

  const result = getDb().prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?").run(id, auth.user.id);
  if (result.changes === 0) return jsonError("Transaction not found.", 404);
  return jsonOk();
}
