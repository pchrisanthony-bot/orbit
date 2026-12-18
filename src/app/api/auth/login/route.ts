import { compare } from "bcryptjs";
import { clientIp, guardMutation, jsonError, jsonOk, parseBody } from "@/lib/api/http";
import { checkRateLimit, resetRateLimit } from "@/lib/api/rate-limit";
import { createSession } from "@/lib/auth/session";
import { findUserByEmail } from "@/lib/server/users";
import { loginSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;

  const parsed = await parseBody(req, loginSchema);
  if ("response" in parsed) return parsed.response;
  const { email, password } = parsed.data;

  const limitKey = `login:${clientIp(req)}:${email}`;
  const limit = checkRateLimit(limitKey, 8, 10 * 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many sign-in attempts. Try again in ${limit.retryAfterSeconds} seconds.`, 429);
  }

  const user = findUserByEmail(email);
  const valid = user ? await compare(password, user.password_hash) : false;
  if (!user || !valid) {
    // Same response either way so the endpoint doesn't reveal registered emails.
    return jsonError("Email or password is incorrect.", 401);
  }

  resetRateLimit(limitKey);
  await createSession(user.id);
  return jsonOk({ user: { id: user.id, name: user.name, email: user.email } });
}
