import { randomUUID } from "node:crypto";
import { guardMutation, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { statementImportSchema } from "@/lib/validation";

/**
 * Imports user-reviewed bank statement transactions and/or cash expenditure
 * estimates into the user's private transactions log. Raw statement files are
 * never stored on the server.
 */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, statementImportSchema);
  if ("response" in parsed) return parsed.response;

  const db = getDb();
  const nowIso = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO transactions (id, user_id, category, description, amount, bucket, is_essential, occurred_on, goal_id, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
  );

  const ids: string[] = [];
  const run = db.transaction(() => {
    for (const item of parsed.data.items) {
      const id = `txn_${randomUUID()}`;
      const isEssential = item.bucket === "essential" ? 1 : 0;
      insert.run(
        id,
        auth.user.id,
        item.category,
        item.description,
        Math.round(item.amount),
        item.bucket,
        isEssential,
        item.occurredOn,
        item.source,
        nowIso,
      );
      ids.push(id);
    }
  });
  run();

  return jsonOk({ importedCount: ids.length, ids }, 201);
}
