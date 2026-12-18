import { guardMutation, jsonOk, requireApiUser } from "@/lib/api/http";
import { markAllNotificationsRead } from "@/lib/server/portfolio";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const updated = markAllNotificationsRead(auth.user.id);
  return jsonOk({ updated });
}
