import { guardMutation, jsonOk } from "@/lib/api/http";
import { destroySession } from "@/lib/auth/session";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  await destroySession();
  return jsonOk();
}
