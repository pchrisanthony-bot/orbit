import { z } from "zod";
import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";

type Ctx = { params: Promise<{ id: string }> };
const bodySchema = z.object({ read: z.boolean().optional().default(true) });

export async function PATCH(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);

  const parsed = await parseBody(req, bodySchema);
  if ("response" in parsed) return parsed.response;

  const result = getDb()
    .prepare("UPDATE notifications SET is_read = ? WHERE id = ? AND user_id = ?")
    .run(parsed.data.read ? 1 : 0, id, auth.user.id);
  if (result.changes === 0) return jsonError("Notification not found.", 404);
  return jsonOk();
}
