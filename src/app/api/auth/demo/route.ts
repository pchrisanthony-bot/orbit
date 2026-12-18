import { clientIp, guardMutation, jsonError, jsonOk } from "@/lib/api/http";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { createSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { resetDemoUser } from "@/lib/db/seed";

const DEMO_USER_ID = "usr_demo";

/**
 * One-click access to the seeded demo account. If the demo account was reset
 * or is missing, it is recreated with its seeded sample data.
 */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;

  const limit = checkRateLimit(`demo:${clientIp(req)}`, 20, 10 * 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many attempts. Try again in ${limit.retryAfterSeconds} seconds.`, 429);
  }

  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(DEMO_USER_ID);
  if (!existing) {
    resetDemoUser(db);
  }
  await createSession(DEMO_USER_ID);
  return jsonOk({ user: { id: DEMO_USER_ID } });
}
