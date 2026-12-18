import { randomUUID } from "node:crypto";
import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { getDb } from "@/lib/db/client";
import { getWishlistRow } from "@/lib/server/portfolio";
import { wishlistCreateSchema } from "@/lib/validation";

interface ListingRow {
  id: string;
  product_id: string;
  current_price: number;
  shipping_cost: number;
}

function pickListing(productId: string, listingId?: string | null): ListingRow | undefined {
  const db = getDb();
  if (listingId) {
    return db.prepare("SELECT id, product_id, current_price, shipping_cost FROM retailer_listings WHERE id = ? AND product_id = ?").get(
      listingId,
      productId,
    ) as ListingRow | undefined;
  }
  return db
    .prepare(
      `SELECT id, product_id, current_price, shipping_cost FROM retailer_listings
       WHERE product_id = ? ORDER BY CASE availability WHEN 'in_stock' THEN 0 ELSE 1 END, current_price + shipping_cost ASC LIMIT 1`,
    )
    .get(productId) as ListingRow | undefined;
}

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, wishlistCreateSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const product = getDb().prepare("SELECT id FROM products WHERE id = ?").get(input.productId);
  if (!product) return jsonError("That product isn't in the catalogue.", 404);

  const listing = pickListing(input.productId, input.listingId);
  if (!listing) return jsonError("That listing isn't available for this product.", 400);

  const existing = getWishlistRow(auth.user.id, input.productId);
  const now = new Date().toISOString();
  if (existing) {
    getDb()
      .prepare(
        `UPDATE wishlists SET listing_id = ?, target_price = COALESCE(?, target_price), priority = ?, desired_date = ?, saved_amount = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
      )
      .run(listing.id, input.targetPrice ?? null, input.priority, input.desiredDate ?? null, input.savedAmount, now, existing.id, auth.user.id);
    return jsonOk({ wishlistId: existing.id, updated: true });
  }

  const id = `wl_${randomUUID()}`;
  getDb()
    .prepare(
      `INSERT INTO wishlists (id, user_id, product_id, listing_id, target_price, priority, desired_date, saved_amount, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(id, auth.user.id, input.productId, listing.id, input.targetPrice ?? null, input.priority, input.desiredDate ?? null, input.savedAmount, now, now);
  return jsonOk({ wishlistId: id, updated: false }, 201);
}
