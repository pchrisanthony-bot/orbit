import { randomUUID } from "node:crypto";
import { guardMutation, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { toDateKey } from "@/lib/format";
import { transactionCreateSchema } from "@/lib/validation";

/** Logs a lifestyle expense against a flexible budget category. */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, transactionCreateSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const id = `txn_${randomUUID()}`;
  const occurredOn = input.occurredOn ?? toDateKey();
  getDb()
    .prepare(
      `INSERT INTO transactions (id, user_id, category, description, amount, bucket, is_essential, occurred_on, goal_id, source, created_at)
       VALUES (?, ?, ?, ?, ?, 'lifestyle', 0, ?, NULL, 'manual', ?)`,
    )
    .run(id, auth.user.id, input.category, input.description, Math.round(input.amount), occurredOn, new Date().toISOString());

  return jsonOk({ transaction: { id, occurredOn } }, 201);
}
