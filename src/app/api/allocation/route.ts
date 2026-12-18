import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { normalizeWeights } from "@/lib/engine/budgets";
import { BUDGET_CATEGORY_KEYS } from "@/lib/constants";
import { allocationSchema } from "@/lib/validation";

const ALLOWED_KEYS = [...BUDGET_CATEGORY_KEYS, "unallocated"] as const;

export async function PUT(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, allocationSchema);
  if ("response" in parsed) return parsed.response;

  const clean: Record<string, number> = {};
  let total = 0;
  for (const key of ALLOWED_KEYS) {
    const value = Number(parsed.data.weights[key] ?? 0);
    if (!Number.isFinite(value) || value < 0) return jsonError("Weights must be positive numbers.", 400);
    clean[key] = value;
    total += value;
  }
  if (total <= 0) return jsonError("Allocate at least some of your flexible pool to one category.", 400);

  const weights = normalizeWeights(clean);
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO allocation_preferences (user_id, weights_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET weights_json = excluded.weights_json, updated_at = excluded.updated_at`,
    )
    .run(auth.user.id, JSON.stringify(weights), now);

  return jsonOk({ source: "custom" });
}

export async function DELETE(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  getDb().prepare("DELETE FROM allocation_preferences WHERE user_id = ?").run(auth.user.id);
  return jsonOk({ source: "suggested" });
}
