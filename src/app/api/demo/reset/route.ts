import { guardMutation, jsonError, jsonOk, requireApiUser } from "@/lib/api/http";
import { createSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { resetDemoUser } from "@/lib/db/seed";

/**
 * Restores the bundled demo account to its original seeded state. Only the
 * demo account itself may call this; resets the sample profile, goals,
 * wishlist, alerts, notifications and every simulated price history.
 */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  if (auth.user.email !== "demo@orbit.money") {
    return jsonError("Only the demo account can be reset to sample data.", 403);
  }

  const db = getDb();
  resetDemoUser(db);
  // Deleting the demo user cascaded its sessions, so establish a fresh one.
  await createSession("usr_demo");
  return jsonOk({ reset: true });
}
