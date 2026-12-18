import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { goalUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);

  const parsed = await parseBody(req, goalUpdateSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const db = getDb();
  const existing = db.prepare("SELECT * FROM goals WHERE id = ? AND user_id = ?").get(id, auth.user.id) as
    | { target_amount: number; current_amount: number }
    | undefined;
  if (!existing) return jsonError("Goal not found.", 404);

  const nextTarget = input.targetAmount ?? Number(existing.target_amount);
  const nextCurrent = input.currentAmount ?? Number(existing.current_amount);
  if (input.currentAmount !== undefined && input.currentAmount > nextTarget) {
    return jsonError("Amount already saved can't exceed the goal target.", 400);
  }

  const fields: string[] = [];
  const values: Record<string, unknown> = { id, user_id: auth.user.id, updated_at: new Date().toISOString() };
  const map: Record<string, string> = {
    name: "name",
    targetAmount: "target_amount",
    currentAmount: "current_amount",
    targetDate: "target_date",
    monthlyContribution: "monthly_contribution",
    priority: "priority",
    category: "category",
  };
  for (const [key, column] of Object.entries(map)) {
    if (input[key as keyof typeof input] !== undefined) {
      fields.push(`${column} = @${column}`);
      values[column] = input[key as keyof typeof input];
    }
  }
  if (fields.length === 0) return jsonOk();
  db.prepare(`UPDATE goals SET ${fields.join(", ")}, updated_at = @updated_at WHERE id = @id AND user_id = @user_id`).run(values);
  return jsonOk();
}

export async function DELETE(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);
  const result = getDb().prepare("DELETE FROM goals WHERE id = ? AND user_id = ?").run(id, auth.user.id);
  if (result.changes === 0) return jsonError("Goal not found.", 404);
  return jsonOk();
}
