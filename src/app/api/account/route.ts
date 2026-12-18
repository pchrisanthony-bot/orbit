import { guardMutation, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { destroySession } from "@/lib/auth/session";
import { deleteAccount, updateUserName } from "@/lib/server/users";
import { accountUpdateSchema } from "@/lib/validation";

export async function PATCH(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, accountUpdateSchema);
  if ("response" in parsed) return parsed.response;
  updateUserName(auth.user.id, parsed.data.name);
  return jsonOk({ name: parsed.data.name.trim() });
}

/** Permanently deletes the signed-in account and all of its data. */
export async function DELETE(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  deleteAccount(auth.user.id);
  await destroySession();
  return jsonOk();
}
