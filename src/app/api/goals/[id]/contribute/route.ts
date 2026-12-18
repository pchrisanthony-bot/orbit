import { randomUUID } from "node:crypto";
import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { formatINR, toDateKey } from "@/lib/format";
import { createNotification } from "@/lib/server/portfolio";
import { getNotificationPreferences } from "@/lib/server/preferences";
import { goalContributionSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Records a contribution toward a goal and logs it as savings. */
export async function POST(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);

  const parsed = await parseBody(req, goalContributionSchema);
  if ("response" in parsed) return parsed.response;
  const amount = Math.round(parsed.data.amount);

  const db = getDb();
  const goal = db.prepare("SELECT * FROM goals WHERE id = ? AND user_id = ?").get(id, auth.user.id) as
    | { id: string; name: string; target_amount: number; current_amount: number }
    | undefined;
  if (!goal) return jsonError("Goal not found.", 404);

  const target = Number(goal.target_amount);
  const current = Number(goal.current_amount);
  const remaining = Math.max(0, target - current);
  if (remaining <= 0) return jsonError("This goal is already fully funded.", 400);
  const contribution = Math.min(amount, remaining);
  const nextAmount = current + contribution;
  const nowIso = new Date().toISOString();

  const apply = db.transaction(() => {
    db.prepare("UPDATE goals SET current_amount = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(
      nextAmount,
      nowIso,
      id,
      auth.user.id,
    );
    db.prepare(
      `INSERT INTO transactions (id, user_id, category, description, amount, bucket, is_essential, occurred_on, goal_id, source, created_at)
       VALUES (?, ?, 'savings', ?, ?, 'savings', 0, ?, ?, 'goal', ?)`,
    ).run(
      `txn_${randomUUID()}`,
      auth.user.id,
      `${goal.name} contribution`,
      contribution,
      toDateKey(),
      id,
      nowIso,
    );
  });
  apply();

  const completed = nextAmount >= target;
  if (completed) {
    const prefs = getNotificationPreferences(auth.user.id);
    if (prefs.goalUpdates) {
      createNotification({
        userId: auth.user.id,
        title: `Goal reached: ${goal.name}`,
        message: `You've set aside ${formatINR(nextAmount)} toward ${formatINR(target)}. Nicely done — the amount is recorded in your savings.`,
        type: "goal",
        href: "/goals",
      });
    }
  }

  return jsonOk({ goalId: id, currentAmount: nextAmount, contributed: contribution, remaining: target - nextAmount, completed });
}
