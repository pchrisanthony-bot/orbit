import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db/client";
import { getNotificationPreferences } from "./preferences";

export interface WishlistRow {
  id: string;
  user_id: string;
  product_id: string;
  listing_id: string | null;
  target_price: number | null;
  priority: "high" | "medium" | "low";
  desired_date: string | null;
  saved_amount: number;
  created_at: string;
  updated_at: string;
}

export interface PriceAlertRow {
  id: string;
  user_id: string;
  product_id: string;
  listing_id: string;
  target_price: number;
  is_active: number;
  last_notified_at: string | null;
  last_triggered_price: number | null;
  last_checked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  title: string;
  message: string;
  notification_type: string;
  href: string | null;
  is_read: number;
  created_at: string;
}

export function getWishlistRows(userId: string): WishlistRow[] {
  return getDb()
    .prepare("SELECT * FROM wishlists WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as WishlistRow[];
}

export function getWishlistRow(userId: string, productId: string): WishlistRow | undefined {
  return getDb()
    .prepare("SELECT * FROM wishlists WHERE user_id = ? AND product_id = ?")
    .get(userId, productId) as WishlistRow | undefined;
}

export function getAlertRows(userId: string): PriceAlertRow[] {
  return getDb()
    .prepare("SELECT * FROM price_alerts WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as PriceAlertRow[];
}

export function getNotificationRows(userId: string, limit = 50): NotificationRow[] {
  return getDb()
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?")
    .all(userId, limit) as NotificationRow[];
}

export function getUnreadNotificationCount(userId: string): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0")
    .get(userId) as { count: number };
  return Number(row.count ?? 0);
}

export function createNotification(input: {
  userId: string;
  title: string;
  message: string;
  type: "price_alert" | "goal" | "review" | "system" | "welcome";
  href?: string | null;
  createdAt?: string;
}): string {
  const id = `ntf_${randomUUID()}`;
  getDb()
    .prepare(
      "INSERT INTO notifications (id, user_id, title, message, notification_type, href, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)",
    )
    .run(
      id,
      input.userId,
      input.title,
      input.message,
      input.type,
      input.href ?? null,
      input.createdAt ?? new Date().toISOString(),
    );
  return id;
}

export function markNotificationRead(userId: string, notificationId: string): boolean {
  const result = getDb()
    .prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?")
    .run(notificationId, userId);
  return result.changes > 0;
}

export function markAllNotificationsRead(userId: string): number {
  const result = getDb().prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0").run(userId);
  return result.changes;
}

export { getNotificationPreferences };
