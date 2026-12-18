import { guardMutation, jsonOk, parseBody, requireApiUser } from "@/lib/api/http";
import { upsertQcItem } from "@/lib/server/quick-commerce";
import { qcItemCreateSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;

  const parsed = await parseBody(req, qcItemCreateSchema);
  if ("response" in parsed) return parsed.response;

  const item = upsertQcItem(auth.user.id, parsed.data);
  return jsonOk({ item }, 201);
}
