import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { saveShoppingPreferences } from "@/lib/server/preferences";
import { shoppingPreferencesSchema } from "@/lib/validation";

export async function PUT(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, shoppingPreferencesSchema);
  if ("response" in parsed) return parsed.response;
  const prefs = parsed.data;
  if (prefs.minPrice !== null && prefs.maxPrice !== null && prefs.minPrice > prefs.maxPrice) {
    return jsonError("Minimum price can't be higher than maximum price.", 400);
  }
  saveShoppingPreferences(auth.user.id, prefs);
  return jsonOk();
}
