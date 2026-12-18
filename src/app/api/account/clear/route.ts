import { guardMutation, jsonOk, requireApiUser } from "@/lib/api/http";
import { deleteFinancialData } from "@/lib/server/users";

/**
 * Clears the user's financial records and preferences while keeping the
 * account and login. The client sends the user back to onboarding.
 */
export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  deleteFinancialData(auth.user.id);
  return jsonOk();
}
