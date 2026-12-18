import { guardMutation, jsonOk, requireApiUser } from "@/lib/api/http";
import { checkDueQcRecheckReminders } from "@/lib/server/quick-commerce";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const result = checkDueQcRecheckReminders(auth.user.id);
  return jsonOk(result);
}
