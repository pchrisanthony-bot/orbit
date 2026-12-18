import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { getSessionUser, type AuthUser } from "@/lib/auth/session";

export function jsonError(message: string, status: number, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function jsonOk(data: Record<string, unknown> = {}, status = 200): NextResponse {
  return NextResponse.json({ ok: true, ...data }, { status });
}

/**
 * Rejects cross-origin browser mutations. Requests without an Origin header
 * (server-to-server, curl) still need a valid session cookie; combined with
 * SameSite=Lax cookies that is sufficient for this local MVP.
 */
export function guardMutation(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin) {
    const fetchSite = req.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
      return jsonError("Cross-origin request blocked.", 403);
    }
    return null;
  }
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (!host || new URL(origin).host !== host) {
      return jsonError("Cross-origin request blocked.", 403);
    }
  } catch {
    return jsonError("Invalid request origin.", 403);
  }
  return null;
}

export async function parseBody<T>(
  req: Request,
  schema: ZodType<T>,
): Promise<{ data: T } | { response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { response: jsonError("Request body must be valid JSON.", 400) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    return { response: jsonError(`${path}${issue?.message ?? "Invalid request."}`, 400) };
  }
  return { data: parsed.data };
}

export async function requireApiUser(): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const user = await getSessionUser();
  if (!user) return { response: jsonError("You need to sign in first.", 401) };
  return { user };
}

/** Returns the client IP used for auth rate limiting. */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "local";
  return req.headers.get("x-real-ip") ?? "local";
}

/** Dynamic route params helper for Next.js 16 (params is a Promise). */
export async function routeId(context: { params: Promise<{ id: string }> }): Promise<string> {
  const params = await context.params;
  return params.id;
}
