import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/db/client";

export const SESSION_COOKIE = "orbit_session";
const SESSION_DAYS = 30;
const DAY_MS = 86_400_000;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

interface SessionRow {
  user_id: string;
  name: string;
  email: string;
  created_at: string;
  expires_at: string;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function vercelDemoSecret(): string {
  return process.env.APP_SECRET || process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_PROJECT_ID || "";
}

function signDemoToken(nonce: string, expMs: number, secret: string): string {
  const payload = `demo.${nonce}.${expMs}`;
  const sig = createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function verifyDemoToken(token: string, secret: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "demo") return false;
  const [, nonce, expRaw, sig] = parts;
  const expMs = Number(expRaw);
  if (!nonce || !Number.isFinite(expMs) || expMs <= Date.now()) return false;
  const expected = createHmac("sha256", secret).update(`demo.${nonce}.${expRaw}`).digest("hex");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  return sigBuf.length === expBuf.length && timingSafeEqual(sigBuf, expBuf);
}

/** Creates a server-side session and sets an HttpOnly, SameSite=Lax cookie. */
export async function createSession(userId: string): Promise<void> {
  const db = getDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * DAY_MS);
  const demoSecret = process.env.VERCEL && userId === "usr_demo" ? vercelDemoSecret() : "";
  const token = demoSecret
    ? signDemoToken(randomBytes(16).toString("hex"), expiresAt.getTime(), demoSecret)
    : randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now.toISOString());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
    hashToken(token),
    userId,
    expiresAt.toISOString(),
    now.toISOString(),
  );
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: Boolean(process.env.VERCEL) || (process.env.NEXT_PUBLIC_APP_URL ?? "").startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
  }
  store.delete(SESSION_COOKIE);
}

/** Returns the signed-in user for this request, or null. Cached per request. */
export const getSessionUser = cache(async (): Promise<AuthUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT s.user_id, u.name, u.email, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hashToken(token), new Date().toISOString()) as SessionRow | undefined;
  if (row) {
    return { id: row.user_id, name: row.name, email: row.email, createdAt: row.created_at };
  }
  // On Vercel serverless, separate route lambdas have separate /tmp SQLite files.
  // Verify signed demo cookie so demo navigation works across functions.
  const demoSecret = process.env.VERCEL ? vercelDemoSecret() : "";
  if (demoSecret && verifyDemoToken(token, demoSecret)) {
    const demoUser = db
      .prepare("SELECT id, name, email, created_at FROM users WHERE id = 'usr_demo'")
      .get() as { id: string; name: string; email: string; created_at: string } | undefined;
    if (demoUser) {
      return { id: demoUser.id, name: demoUser.name, email: demoUser.email, createdAt: demoUser.created_at };
    }
  }
  return null;
});

/** Page guard: redirects to /login when unauthenticated. */
export async function requireUser(): Promise<AuthUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** API guard: returns null and lets the route respond with 401. */
export async function getApiUser(): Promise<AuthUser | null> {
  return getSessionUser();
}
