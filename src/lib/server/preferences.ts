import { getDb } from "@/lib/db/client";
import type { ShoppingPreferences } from "@/lib/catalog/types";
import { EMPTY_SHOPPING_PREFERENCES } from "@/lib/catalog/types";

export interface NotificationPreferences {
  priceAlerts: boolean;
  goalUpdates: boolean;
  monthlyReview: boolean;
  emailAlerts: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  priceAlerts: true,
  goalUpdates: true,
  monthlyReview: true,
  emailAlerts: false,
};

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string") return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function getShoppingPreferences(userId: string): ShoppingPreferences {
  const row = getDb()
    .prepare("SELECT * FROM shopping_preferences WHERE user_id = ?")
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) return { ...EMPTY_SHOPPING_PREFERENCES };
  const genderOptions = ["any", "men", "women", "unisex"];
  const conditionOptions = ["any", "new", "refurbished"];
  return {
    categories: parseJson<string[]>(row.categories_json, []),
    brands: parseJson<string[]>(row.brands_json, []),
    retailers: parseJson<string[]>(row.retailers_json, []),
    colors: parseJson<string[]>(row.colors_json, []),
    sizes: parseJson<Record<string, string>>(row.sizes_json, {}),
    gender: genderOptions.includes(String(row.gender)) ? (row.gender as ShoppingPreferences["gender"]) : "any",
    minPrice: row.min_price === null || row.min_price === undefined ? null : Number(row.min_price),
    maxPrice: row.max_price === null || row.max_price === undefined ? null : Number(row.max_price),
    minRating: row.min_rating === null || row.min_rating === undefined ? null : Number(row.min_rating),
    condition: conditionOptions.includes(String(row.condition))
      ? (row.condition as ShoppingPreferences["condition"])
      : "any",
  };
}

export function saveShoppingPreferences(userId: string, prefs: ShoppingPreferences): void {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO shopping_preferences (user_id, categories_json, brands_json, retailers_json, colors_json, sizes_json, gender, min_price, max_price, min_rating, condition, updated_at)
       VALUES (@user_id, @categories_json, @brands_json, @retailers_json, @colors_json, @sizes_json, @gender, @min_price, @max_price, @min_rating, @condition, @updated_at)
       ON CONFLICT(user_id) DO UPDATE SET
         categories_json = excluded.categories_json, brands_json = excluded.brands_json,
         retailers_json = excluded.retailers_json, colors_json = excluded.colors_json,
         sizes_json = excluded.sizes_json, gender = excluded.gender, min_price = excluded.min_price,
         max_price = excluded.max_price, min_rating = excluded.min_rating, condition = excluded.condition,
         updated_at = excluded.updated_at`,
    )
    .run({
      user_id: userId,
      categories_json: JSON.stringify(prefs.categories),
      brands_json: JSON.stringify(prefs.brands),
      retailers_json: JSON.stringify(prefs.retailers),
      colors_json: JSON.stringify(prefs.colors),
      sizes_json: JSON.stringify(prefs.sizes),
      gender: prefs.gender,
      min_price: prefs.minPrice,
      max_price: prefs.maxPrice,
      min_rating: prefs.minRating,
      condition: prefs.condition,
      updated_at: now,
    });
}

export function getNotificationPreferences(userId: string): NotificationPreferences {
  const row = getDb()
    .prepare("SELECT * FROM notification_preferences WHERE user_id = ?")
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  return {
    priceAlerts: Boolean(row.price_alerts),
    goalUpdates: Boolean(row.goal_updates),
    monthlyReview: Boolean(row.monthly_review),
    emailAlerts: Boolean(row.email_alerts),
  };
}

export function saveNotificationPreferences(userId: string, prefs: NotificationPreferences): void {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO notification_preferences (user_id, price_alerts, goal_updates, monthly_review, email_alerts, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         price_alerts = excluded.price_alerts, goal_updates = excluded.goal_updates,
         monthly_review = excluded.monthly_review, email_alerts = excluded.email_alerts,
         updated_at = excluded.updated_at`,
    )
    .run(
      userId,
      prefs.priceAlerts ? 1 : 0,
      prefs.goalUpdates ? 1 : 0,
      prefs.monthlyReview ? 1 : 0,
      prefs.emailAlerts ? 1 : 0,
      now,
    );
}

/** Reminder: email delivery needs an email provider and is never claimed as live. */
export const EMAIL_DELIVERY_CONFIGURED = Boolean(process.env.EMAIL_PROVIDER_API_KEY);
