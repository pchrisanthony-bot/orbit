import { guardMutation, jsonError, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { recordQcObservation } from "@/lib/server/quick-commerce";
import { qcObservationCreateSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, qcObservationCreateSchema);
  if ("response" in parsed) return parsed.response;

  if (!parsed.data.itemId && !parsed.data.productName) {
    return jsonError("Select an existing product or enter a product name.", 400);
  }

  try {
    const result = recordQcObservation(auth.user.id, parsed.data);
    return jsonOk(result, 201);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save price observation.", 400);
  }
}
