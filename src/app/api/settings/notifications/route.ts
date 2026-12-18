import { guardMutation, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { saveNotificationPreferences } from "@/lib/server/preferences";
import { notificationPreferencesSchema } from "@/lib/validation";

export async function PUT(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, notificationPreferencesSchema);
  if ("response" in parsed) return parsed.response;
  saveNotificationPreferences(auth.user.id, parsed.data);
  return jsonOk({ preferences: parsed.data });
}
