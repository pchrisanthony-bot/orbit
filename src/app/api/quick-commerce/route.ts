import { jsonOk, requireApiUser } from "@/lib/api/http";
import { getQuickCommerceWorkspace } from "@/lib/server/quick-commerce";

export async function GET() {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const workspace = getQuickCommerceWorkspace(auth.user.id);
  return jsonOk(workspace);
}
