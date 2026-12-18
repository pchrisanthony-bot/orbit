import { randomUUID } from "node:crypto";
import { guardMutation, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { goalCreateSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, goalCreateSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const now = new Date().toISOString();
  const goal = {
    id: `goal_${randomUUID()}`,
    user_id: auth.user.id,
    name: input.name,
    target_amount: input.targetAmount,
    current_amount: Math.min(input.currentAmount, input.targetAmount),
    target_date: input.targetDate ?? null,
    monthly_contribution: input.monthlyContribution,
    priority: input.priority,
    category: input.category,
    created_at: now,
    updated_at: now,
  };

  getDb()
    .prepare(
      `INSERT INTO goals (id, user_id, name, target_amount, current_amount, target_date, monthly_contribution, priority, category, created_at, updated_at)
       VALUES (@id, @user_id, @name, @target_amount, @current_amount, @target_date, @monthly_contribution, @priority, @category, @created_at, @updated_at)`,
    )
    .run(goal);

  return jsonOk({ goal: { id: goal.id } }, 201);
}
