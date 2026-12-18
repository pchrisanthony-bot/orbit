import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { runMigrations } from "./migrate";
import { seedDatabase } from "./seed";

declare global {
  // eslint-disable-next-line no-var
  var __orbitDb: Database.Database | undefined;
}

export function resolveDbPath(): string {
  const configured =
    process.env.DATABASE_PATH || (process.env.VERCEL ? "/tmp/orbit.db" : "./data/orbit.db");
  return path.isAbsolute(configured) ? configured : path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
}

/**
 * Single SQLite connection for the process (reused across hot reloads in dev).
 * Tables are migrated and the demo catalogue + sample profile are seeded on
 * first access. All database access is server-side only.
 */
export function getDb(): Database.Database {
  if (globalThis.__orbitDb) return globalThis.__orbitDb;
  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  runMigrations(db);
  seedDatabase(db);
  globalThis.__orbitDb = db;
  return db;
}

/** Test helper: closes and forgets the cached connection. */
export function closeDb(): void {
  if (globalThis.__orbitDb) {
    globalThis.__orbitDb.close();
    globalThis.__orbitDb = undefined;
  }
}
