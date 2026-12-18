import { guardMutation, jsonOk, requireApiUser } from "@/lib/api/http";
import { evaluateAlertsForUser } from "@/lib/server/alerts";

/** Re-checks every active alert against current (demo) listing prices. */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const result = evaluateAlertsForUser(auth.user.id);
  return jsonOk({ result });
}
