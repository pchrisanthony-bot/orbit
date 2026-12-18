import { randomUUID } from "node:crypto";
import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { assessPurchase } from "@/lib/engine/affordability";
import { BUDGET_CATEGORY_BY_KEY, isBudgetCategory } from "@/lib/constants";
import { formatINR, toDateKey } from "@/lib/format";
import { getPlanContext } from "@/lib/server/plan";
import { purchaseSchema } from "@/lib/validation";

interface PurchaseListing {
  id: string;
  product_id: string;
  retailer_name: string;
  current_price: number;
  shipping_cost: number;
  availability: string;
  product_name: string;
  budget_category: string;
}

/**
 * Records a demo purchase against the user's flexible category budget. The
 * price, shipping and budget are all read fresh from the database; a purchase
 * is only accepted when the full total cost fits the remaining category budget.
 * Savings and the emergency fund are never treated as spendable.
 */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, purchaseSchema);
  if ("response" in parsed) return parsed.response;
  const { productId, listingId } = parsed.data;

  const db = getDb();
  const listing = db
    .prepare(
      `SELECT l.id, l.product_id, l.retailer_name, l.current_price, l.shipping_cost, l.availability,
              p.name AS product_name, p.budget_category
       FROM retailer_listings l JOIN products p ON p.id = l.product_id
       WHERE l.id = ? AND l.product_id = ?`,
    )
    .get(listingId, productId) as PurchaseListing | undefined;
  if (!listing) return jsonError("That product listing could not be found.", 404);
  if (listing.availability !== "in_stock") {
    return jsonError("This demo listing is out of stock, so it can't be purchased right now.", 409);
  }
  if (!isBudgetCategory(listing.budget_category)) return jsonError("Unknown product category.", 400);

  const context = getPlanContext(auth.user.id);
  if (!context) return jsonError("Complete your financial plan before recording purchases.", 409);

  const category = context.allocation.categories.find((item) => item.key === listing.budget_category);
  const label = BUDGET_CATEGORY_BY_KEY[listing.budget_category].label;
  const totalCost = Math.round(Number(listing.current_price) + Number(listing.shipping_cost));
  const assessment = assessPurchase({
    totalCost,
    categoryAllocated: category?.allocated ?? 0,
    categorySpent: category?.spent ?? 0,
    categoryLabel: label,
  });

  if (!assessment.affordable) {
    return jsonError(
      `This purchase doesn't fit your remaining ${label.toLowerCase()} budget. It is ${formatINR(assessment.shortfall)} more than the ${formatINR(assessment.categoryRemainingBefore)} left — ORBIT won't dip into savings or your emergency fund.`,
      409,
      { assessment, shortfall: assessment.shortfall, remainingBefore: assessment.categoryRemainingBefore },
    );
  }

  const txnId = `txn_${randomUUID()}`;
  const nowIso = new Date().toISOString();
  const record = db.transaction(() => {
    db.prepare(
      `INSERT INTO transactions (id, user_id, category, description, amount, bucket, is_essential, occurred_on, goal_id, source, created_at)
       VALUES (?, ?, ?, ?, ?, 'lifestyle', 0, ?, NULL, 'purchase', ?)`,
    ).run(
      txnId,
      auth.user.id,
      listing.budget_category,
      `Purchased: ${listing.product_name} (${listing.retailer_name})`,
      totalCost,
      toDateKey(),
      nowIso,
    );
    // Once bought, the item no longer needs saving toward or price watching.
    db.prepare("DELETE FROM wishlists WHERE user_id = ? AND product_id = ?").run(auth.user.id, productId);
    db.prepare("DELETE FROM price_alerts WHERE user_id = ? AND product_id = ?").run(auth.user.id, productId);
  });
  record();

  return jsonOk(
    {
      transactionId: txnId,
      totalCost,
      assessment,
      message: `Recorded ${formatINR(totalCost)} in ${label}. ${assessment.verdict}`,
    },
    201,
  );
}
