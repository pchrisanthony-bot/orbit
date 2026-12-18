import { randomUUID } from "node:crypto";
import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser, routeId } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { BUDGET_CATEGORY_BY_KEY, isBudgetCategory } from "@/lib/constants";
import { monthsUntil, parseDateKey, toDateKey } from "@/lib/format";
import { wishlistConvertSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

interface WishlistJoin {
  id: string;
  product_id: string;
  name: string;
  budget_category: string;
  target_price: number | null;
  priority: string;
  desired_date: string | null;
  saved_amount: number;
  listing_id: string | null;
  current_price: number | null;
  shipping_cost: number | null;
}

const GOAL_CATEGORY: Record<string, string> = {
  travel: "travel",
  electronics: "electronics",
  home: "home",
  travel_accessories: "travel",
};

/**
 * Converts a wishlist item into a savings goal: target is the current total
 * cost of its listing, starting amount is what the user already set aside.
 */
export async function POST(req: Request, context: Ctx) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = await routeId(context);

  const parsed = await parseBody(req, wishlistConvertSchema);
  if ("response" in parsed) return parsed.response;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT w.id, w.product_id, p.name, p.budget_category, w.target_price, w.priority, w.desired_date, w.saved_amount,
              w.listing_id, l.current_price, l.shipping_cost
       FROM wishlists w
       JOIN products p ON p.id = w.product_id
       LEFT JOIN retailer_listings l ON l.id = w.listing_id
       WHERE w.id = ? AND w.user_id = ?`,
    )
    .get(id, auth.user.id) as WishlistJoin | undefined;
  if (!row) return jsonError("Wishlist item not found.", 404);

  const now = new Date();
  const totalCost = Math.round(Number(row.current_price ?? row.target_price ?? 0) + Number(row.shipping_cost ?? 0));
  const targetAmount = Math.max(1, totalCost > 0 ? totalCost : Number(row.target_price ?? 0) || 1);
  const currentAmount = Math.min(targetAmount, Math.max(0, Math.round(Number(row.saved_amount ?? 0))));
  const remaining = targetAmount - currentAmount;

  let monthlyContribution = parsed.data.monthlyContribution ?? 0;
  if (!monthlyContribution && row.desired_date) {
    const monthsLeft = monthsUntil(parseDateKey(row.desired_date), now);
    if (monthsLeft > 0 && remaining > 0) monthlyContribution = Math.ceil(remaining / monthsLeft);
  }
  if (!monthlyContribution) {
    const desired = row.desired_date ?? toDateKey(new Date(now.getFullYear(), now.getMonth() + 3, 1));
    const monthsLeft = Math.max(1, monthsUntil(parseDateKey(desired), now) || 3);
    monthlyContribution = Math.ceil(remaining / monthsLeft);
  }

  const goalId = `goal_${randomUUID()}`;
  const nowIso = now.toISOString();
  const goalCategory = isBudgetCategory(row.budget_category) && GOAL_CATEGORY[row.budget_category]
    ? GOAL_CATEGORY[row.budget_category]
    : "other";

  const convert = db.transaction(() => {
    db.prepare(
      `INSERT INTO goals (id, user_id, name, target_amount, current_amount, target_date, monthly_contribution, priority, category, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      goalId,
      auth.user.id,
      `Buy ${row.name}`.slice(0, 80),
      targetAmount,
      currentAmount,
      row.desired_date,
      Math.round(monthlyContribution),
      ["high", "medium", "low"].includes(row.priority) ? row.priority : "medium",
      goalCategory,
      nowIso,
      nowIso,
    );
    db.prepare("DELETE FROM wishlists WHERE id = ? AND user_id = ?").run(id, auth.user.id);
  });
  convert();

  const label = isBudgetCategory(row.budget_category) ? BUDGET_CATEGORY_BY_KEY[row.budget_category].label : "goal";
  return jsonOk({ goalId, targetAmount, currentAmount, monthlyContribution: Math.round(monthlyContribution), label }, 201);
}
