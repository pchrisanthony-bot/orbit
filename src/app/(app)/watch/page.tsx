import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WatchClient, type WatchAlert, type WatchWishlist } from "@/components/watch-client";
import { PageHeader } from "@/components/ui";
import { getSessionUser } from "@/lib/auth/session";
import { BUDGET_CATEGORY_BY_KEY, isBudgetCategory } from "@/lib/constants";
import { getDb } from "@/lib/db/client";
import { formatINR, timeAgo } from "@/lib/format";

export const metadata: Metadata = { title: "Price Watch" };
export const dynamic = "force-dynamic";

interface AlertJoinRow {
  id: string;
  product_id: string;
  product_name: string;
  brand: string;
  image_url: string;
  listing_id: string;
  retailer_id: string;
  retailer_name: string;
  current_price: number;
  shipping_cost: number;
  availability: string;
  target_price: number;
  is_active: number;
  last_checked_at: string | null;
  last_notified_at: string | null;
  last_triggered_price: number | null;
  created_at: string;
}

interface WishlistJoinRow {
  id: string;
  product_id: string;
  product_name: string;
  brand: string;
  image_url: string;
  budget_category: string;
  listing_id: string | null;
  retailer_id: string | null;
  retailer_name: string | null;
  current_price: number | null;
  shipping_cost: number | null;
  availability: string | null;
  target_price: number | null;
  priority: string;
  desired_date: string | null;
  saved_amount: number;
  created_at: string;
}

export default async function WatchPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const db = getDb();

  const alertRows = db
    .prepare(
      `SELECT a.id, a.product_id, p.name AS product_name, p.brand, p.image_url,
              a.listing_id, l.retailer_id, l.retailer_name, l.current_price, l.shipping_cost, l.availability,
              a.target_price, a.is_active, a.last_checked_at, a.last_notified_at, a.last_triggered_price, a.created_at
       FROM price_alerts a
       JOIN products p ON p.id = a.product_id
       JOIN retailer_listings l ON l.id = a.listing_id
       WHERE a.user_id = ?
       ORDER BY a.created_at DESC`,
    )
    .all(user.id) as AlertJoinRow[];

  const alerts: WatchAlert[] = alertRows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    brand: row.brand,
    imageUrl: row.image_url,
    listingId: row.listing_id,
    retailerId: row.retailer_id,
    retailerName: row.retailer_name,
    currentPrice: Number(row.current_price),
    shippingCost: Number(row.shipping_cost),
    availability: row.availability === "out_of_stock" ? "out_of_stock" : "in_stock",
    targetPrice: Number(row.target_price),
    isActive: Boolean(row.is_active),
    lastCheckedAt: row.last_checked_at,
    lastNotifiedAt: row.last_notified_at,
    lastTriggeredPrice: row.last_triggered_price === null ? null : Number(row.last_triggered_price),
    createdAt: row.created_at,
  }));

  const wishRows = db
    .prepare(
      `SELECT w.id, w.product_id, p.name AS product_name, p.brand, p.image_url, p.budget_category,
              w.listing_id, l.retailer_id, l.retailer_name, l.current_price, l.shipping_cost, l.availability,
              w.target_price, w.priority, w.desired_date, w.saved_amount, w.created_at
       FROM wishlists w
       JOIN products p ON p.id = w.product_id
       LEFT JOIN retailer_listings l ON l.id = w.listing_id
       WHERE w.user_id = ?
       ORDER BY CASE w.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, w.created_at DESC`,
    )
    .all(user.id) as WishlistJoinRow[];

  const wishlist: WatchWishlist[] = wishRows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    brand: row.brand,
    imageUrl: row.image_url,
    budgetLabel: isBudgetCategory(row.budget_category) ? BUDGET_CATEGORY_BY_KEY[row.budget_category].label : row.budget_category,
    listingId: row.listing_id,
    retailerId: row.retailer_id,
    retailerName: row.retailer_name,
    currentPrice: Number(row.current_price ?? 0),
    shippingCost: Number(row.shipping_cost ?? 0),
    availability: row.availability === "out_of_stock" ? "out_of_stock" : "in_stock",
    targetPrice: row.target_price === null ? null : Number(row.target_price),
    priority: row.priority === "high" || row.priority === "low" ? row.priority : "medium",
    desiredDate: row.desired_date,
    savedAmount: Number(row.saved_amount ?? 0),
    createdAt: row.created_at,
  }));

  const checkedTimes = alerts.map((alert) => alert.lastCheckedAt).filter((value): value is string => Boolean(value));
  const latestCheck = checkedTimes.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
  const nearestTarget = alerts
    .filter((alert) => alert.isActive && alert.currentPrice > alert.targetPrice)
    .sort((a, b) => a.currentPrice - a.targetPrice - (b.currentPrice - b.targetPrice))[0];

  const lastRefreshNote = latestCheck
    ? `Alerts were last evaluated ${timeAgo(latestCheck)}.${nearestTarget ? ` Closest active alert: ${nearestTarget.productName} is ${formatINR(nearestTarget.currentPrice - nearestTarget.targetPrice)} above its ${formatINR(nearestTarget.targetPrice)} target.` : ""}`
    : "Refreshing generates the next simulated observation for every listing and evaluates your alerts against it.";

  return (
    <div>
      <PageHeader
        eyebrow="Price Watch"
        title="Name your price. ORBIT watches the demo feed."
        subtitle="Track simulated prices on listings you want, get notified when a target is reached, and plan what to set aside for wishlist items that don't fit this month's budget."
      />
      <WatchClient alerts={alerts} wishlist={wishlist} lastRefreshNote={lastRefreshNote} />
    </div>
  );
}
