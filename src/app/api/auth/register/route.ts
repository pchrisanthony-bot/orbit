import { hash } from "bcryptjs";
import { clientIp, guardMutation, jsonError, jsonOk, parseBody } from "@/lib/api/http";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { createSession } from "@/lib/auth/session";
import { createUser, findUserByEmail } from "@/lib/server/users";
import { registerSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const blocked = guardMutation(req);
  if (blocked) return blocked;

  const limit = checkRateLimit(`register:${clientIp(req)}`, 12, 10 * 60_000);
  if (!limit.allowed) {
    return jsonError(`Too many sign-up attempts. Try again in ${limit.retryAfterSeconds} seconds.`, 429);
  }

  const parsed = await parseBody(req, registerSchema);
  if ("response" in parsed) return parsed.response;
  const { name, email, password } = parsed.data;

  if (findUserByEmail(email)) {
    return jsonError("An account with this email already exists. Try signing in instead.", 409);
  }

  let user;
  try {
    const passwordHash = await hash(password, 10);
    user = createUser({ name, email, passwordHash });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/UNIQUE/i.test(message)) {
      return jsonError("An account with this email already exists. Try signing in instead.", 409);
    }
    console.error("register failed", error);
    return jsonError("We couldn't create your account right now. Please try again.", 500);
  }

  await createSession(user.id);
  return jsonOk({ user: { id: user.id, name: user.name, email: user.email } }, 201);
}
