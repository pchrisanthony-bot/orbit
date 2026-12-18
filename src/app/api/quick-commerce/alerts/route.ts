import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { createQcAlert } from "@/lib/server/quick-commerce";
import { qcAlertCreateSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, qcAlertCreateSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const alert = createQcAlert(auth.user.id, parsed.data);
    return jsonOk({ alert }, 201);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not create alert.", 400);
  }
}
