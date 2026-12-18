import { getDb, closeDb } from "@/lib/db/client";
import { ensureUserPreferenceRows } from "@/lib/db/seed";
import { randomUUID } from "node:crypto";

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

export function findUserByEmail(email: string): UserRecord | undefined {
  return getDb()
    .prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE")
    .get(email.trim()) as UserRecord | undefined;
}

export function findUserById(id: string): UserRecord | undefined {
  return getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRecord | undefined;
}

export function createUser(input: { name: string; email: string; passwordHash: string }): UserRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const user: UserRecord = {
    id: `usr_${randomUUID()}`,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    password_hash: input.passwordHash,
    created_at: now,
    updated_at: now,
  };
  const create = db.transaction(() => {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(user.id, user.name, user.email, user.password_hash, user.created_at, user.updated_at);
    ensureUserPreferenceRows(db, user.id);
  });
  create();
  return user;
}

export function updateUserName(userId: string, name: string): void {
  getDb()
    .prepare("UPDATE users SET name = ?, updated_at = ? WHERE id = ?")
    .run(name.trim(), new Date().toISOString(), userId);
}

/** Deletes the account and every user-owned row (FK cascades). */
export function deleteAccount(userId: string): void {
  getDb().prepare("DELETE FROM users WHERE id = ?").run(userId);
}

/**
 * Removes financial records while keeping the account. Used by
 * Settings → "Delete my financial data".
 */
export function deleteFinancialData(userId: string): void {
  const db = getDb();
  const remove = db.transaction(() => {
    for (const table of [
      "qc_alerts",
      "qc_observations",
      "qc_items",
      "price_alerts",
      "wishlists",
      "transactions",
      "goals",
      "allocation_preferences",
      "notifications",
    ]) {
      db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
    }
    db.prepare("DELETE FROM profiles WHERE user_id = ?").run(userId);
    db.prepare(
      `UPDATE shopping_preferences SET categories_json = '[]', brands_json = '[]', retailers_json = '[]', colors_json = '[]', sizes_json = '{}', gender = 'any', min_price = NULL, max_price = NULL, min_rating = NULL, condition = 'any', updated_at = ? WHERE user_id = ?`,
    ).run(new Date().toISOString(), userId);
    db.prepare(
      "UPDATE notification_preferences SET price_alerts = 1, goal_updates = 1, monthly_review = 1, email_alerts = 0, updated_at = ? WHERE user_id = ?",
    ).run(new Date().toISOString(), userId);
  });
  remove();
}

export { closeDb };
