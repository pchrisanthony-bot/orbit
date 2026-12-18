import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { wishlistUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);

  const parsed = await parseBody(req, wishlistUpdateSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const db = getDb();
  const existing = db.prepare("SELECT * FROM wishlists WHERE id = ? AND user_id = ?").get(id, auth.user.id) as
    | { id: string }
    | undefined;
  if (!existing) return jsonError("Wishlist item not found.", 404);

  const map: Record<string, string> = {
    targetPrice: "target_price",
    priority: "priority",
    desiredDate: "desired_date",
    savedAmount: "saved_amount",
    listingId: "listing_id",
  };
  const fields: string[] = [];
  const values: Record<string, unknown> = { id, user_id: auth.user.id, updated_at: new Date().toISOString() };
  for (const [key, column] of Object.entries(map)) {
    if (input[key as keyof typeof input] !== undefined) {
      fields.push(`${column} = @${column}`);
      values[column] = input[key as keyof typeof input];
    }
  }
  if (fields.length === 0) return jsonOk();
  db.prepare(`UPDATE wishlists SET ${fields.join(", ")}, updated_at = @updated_at WHERE id = @id AND user_id = @user_id`).run(values);
  return jsonOk();
}

export async function DELETE(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);
  const result = getDb().prepare("DELETE FROM wishlists WHERE id = ? AND user_id = ?").run(id, auth.user.id);
  if (result.changes === 0) return jsonError("Wishlist item not found.", 404);
  return jsonOk();
}
