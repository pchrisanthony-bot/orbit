import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

/**
 * The session cookie lives in next/headers. Route handlers are invoked directly
 * with Request objects, so a tiny in-memory cookie jar stands in for the Next
 * request context.
 */
const jar = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = jar.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string) => {
      jar.cookies.set(name, value);
    },
    delete: (name: string) => {
      jar.cookies.delete(name);
    },
  }),
}));

// React.cache memoises per server request in Next; outside a request each call
// should read the current cookie jar instead.
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, cache: <T,>(fn: T): T => fn };
});

import { POST as registerPOST } from "@/app/api/auth/register/route";
import { POST as loginPOST } from "@/app/api/auth/login/route";
import { POST as demoLoginPOST } from "@/app/api/auth/demo/route";
import { POST as logoutPOST } from "@/app/api/auth/logout/route";
import { PUT as profilePUT } from "@/app/api/profile/route";
import { PUT as allocationPUT, DELETE as allocationDELETE } from "@/app/api/allocation/route";
import { POST as goalsPOST } from "@/app/api/goals/route";
import { PATCH as goalPATCH, DELETE as goalDELETE } from "@/app/api/goals/[id]/route";
import { POST as goalContributePOST } from "@/app/api/goals/[id]/contribute/route";
import { POST as transactionsPOST } from "@/app/api/transactions/route";
import { DELETE as transactionDELETE } from "@/app/api/transactions/[id]/route";
import { POST as wishlistPOST } from "@/app/api/wishlist/route";
import {
  PATCH as wishlistPATCH,
  DELETE as wishlistDELETE,
} from "@/app/api/wishlist/[id]/route";
import { POST as wishlistConvertPOST } from "@/app/api/wishlist/[id]/convert/route";
import { POST as alertsPOST } from "@/app/api/alerts/route";
import { PATCH as alertPATCH, DELETE as alertDELETE } from "@/app/api/alerts/[id]/route";
import { POST as alertsCheckPOST } from "@/app/api/alerts/check/route";
import { POST as purchasesPOST } from "@/app/api/purchases/route";
import { POST as demoRefreshPOST } from "@/app/api/demo/refresh/route";
import { POST as demoResetPOST } from "@/app/api/demo/reset/route";
import { PATCH as accountPATCH, DELETE as accountDELETE } from "@/app/api/account/route";
import { POST as accountClearPOST } from "@/app/api/account/clear/route";

import { closeDb, getDb } from "@/lib/db/client";
import { SESSION_COOKIE, getSessionUser } from "@/lib/auth/session";
import {
  getPlanContext,
  getProfile,
  getGoals,
  getTransactionsForMonth,
} from "@/lib/server/plan";
import { getProductView, getProductViews } from "@/lib/server/catalog";
import {
  getUnreadNotificationCount,
  getWishlistRow,
  getWishlistRows,
} from "@/lib/server/portfolio";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  getNotificationPreferences,
  getShoppingPreferences,
  saveNotificationPreferences,
} from "@/lib/server/preferences";
import { findUserById } from "@/lib/server/users";
import { addMonths, toDateKey } from "@/lib/format";
import { DEMO_ALLOCATIONS, DEMO_SPENT, demoProfile } from "../unit/helpers";

type Json = Record<string, any>;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const futureDate = (months: number) => toDateKey(addMonths(new Date(), months));

function jsonRequest(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(`http://localhost:3000${url}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson(res: Response): Promise<Json> {
  return (await res.json()) as Json;
}

let tempDir = "";
let dbCounter = 0;

beforeAll(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-it-"));
});

beforeEach(() => {
  closeDb();
  dbCounter += 1;
  process.env.DATABASE_PATH = path.join(tempDir, `orbit-test-${dbCounter}.db`);
  jar.cookies.clear();
  (globalThis as { __orbitRateLimit?: Map<string, unknown> }).__orbitRateLimit?.clear();
});

afterAll(() => {
  closeDb();
  delete process.env.DATABASE_PATH;
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup of the temp directory on Windows.
  }
});

async function registerUser(overrides: Partial<{ name: string; email: string; password: string }> = {}) {
  const input = {
    name: "Priya Sharma",
    email: "priya@example.com",
    password: "OrbitTest#2026",
    ...overrides,
  };
  const res = await registerPOST(jsonRequest("/api/auth/register", "POST", input));
  return { res, input };
}

async function demoLogin(): Promise<void> {
  jar.cookies.clear();
  const res = await demoLoginPOST(jsonRequest("/api/auth/demo", "POST"));
  expect(res.status).toBe(200);
}

// ── Auth & account ──────────────────────────────────────────────────────────

describe("auth and account", () => {
  it("registers a user, normalises email, starts a session and creates preference rows", async () => {
    const { res } = await registerUser({ name: "  Priya Sharma  ", email: "  Priya@Example.COM " });
    expect(res.status).toBe(201);
    const body = await readJson(res);
    expect(body.ok).toBe(true);
    expect(body.user).toMatchObject({ name: "Priya Sharma", email: "priya@example.com" });
    expect(body.user.id).toMatch(/^usr_/);

    const token = jar.cookies.get(SESSION_COOKIE);
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    const stored = getDb()
      .prepare("SELECT token_hash, user_id, expires_at FROM sessions WHERE user_id = ?")
      .get(body.user.id) as { token_hash: string; expires_at: string };
    expect(stored.token_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.token_hash).not.toBe(token);

    const session = await getSessionUser();
    expect(session).toMatchObject({ id: body.user.id, name: "Priya Sharma", email: "priya@example.com" });
    expect(getNotificationPreferences(body.user.id)).toEqual(DEFAULT_NOTIFICATION_PREFERENCES);
    expect(getShoppingPreferences(body.user.id).categories).toEqual([]);

    const duplicate = await registerUser({ email: "PRIYA@example.com" });
    expect(duplicate.res.status).toBe(409);
    expect((await readJson(duplicate.res)).error).toBe(
      "An account with this email already exists. Try signing in instead.",
    );
  });

  it("validates input and handles wrong, missing and valid credentials", async () => {
    const invalid = await registerUser({ email: "not-an-email" });
    expect(invalid.res.status).toBe(400);
    expect((await readJson(invalid.res)).error).toBe("email: Enter a valid email address");

    const weak = await registerUser({ email: "weak@example.com", password: "short1" });
    expect(weak.res.status).toBe(400);
    expect((await readJson(weak.res)).error).toContain("Use at least 8 characters");

    const unauth = await profilePUT(jsonRequest("/api/profile", "PUT", {}));
    expect(unauth.status).toBe(401);
    expect((await readJson(unauth)).error).toBe("You need to sign in first.");

    jar.cookies.clear();
    await registerUser({ email: "priya@example.com" });
    jar.cookies.clear();

    const wrong = await loginPOST(
      jsonRequest("/api/auth/login", "POST", { email: "priya@example.com", password: "WrongPass#1" }),
    );
    expect(wrong.status).toBe(401);
    expect((await readJson(wrong)).error).toBe("Email or password is incorrect.");
    expect(jar.cookies.has(SESSION_COOKIE)).toBe(false);

    const unknown = await loginPOST(
      jsonRequest("/api/auth/login", "POST", { email: "nobody@example.com", password: "OrbitTest#2026" }),
    );
    expect(unknown.status).toBe(401);
    expect((await readJson(unknown)).error).toBe("Email or password is incorrect.");

    const ok = await loginPOST(
      jsonRequest("/api/auth/login", "POST", { email: "PRIYA@example.com", password: "OrbitTest#2026" }),
    );
    expect(ok.status).toBe(200);
    expect((await readJson(ok)).user).toMatchObject({ name: "Priya Sharma", email: "priya@example.com" });
    expect(jar.cookies.has(SESSION_COOKIE)).toBe(true);
    expect(await getSessionUser()).toMatchObject({ email: "priya@example.com" });
  });

  it("signs into the demo account, updates the account name and logs out", async () => {
    await demoLogin();
    const session = await getSessionUser();
    expect(session).toMatchObject({ id: "usr_demo", name: "Aarav Mehta", email: "demo@orbit.money" });

    const patched = await accountPATCH(jsonRequest("/api/account", "PATCH", { name: "  Aarav M  " }));
    expect(patched.status).toBe(200);
    expect(await readJson(patched)).toMatchObject({ ok: true, name: "Aarav M" });
    expect((await getSessionUser())?.name).toBe("Aarav M");

    const logout = await logoutPOST(jsonRequest("/api/auth/logout", "POST"));
    expect(logout.status).toBe(200);
    expect(jar.cookies.has(SESSION_COOKIE)).toBe(false);
    expect(await getSessionUser()).toBeNull();
    const remaining = getDb()
      .prepare("SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?")
      .get("usr_demo") as { count: number };
    expect(remaining.count).toBe(0);
  });

  it("blocks cross-origin mutations (Origin and Sec-Fetch-Site)", async () => {
    await demoLogin();
    const profile = demoProfile();

    const badOrigin = await profilePUT(
      jsonRequest(
        "/api/profile",
        "PUT",
        { profile },
        { origin: "https://evil.example", host: "localhost:3000" },
      ),
    );
    expect(badOrigin.status).toBe(403);
    expect((await readJson(badOrigin)).error).toBe("Cross-origin request blocked.");

    const crossSite = await profilePUT(
      jsonRequest("/api/profile", "PUT", { profile }, { "sec-fetch-site": "cross-site" }),
    );
    expect(crossSite.status).toBe(403);

    // Same-origin metadata without an Origin header passes the guard and reaches auth.
    jar.cookies.clear();
    const sameOrigin = await profilePUT(
      jsonRequest("/api/profile", "PUT", { profile }, { "sec-fetch-site": "same-origin" }),
    );
    expect(sameOrigin.status).toBe(401);
  });

  it("deletes the account, its data and its session", async () => {
    const { res } = await registerUser();
    const { user } = await readJson(res);
    jar.cookies.clear();
    await loginPOST(
      jsonRequest("/api/auth/login", "POST", { email: "priya@example.com", password: "OrbitTest#2026" }),
    );
    expect(await getSessionUser()).not.toBeNull();

    // Give the account some data first.
    await profilePUT(jsonRequest("/api/profile", "PUT", { profile: demoProfile(), complete: true }));
    expect(getPlanContext(user.id)).not.toBeNull();

    const deleted = await accountDELETE(jsonRequest("/api/account", "DELETE"));
    expect(deleted.status).toBe(200);
    expect(jar.cookies.has(SESSION_COOKIE)).toBe(false);
    expect(await getSessionUser()).toBeNull();
    expect(findUserById(user.id)).toBeUndefined();
    expect(getProfile(user.id)).toBeNull();
    const sessions = getDb()
      .prepare("SELECT COUNT(*) AS count FROM sessions WHERE user_id = ?")
      .get(user.id) as { count: number };
    expect(sessions.count).toBe(0);
  });

  it("clears financial data while keeping the account and login", async () => {
    await demoLogin();
    const cleared = await accountClearPOST(jsonRequest("/api/account/clear", "POST"));
    expect(cleared.status).toBe(200);
    expect((await readJson(cleared)).ok).toBe(true);

    expect((await getSessionUser())?.id).toBe("usr_demo");
    expect(findUserById("usr_demo")).toBeDefined();
    expect(getProfile("usr_demo")).toBeNull();
    expect(getGoals("usr_demo")).toEqual([]);
    expect(getWishlistRows("usr_demo")).toEqual([]);
    expect(getPlanContext("usr_demo")).toBeNull();
    expect(getProductViews("usr_demo").products).toEqual([]);
  });

  it("restricts demo reset to the demo account", async () => {
    await registerUser();
    const res = await demoResetPOST(jsonRequest("/api/demo/reset", "POST"));
    expect(res.status).toBe(403);
    expect((await readJson(res)).error).toBe("Only the demo account can be reset to sample data.");
  });
});

// ── Financial plan & budget recalculation ───────────────────────────────────

describe("financial plan and budget recalculation", () => {
  it("serves the seeded demo plan and category envelopes from SQLite", async () => {
    await demoLogin();
    const context = getPlanContext("usr_demo")!;
    expect(context.summary.income.reliable).toBe(65_000);
    expect(context.summary.essentials.total).toBe(36_140);
    expect(context.summary.debt.total).toBe(5_000);
    expect(context.summary.savings.plannedSavings).toBe(9_750);
    expect(context.summary.safetyBuffer).toBe(2_000);
    expect(context.summary.availableToSpend).toBe(12_110);
    expect(context.summary.isOvercommitted).toBe(false);
    expect(context.goals.map((goal) => goal.id).sort()).toEqual(["goal_demo_japan", "goal_demo_laptop"]);

    const byKey = Object.fromEntries(context.allocation.categories.map((category) => [category.key, category]));
    for (const [key, allocated] of Object.entries(DEMO_ALLOCATIONS)) {
      expect(byKey[key].allocated, key).toBe(allocated);
    }
    expect(byKey.clothing).toMatchObject({ spent: DEMO_SPENT.clothing, remaining: 1_365, overSpent: 0 });
    expect(byKey.dining).toMatchObject({ spent: DEMO_SPENT.dining, remaining: 359, overSpent: 0 });
    expect(byKey.entertainment).toMatchObject({ spent: DEMO_SPENT.entertainment, remaining: 872, overSpent: 0 });
    expect(byKey.electronics).toMatchObject({ spent: 0, remaining: 1_260 });
    expect(context.allocation.remainingTotal).toBe(9_211);
    expect(context.allocation.source).toBe("suggested");
  });

  it("saves the onboarding profile, recalculates on edits and rejects invalid updates", async () => {
    const { res } = await registerUser();
    const { user } = await readJson(res);

    const saved = await profilePUT(
      jsonRequest("/api/profile", "PUT", { profile: demoProfile(), complete: true }),
    );
    expect(saved.status).toBe(200);
    expect(await readJson(saved)).toMatchObject({
      ok: true,
      complete: true,
      summary: {
        reliableIncome: 65_000,
        availableToSpend: 12_110,
        plannedSavings: 9_750,
        isOvercommitted: false,
      },
    });
    expect(getProfile(user.id)?.complete).toBe(true);
    // A new account has no recorded lifestyle spend yet, so the full clothing envelope is left.
    expect(getPlanContext(user.id)?.allocation.categories.find((c) => c.key === "clothing")).toMatchObject({
      allocated: 1_865,
      spent: 0,
      remaining: 1_865,
    });
    const welcome = getDb()
      .prepare("SELECT title, message FROM notifications WHERE user_id = ? AND title = ?")
      .get(user.id, "Your ORBIT plan is live") as { title: string; message: string } | undefined;
    expect(welcome?.message).toContain("₹12,110 safe to spend");

    // Raise rent by ₹4,000 — safe-to-spend must recalculate and persist.
    const raised = await profilePUT(
      jsonRequest("/api/profile", "PUT", { profile: demoProfile({ rent: 22_000 }), complete: true }),
    );
    expect(raised.status).toBe(200);
    expect(await readJson(raised)).toMatchObject({
      complete: true,
      summary: { availableToSpend: 8_110, isOvercommitted: false },
    });
    expect(getProfile(user.id)?.profile.rent).toBe(22_000);

    // Income change flows through savings percentage and safe-to-spend.
    const raise = await profilePUT(
      jsonRequest("/api/profile", "PUT", { profile: demoProfile({ monthlyTakeHome: 75_000 }) }),
    );
    expect(raise.status).toBe(200);
    expect(await readJson(raise)).toMatchObject({
      complete: true,
      summary: { reliableIncome: 75_000, plannedSavings: 11_250, availableToSpend: 20_610 },
    });

    // A new onboarding notification is not duplicated on later edits.
    const welcomeCount = getDb()
      .prepare("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND title = ?")
      .get(user.id, "Your ORBIT plan is live") as { count: number };
    expect(welcomeCount.count).toBe(1);

    const noIncome = await profilePUT(
      jsonRequest("/api/profile", "PUT", {
        profile: demoProfile({ monthlyTakeHome: 0, additionalIncome: 0 }),
        complete: true,
      }),
    );
    expect(noIncome.status).toBe(400);
    expect((await readJson(noIncome)).error).toBe(
      "Add your monthly take-home pay (or reliable additional income) before finishing onboarding.",
    );

    const tooMuchSavings = await profilePUT(
      jsonRequest("/api/profile", "PUT", { profile: demoProfile({ savingsValue: 120 }) }),
    );
    expect(tooMuchSavings.status).toBe(400);
    expect((await readJson(tooMuchSavings)).error).toBe(
      "Your savings percentage can't be more than 100% of income.",
    );

    const badShape = await profilePUT(jsonRequest("/api/profile", "PUT", { profile: { rent: 100 } }));
    expect(badShape.status).toBe(400);
    expect((await readJson(badShape)).error).toContain("profile.monthlyTakeHome");
    // Rejected requests left the stored plan untouched.
    expect(getProfile(user.id)?.profile.monthlyTakeHome).toBe(75_000);
  });

  it("persists a custom allocation, validates it and resets to suggested", async () => {
    await demoLogin();
    const save = await allocationPUT(
      jsonRequest("/api/allocation", "PUT", {
        weights: { clothing: 2, dining: 1, electronics: 1, unallocated: 0 },
      }),
    );
    expect(save.status).toBe(200);
    expect(await readJson(save)).toMatchObject({ ok: true, source: "custom" });

    let context = getPlanContext("usr_demo")!;
    expect(context.customAllocation).toMatchObject({
      clothing: 0.5,
      dining: 0.25,
      electronics: 0.25,
      unallocated: 0,
      footwear: 0,
    });
    let byKey = Object.fromEntries(context.allocation.categories.map((category) => [category.key, category]));
    // Largest-remainder split: electronics comes before dining in category order, so it takes the odd rupee.
    expect(byKey.clothing).toMatchObject({ allocated: 6_055, spent: 500, remaining: 5_555 });
    expect(byKey.dining).toMatchObject({ allocated: 3_027, spent: 1_900, remaining: 1_127 });
    expect(byKey.electronics).toMatchObject({ allocated: 3_028, spent: 0, remaining: 3_028 });
    expect(byKey.entertainment).toMatchObject({ allocated: 0, spent: 499, overSpent: 499, remaining: 0 });
    expect(context.allocation.source).toBe("custom");
    expect(context.allocation.remainingTotal).toBe(9_710);

    // Shopping views immediately reflect the new category envelopes.
    const tee = getProductView("usr_demo", "meridian-oversized-tee").product!;
    expect(tee.budget.allocated).toBe(6_055);
    expect(tee.budget.remainingBefore).toBe(5_555);

    const empty = await allocationPUT(jsonRequest("/api/allocation", "PUT", { weights: {} }));
    expect(empty.status).toBe(400);
    expect((await readJson(empty)).error).toBe("Allocate at least some of your flexible pool to one category.");

    const reset = await allocationDELETE(jsonRequest("/api/allocation", "DELETE"));
    expect(reset.status).toBe(200);
    expect(await readJson(reset)).toMatchObject({ source: "suggested" });

    context = getPlanContext("usr_demo")!;
    expect(context.customAllocation).toBeNull();
    byKey = Object.fromEntries(context.allocation.categories.map((category) => [category.key, category]));
    expect(byKey.clothing).toMatchObject({ allocated: 1_865, remaining: 1_365 });
    expect(context.allocation.source).toBe("suggested");
  });
});

// ── Goals & recorded spending ───────────────────────────────────────────────

describe("goals and recorded spending", () => {
  it("creates, edits, contributes to and deletes a savings goal", async () => {
    await demoLogin();
    const targetDate = futureDate(10);
    const invalid = await goalsPOST(
      jsonRequest("/api/goals", "POST", { name: "Trip", targetAmount: 0 }),
    );
    expect(invalid.status).toBe(400);
    expect((await readJson(invalid)).error).toBe("targetAmount: Target amount must be more than zero");

    const created = await goalsPOST(
      jsonRequest("/api/goals", "POST", {
        name: "Japan Trip",
        targetAmount: 60_000,
        monthlyContribution: 3_000,
        targetDate,
        priority: "high",
        category: "travel",
      }),
    );
    expect(created.status).toBe(201);
    const goalId = (await readJson(created)).goal.id as string;
    let goal = getGoals("usr_demo").find((item) => item.id === goalId)!;
    expect(goal).toMatchObject({
      name: "Japan Trip",
      targetAmount: 60_000,
      currentAmount: 0,
      monthlyContribution: 3_000,
      targetDate,
      priority: "high",
      category: "travel",
    });
    // High-priority goals sort first (the seeded high-priority trip is older); within a tier, oldest first.
    const ordered = getGoals("usr_demo");
    expect(ordered.map((item) => item.priority)).toEqual(["high", "high", "medium"]);
    expect(ordered[0].id).toBe("goal_demo_japan");
    expect(ordered[1].id).toBe(goalId);

    const patched = await goalPATCH(
      jsonRequest(`/api/goals/${goalId}`, "PATCH", {
        name: "Japan Trip 2027",
        targetAmount: 80_000,
        monthlyContribution: 4_000,
      }),
      ctx(goalId),
    );
    expect(patched.status).toBe(200);
    goal = getGoals("usr_demo").find((item) => item.id === goalId)!;
    expect(goal).toMatchObject({
      name: "Japan Trip 2027",
      targetAmount: 80_000,
      monthlyContribution: 4_000,
      targetDate,
      priority: "high",
      category: "travel",
    });

    const invalidPatch = await goalPATCH(
      jsonRequest(`/api/goals/${goalId}`, "PATCH", { currentAmount: 90_000 }),
      ctx(goalId),
    );
    expect(invalidPatch.status).toBe(400);
    expect((await readJson(invalidPatch)).error).toBe(
      "Amount already saved can't exceed the goal target.",
    );

    const first = await goalContributePOST(
      jsonRequest(`/api/goals/${goalId}/contribute`, "POST", { amount: 50_000 }),
      ctx(goalId),
    );
    expect(first.status).toBe(200);
    expect(await readJson(first)).toMatchObject({
      ok: true,
      goalId,
      currentAmount: 50_000,
      contributed: 50_000,
      remaining: 30_000,
      completed: false,
    });
    expect(getGoals("usr_demo").find((item) => item.id === goalId)?.currentAmount).toBe(50_000);
    expect(getUnreadNotificationCount("usr_demo")).toBe(1);

    // Over-contributing is capped at the remaining target and completes the goal.
    const second = await goalContributePOST(
      jsonRequest(`/api/goals/${goalId}/contribute`, "POST", { amount: 45_000 }),
      ctx(goalId),
    );
    expect(second.status).toBe(200);
    expect(await readJson(second)).toMatchObject({
      goalId,
      currentAmount: 80_000,
      contributed: 30_000,
      remaining: 0,
      completed: true,
    });
    const goalTxns = getDb()
      .prepare("SELECT amount, bucket, source, description, goal_id FROM transactions WHERE goal_id = ? ORDER BY created_at ASC")
      .all(goalId) as { amount: number; bucket: string; source: string; description: string }[];
    expect(goalTxns.map((txn) => txn.amount)).toEqual([50_000, 30_000]);
    for (const txn of goalTxns) {
      expect(txn).toMatchObject({ bucket: "savings", source: "goal", description: "Japan Trip 2027 contribution" });
    }
    const completedNotice = getDb()
      .prepare("SELECT title, message, notification_type FROM notifications WHERE user_id = ? AND notification_type = 'goal'")
      .get("usr_demo") as { title: string; message: string } | undefined;
    expect(completedNotice?.title).toBe("Goal reached: Japan Trip 2027");
    expect(completedNotice?.message).toContain("₹80,000");
    expect(getUnreadNotificationCount("usr_demo")).toBe(2);

    const alreadyDone = await goalContributePOST(
      jsonRequest(`/api/goals/${goalId}/contribute`, "POST", { amount: 500 }),
      ctx(goalId),
    );
    expect(alreadyDone.status).toBe(400);
    expect((await readJson(alreadyDone)).error).toBe("This goal is already fully funded.");

    const missing = await goalContributePOST(
      jsonRequest("/api/goals/goal_missing/contribute", "POST", { amount: 500 }),
      ctx("goal_missing"),
    );
    expect(missing.status).toBe(404);

    const removed = await goalDELETE(jsonRequest(`/api/goals/${goalId}`, "DELETE"), ctx(goalId));
    expect(removed.status).toBe(200);
    expect(getGoals("usr_demo").some((item) => item.id === goalId)).toBe(false);
    const removedAgain = await goalDELETE(jsonRequest(`/api/goals/${goalId}`, "DELETE"), ctx(goalId));
    expect(removedAgain.status).toBe(404);
  });

  it("records a lifestyle expense, updates the category envelope, validates and deletes it", async () => {
    await demoLogin();
    const invalid = await transactionsPOST(
      jsonRequest("/api/transactions", "POST", { category: "dining", description: "Team dinner", amount: 0 }),
    );
    expect(invalid.status).toBe(400);
    expect((await readJson(invalid)).error).toBe("amount: Enter an amount above zero");

    const unknownCategory = await transactionsPOST(
      jsonRequest("/api/transactions", "POST", { category: "yacht", description: "Boat", amount: 100 }),
    );
    expect(unknownCategory.status).toBe(400);

    const created = await transactionsPOST(
      jsonRequest("/api/transactions", "POST", {
        category: "dining",
        description: "  Team dinner  ",
        amount: 850,
      }),
    );
    expect(created.status).toBe(201);
    const { transaction } = await readJson(created);
    expect(transaction.occurredOn).toBe(toDateKey());
    const row = getDb()
      .prepare("SELECT * FROM transactions WHERE id = ?")
      .get(transaction.id) as Record<string, unknown>;
    expect(row).toMatchObject({
      user_id: "usr_demo",
      category: "dining",
      description: "Team dinner",
      amount: 850,
      bucket: "lifestyle",
      is_essential: 0,
      goal_id: null,
      source: "manual",
    });

    let context = getPlanContext("usr_demo")!;
    let byKey = Object.fromEntries(context.allocation.categories.map((category) => [category.key, category]));
    expect(byKey.dining).toMatchObject({ allocated: 2_259, spent: 2_750, remaining: 0, overSpent: 491 });
    expect(context.allocation.remainingTotal).toBe(8_852);
    const current = getTransactionsForMonth("usr_demo", context.monthKey);
    expect(current.some((txn) => txn.id === transaction.id)).toBe(true);

    const removed = await transactionDELETE(
      jsonRequest(`/api/transactions/${transaction.id}`, "DELETE"),
      ctx(transaction.id),
    );
    expect(removed.status).toBe(200);
    context = getPlanContext("usr_demo")!;
    byKey = Object.fromEntries(context.allocation.categories.map((category) => [category.key, category]));
    expect(byKey.dining).toMatchObject({ spent: 1_900, remaining: 359, overSpent: 0 });
    expect(context.allocation.remainingTotal).toBe(9_211);

    const removedAgain = await transactionDELETE(
      jsonRequest(`/api/transactions/${transaction.id}`, "DELETE"),
      ctx(transaction.id),
    );
    expect(removedAgain.status).toBe(404);
  });
});

// ── Shopping, wishlist, alerts and purchases ────────────────────────────────

describe("shopping, wishlist, alerts and purchases", () => {
  it("enriches all demo products with budget fit, price analytics and recommendations", async () => {
    await demoLogin();
    const { products } = getProductViews("usr_demo");
    expect(products.length).toBeGreaterThanOrEqual(30);
    for (const product of products) {
      expect(product.dataSource).toBe("demo");
      expect(product.recommendation.dataSource).toBe("demo");
      for (const listing of product.listings) {
        expect(listing.dataSource).toBe("demo");
        expect(listing.stats["90"].hasData).toBe(true);
      }
    }

    const tee = getProductView("usr_demo", "meridian-oversized-tee", { includeHistory: true }).product!;
    expect(tee.totalCost).toBe(899);
    expect(tee.budget).toMatchObject({
      category: "clothing",
      label: "Clothing",
      allocated: 1_865,
      spent: 500,
      remainingBefore: 1_365,
      fits: true,
      shortfall: 0,
      remainingAfter: 466,
    });
    expect(tee.recommendation.action).toBe("BUY_NOW");
    expect(tee.recommendation.observations).toBeGreaterThanOrEqual(45);
    expect(tee.recommendation.summary).toContain("strong observed price");
    expect(tee.listings.every((listing) => (listing.history?.length ?? 0) > 0)).toBe(true);
    expect(Array.isArray(tee.listings)).toBe(true);

    const headphones = getProductView("usr_demo", "auralis-halo-anc-headphones").product!;
    expect(headphones.budget).toMatchObject({
      category: "electronics",
      allocated: 1_260,
      spent: 0,
      remainingBefore: 1_260,
      fits: false,
    });
    expect(headphones.budget.shortfall).toBe(headphones.totalCost - 1_260);
    expect(headphones.recommendation.action).toBe("TRACK_PRICE");
    expect(headphones.recommendation.withinBudget).toBe(false);
    expect(headphones.recommendation.summary).toContain("The price signal isn't the blocker — your budget is.");

    // The seeded demo wishlist and alerts are reflected on the product views.
    expect(tee.wishlisted).toBe(false);
    expect(headphones.wishlisted).toBe(true);
    expect(headphones.savedAmount).toBe(2_500);
    expect(headphones.alertCount).toBe(1);
    expect(headphones.targetPrice).toBe(7_999);
    expect(tee.suggestedTarget).toBeGreaterThan(0);
  });

  it("adds, edits, upserts and removes a wishlist item with its own target", async () => {
    await demoLogin();
    const listing = getProductView("usr_demo", "meridian-oversized-tee").product!.bestListing;
    const wantedBy = futureDate(4);

    const created = await wishlistPOST(
      jsonRequest("/api/wishlist", "POST", {
        productId: "meridian-oversized-tee",
        listingId: listing.id,
        targetPrice: 799,
        priority: "high",
        desiredDate: wantedBy,
        savedAmount: 300,
      }),
    );
    expect(created.status).toBe(201);
    const createdBody = await readJson(created);
    expect(createdBody.updated).toBe(false);
    const wishlistId = createdBody.wishlistId as string;
    expect(wishlistId).toMatch(/^wl_/);

    let view = getProductView("usr_demo", "meridian-oversized-tee").product!;
    expect(view).toMatchObject({
      wishlisted: true,
      wishlistId,
      savedAmount: 300,
      wishlistPriority: "high",
      wishlistDesiredDate: wantedBy,
      targetPrice: 799,
    });
    expect(view.recommendation.targetPrice).toBe(799);

    const patched = await wishlistPATCH(
      jsonRequest(`/api/wishlist/${wishlistId}`, "PATCH", { savedAmount: 450, targetPrice: 749 }),
      ctx(wishlistId),
    );
    expect(patched.status).toBe(200);
    view = getProductView("usr_demo", "meridian-oversized-tee").product!;
    expect(view.savedAmount).toBe(450);
    expect(view.targetPrice).toBe(749);

    // Posting the same product again upserts the existing row.
    const upserted = await wishlistPOST(
      jsonRequest("/api/wishlist", "POST", { productId: "meridian-oversized-tee", priority: "medium" }),
    );
    expect(upserted.status).toBe(200);
    expect(await readJson(upserted)).toMatchObject({ wishlistId, updated: true });
    const stored = getWishlistRow("usr_demo", "meridian-oversized-tee")!;
    expect(stored.priority).toBe("medium");
    expect(stored.saved_amount).toBe(0);
    // COALESCE keeps the earlier target price when the upsert does not send one.
    expect(stored.target_price).toBe(749);

    const missingProduct = await wishlistPOST(
      jsonRequest("/api/wishlist", "POST", { productId: "does-not-exist" }),
    );
    expect(missingProduct.status).toBe(404);

    const removed = await wishlistDELETE(jsonRequest(`/api/wishlist/${wishlistId}`, "DELETE"), ctx(wishlistId));
    expect(removed.status).toBe(200);
    view = getProductView("usr_demo", "meridian-oversized-tee").product!;
    expect(view.wishlisted).toBe(false);
    expect(getWishlistRow("usr_demo", "meridian-oversized-tee")).toBeUndefined();

    const removedAgain = await wishlistDELETE(jsonRequest(`/api/wishlist/${wishlistId}`, "DELETE"), ctx(wishlistId));
    expect(removedAgain.status).toBe(404);
  });

  it("converts a wishlist item into a savings goal using its listing cost", async () => {
    await demoLogin();
    const row = getWishlistRow("usr_demo", "auralis-halo-anc-headphones")!;
    const listing = getDb()
      .prepare("SELECT current_price, shipping_cost FROM retailer_listings WHERE id = ?")
      .get(row.listing_id) as { current_price: number; shipping_cost: number };
    const expectedTarget = Math.round(listing.current_price + listing.shipping_cost);

    const converted = await wishlistConvertPOST(
      jsonRequest(`/api/wishlist/${row.id}/convert`, "POST", { monthlyContribution: 1_500 }),
      ctx(row.id),
    );
    expect(converted.status).toBe(201);
    const body = await readJson(converted);
    expect(body).toMatchObject({
      targetAmount: expectedTarget,
      currentAmount: 2_500,
      monthlyContribution: 1_500,
      label: "Electronics",
    });
    const goal = getGoals("usr_demo").find((item) => item.id === body.goalId)!;
    expect(goal).toMatchObject({
      name: "Buy Auralis Halo ANC Headphones",
      targetAmount: expectedTarget,
      currentAmount: 2_500,
      targetDate: row.desired_date,
      monthlyContribution: 1_500,
      priority: "high",
      category: "electronics",
    });
    expect(getWishlistRow("usr_demo", "auralis-halo-anc-headphones")).toBeUndefined();
    expect(getWishlistRows("usr_demo")).toHaveLength(1);

    const again = await wishlistConvertPOST(
      jsonRequest(`/api/wishlist/${row.id}/convert`, "POST", {}),
      ctx(row.id),
    );
    expect(again.status).toBe(404);
    expect((await readJson(again)).error).toBe("Wishlist item not found.");
  });

  it("fires an alert immediately when the price is already at target and suppresses duplicates", async () => {
    await demoLogin();
    const view = getProductView("usr_demo", "volt-20000-power-bank").product!;
    const listing = view.bestListing;
    const targetPrice = view.currentPrice + 100;
    const unreadBefore = getUnreadNotificationCount("usr_demo");

    const created = await alertsPOST(
      jsonRequest("/api/alerts", "POST", {
        productId: "volt-20000-power-bank",
        listingId: listing.id,
        targetPrice,
      }),
    );
    expect(created.status).toBe(201);
    const body = await readJson(created);
    expect(body).toMatchObject({ updated: false, fired: true, notificationsCreated: 1, suppressed: 0 });
    const alertId = body.alertId as string;

    const db = getDb();
    const row = db.prepare("SELECT * FROM price_alerts WHERE id = ?").get(alertId) as Record<string, unknown>;
    expect(row).toMatchObject({
      user_id: "usr_demo",
      product_id: "volt-20000-power-bank",
      listing_id: listing.id,
      target_price: targetPrice,
      is_active: 1,
      last_triggered_price: listing.price,
    });
    expect(row.last_notified_at).toBeTruthy();
    expect(row.last_checked_at).toBeTruthy();

    const notice = db
      .prepare("SELECT * FROM notifications WHERE user_id = ? AND notification_type = 'price_alert'")
      .get("usr_demo") as Record<string, unknown>;
    expect(notice.title).toBe(`${view.name} hit your target price`);
    expect(notice.message).toContain("Simulated price data, not a live retailer offer.");
    expect(notice.message).toContain(`at or below your ₹${targetPrice.toLocaleString("en-IN")} target`);
    expect(notice.href).toBe("/shopping/volt-20000-power-bank");
    expect(getUnreadNotificationCount("usr_demo")).toBe(unreadBefore + 1);

    const afterView = getProductView("usr_demo", "volt-20000-power-bank").product!;
    expect(afterView.alertCount).toBe(1);
    expect(afterView.targetPrice).toBe(targetPrice);

    // The same check again must not create a second notification at the same price.
    const duplicate = await alertsPOST(
      jsonRequest("/api/alerts", "POST", {
        productId: "volt-20000-power-bank",
        listingId: listing.id,
        targetPrice,
      }),
    );
    expect(duplicate.status).toBe(200);
    expect(await readJson(duplicate)).toMatchObject({
      alertId,
      updated: true,
      evaluation: { checked: 1, signals: 0, notificationsCreated: 0, suppressedByPreference: 0 },
    });
    const noticeCount = db
      .prepare("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND notification_type = 'price_alert'")
      .get("usr_demo") as { count: number };
    expect(noticeCount.count).toBe(1);
  });

  it("keeps quiet alerts paused until target, preference or activation changes", async () => {
    await demoLogin();
    const view = getProductView("usr_demo", "meridian-oversized-tee").product!;
    const listing = view.bestListing;

    // First, a target below the current price should not fire.
    const quiet = await alertsPOST(
      jsonRequest("/api/alerts", "POST", {
        productId: "meridian-oversized-tee",
        listingId: listing.id,
        targetPrice: view.currentPrice - 100,
      }),
    );
    expect(quiet.status).toBe(201);
    const quietBody = await readJson(quiet);
    expect(quietBody).toMatchObject({ updated: false, fired: false, notificationsCreated: 0, suppressed: 0 });
    const alertId = quietBody.alertId as string;
    let row = getDb().prepare("SELECT * FROM price_alerts WHERE id = ?").get(alertId) as Record<string, unknown>;
    expect(row.last_notified_at).toBeNull();
    expect(row.last_triggered_price).toBeNull();
    expect(row.last_checked_at).toBeTruthy();

    // Disable price alert notifications, then raise the target above the price.
    const prefs = getNotificationPreferences("usr_demo");
    saveNotificationPreferences("usr_demo", { ...prefs, priceAlerts: false });
    const retargeted = await alertPATCH(
      jsonRequest(`/api/alerts/${alertId}`, "PATCH", { targetPrice: view.currentPrice + 50 }),
      ctx(alertId),
    );
    expect(retargeted.status).toBe(200);
    // The signal exists, but the disabled preference suppresses the notification.
    expect(await readJson(retargeted)).toMatchObject({ fired: true, notificationsCreated: 0 });
    row = getDb().prepare("SELECT * FROM price_alerts WHERE id = ?").get(alertId) as Record<string, unknown>;
    expect(row.target_price).toBe(view.currentPrice + 50);
    expect(row.last_notified_at).toBeNull();

    // Re-enable notifications: /alerts/check now fires the pending signal.
    saveNotificationPreferences("usr_demo", { ...prefs, priceAlerts: true });
    const checked = await alertsCheckPOST(jsonRequest("/api/alerts/check", "POST"));
    expect(checked.status).toBe(200);
    const checkedBody = await readJson(checked);
    expect(checkedBody.result).toMatchObject({
      checked: 3, // two seeded alerts + this one
      signals: 1,
      notificationsCreated: 1,
      suppressedByPreference: 0,
    });
    expect(getUnreadNotificationCount("usr_demo")).toBe(2);

    // Pausing the alert removes it from checks.
    const paused = await alertPATCH(
      jsonRequest(`/api/alerts/${alertId}`, "PATCH", { isActive: false }),
      ctx(alertId),
    );
    expect(paused.status).toBe(200);
    const checkedPaused = await alertsCheckPOST(jsonRequest("/api/alerts/check", "POST"));
    expect((await readJson(checkedPaused)).result).toMatchObject({ checked: 2, signals: 0, notificationsCreated: 0 });

    // Re-activating clears the previous notification marker and evaluates immediately.
    const resumed = await alertPATCH(
      jsonRequest(`/api/alerts/${alertId}`, "PATCH", { isActive: true }),
      ctx(alertId),
    );
    expect(resumed.status).toBe(200);
    expect(await readJson(resumed)).toMatchObject({ fired: true, notificationsCreated: 1 });
    expect(getUnreadNotificationCount("usr_demo")).toBe(3);

    const removed = await alertDELETE(jsonRequest(`/api/alerts/${alertId}`, "DELETE"), ctx(alertId));
    expect(removed.status).toBe(200);
    expect(getProductView("usr_demo", "meridian-oversized-tee").product!.alertCount).toBe(0);
    const removedAgain = await alertDELETE(jsonRequest(`/api/alerts/${alertId}`, "DELETE"), ctx(alertId));
    expect(removedAgain.status).toBe(404);
  });

  it("simulates a demo price refresh: changes every listing and appends history", async () => {
    await demoLogin();
    const db = getDb();
    const listingsBefore = db
      .prepare("SELECT id, current_price FROM retailer_listings ORDER BY id")
      .all() as { id: string; current_price: number }[];
    const historyBefore = (db.prepare("SELECT COUNT(*) AS count FROM price_history").get() as { count: number }).count;

    const res = await demoRefreshPOST(jsonRequest("/api/demo/refresh", "POST"));
    expect(res.status).toBe(200);
    const { result } = await readJson(res);
    expect(result).toMatchObject({
      simulated: true,
      checkedListings: listingsBefore.length,
      changedListings: listingsBefore.length,
      alertsChecked: 2,
      alertsSuppressedByPreference: 0,
    });
    expect(result.note).toContain("Simulated demo feed step");
    expect(result.priceDrops).toBeGreaterThanOrEqual(0);
    expect(result.priceDrops).toBeLessThanOrEqual(result.checkedListings);
    expect(result.notificationsCreated).toBe(result.alertsTriggered);
    expect(new Date(result.refreshedAt).getTime()).not.toBeNaN();

    const listingsAfter = db
      .prepare("SELECT id, current_price, last_updated FROM retailer_listings ORDER BY id")
      .all() as { id: string; current_price: number; last_updated: string }[];
    expect(listingsAfter).toHaveLength(listingsBefore.length);
    for (let index = 0; index < listingsBefore.length; index += 1) {
      expect(listingsAfter[index].id).toBe(listingsBefore[index].id);
      expect(listingsAfter[index].current_price).not.toBe(listingsBefore[index].current_price);
      expect(Number.isInteger(listingsAfter[index].current_price)).toBe(true);
      expect(listingsAfter[index].last_updated).toBe(result.refreshedAt);
    }
    const historyAfter = (db.prepare("SELECT COUNT(*) AS count FROM price_history").get() as { count: number }).count;
    expect(historyAfter).toBe(historyBefore + listingsBefore.length);

    const priceAlertNotices = db
      .prepare("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND notification_type = 'price_alert'")
      .get("usr_demo") as { count: number };
    expect(priceAlertNotices.count).toBe(result.notificationsCreated);

    // A fresh view still carries budget-aware state after the refresh.
    const tee = getProductView("usr_demo", "meridian-oversized-tee").product!;
    expect(tee.recommendation.dataSource).toBe("demo");
    expect(tee.budget.remainingBefore).toBe(1_365);
  });

  it("rejects unaffordable purchases with 409 and records affordable ones against the category budget", async () => {
    await demoLogin();
    const db = getDb();
    const tee = getProductView("usr_demo", "meridian-oversized-tee").product!;
    const teeListing = tee.bestListing;

    // Prepare a wishlist row and an alert for the tee to verify purchase cleanup.
    const wished = await wishlistPOST(
      jsonRequest("/api/wishlist", "POST", { productId: "meridian-oversized-tee", savedAmount: 200 }),
    );
    expect(wished.status).toBe(201);
    const alerted = await alertsPOST(
      jsonRequest("/api/alerts", "POST", {
        productId: "meridian-oversized-tee",
        listingId: teeListing.id,
        targetPrice: teeListing.price + 100,
      }),
    );
    expect(alerted.status).toBe(201);

    // 1 — Unaffordable item: electronics budget (₹1,260) cannot cover the headphones.
    const headphones = getProductView("usr_demo", "auralis-halo-anc-headphones").product!;
    const txnCountBefore = (db.prepare("SELECT COUNT(*) AS count FROM transactions WHERE user_id = ?").get("usr_demo") as { count: number }).count;
    const declined = await purchasesPOST(
      jsonRequest("/api/purchases", "POST", {
        productId: "auralis-halo-anc-headphones",
        listingId: headphones.bestListing.id,
      }),
    );
    expect(declined.status).toBe(409);
    const declinedBody = await readJson(declined);
    expect(declinedBody.error).toBe(
      `This purchase doesn't fit your remaining electronics budget. It is ₹${(headphones.totalCost - 1_260).toLocaleString("en-IN")} more than the ₹1,260 left — ORBIT won't dip into savings or your emergency fund.`,
    );
    expect(declinedBody.shortfall).toBe(headphones.totalCost - 1_260);
    expect(declinedBody.remainingBefore).toBe(1_260);
    expect(declinedBody.assessment).toMatchObject({
      affordable: false,
      categoryLabel: "Electronics",
      categoryRemainingBefore: 1_260,
      categoryRemainingAfter: 0,
      shortfall: headphones.totalCost - 1_260,
    });
    const txnCountAfterDecline = (db.prepare("SELECT COUNT(*) AS count FROM transactions WHERE user_id = ?").get("usr_demo") as { count: number }).count;
    expect(txnCountAfterDecline).toBe(txnCountBefore);

    const mismatch = await purchasesPOST(
      jsonRequest("/api/purchases", "POST", {
        productId: "auralis-halo-anc-headphones",
        listingId: teeListing.id,
      }),
    );
    expect(mismatch.status).toBe(404);

    // 2 — Affordable item: tee fits the remaining clothing budget.
    const bought = await purchasesPOST(
      jsonRequest("/api/purchases", "POST", {
        productId: "meridian-oversized-tee",
        listingId: teeListing.id,
      }),
    );
    expect(bought.status).toBe(201);
    const boughtBody = await readJson(bought);
    expect(boughtBody).toMatchObject({
      ok: true,
      totalCost: 899,
      message:
        "Recorded ₹899 in Clothing. Fits your remaining clothing budget with ₹466 left.",
      assessment: {
        affordable: true,
        categoryLabel: "Clothing",
        categoryAllocated: 1_865,
        categorySpentBefore: 500,
        categoryRemainingBefore: 1_365,
        categorySpentAfter: 1_399,
        categoryRemainingAfter: 466,
        shortfall: 0,
        verdict: "Fits your remaining clothing budget with ₹466 left.",
      },
    });
    const purchaseTxn = db
      .prepare("SELECT * FROM transactions WHERE id = ?")
      .get(boughtBody.transactionId) as Record<string, unknown>;
    expect(purchaseTxn).toMatchObject({
      user_id: "usr_demo",
      category: "clothing",
      description: `Purchased: Meridian Oversized Tee (${teeListing.retailerName})`,
      amount: 899,
      bucket: "lifestyle",
      is_essential: 0,
      occurred_on: toDateKey(),
      goal_id: null,
      source: "purchase",
    });

    let context = getPlanContext("usr_demo")!;
    let byKey = Object.fromEntries(context.allocation.categories.map((category) => [category.key, category]));
    expect(byKey.clothing).toMatchObject({ allocated: 1_865, spent: 1_399, remaining: 466, overSpent: 0 });
    expect(context.allocation.remainingTotal).toBe(9_211 - 899);

    // Wishlist item and alerts for the bought product are cleared.
    expect(getWishlistRow("usr_demo", "meridian-oversized-tee")).toBeUndefined();
    const remainingAlerts = db
      .prepare("SELECT COUNT(*) AS count FROM price_alerts WHERE user_id = ? AND product_id = ?")
      .get("usr_demo", "meridian-oversized-tee") as { count: number };
    expect(remainingAlerts.count).toBe(0);
    const afterView = getProductView("usr_demo", "meridian-oversized-tee").product!;
    expect(afterView).toMatchObject({ wishlisted: false, alertCount: 0 });
    expect(afterView.budget).toMatchObject({ spent: 1_399, remainingBefore: 466, fits: false, shortfall: 433 });
    expect(afterView.recommendation.action).toBe("TRACK_PRICE");

    // 3 — Buying it a second time now exceeds the remaining envelope.
    const again = await purchasesPOST(
      jsonRequest("/api/purchases", "POST", {
        productId: "meridian-oversized-tee",
        listingId: teeListing.id,
      }),
    );
    expect(again.status).toBe(409);
    const againBody = await readJson(again);
    expect(againBody).toMatchObject({ shortfall: 433, remainingBefore: 466 });
    expect(againBody.error).toContain("It is ₹433 more than the ₹466 left");
    expect(againBody.assessment).toMatchObject({ categorySpentBefore: 1_399, categoryRemainingBefore: 466 });
    const purchaseCount = db
      .prepare("SELECT COUNT(*) AS count FROM transactions WHERE user_id = ? AND source = 'purchase'")
      .get("usr_demo") as { count: number };
    expect(purchaseCount.count).toBe(1);

    // 4 — Validation: empty listing id is a 400, not a server error.
    const invalid = await purchasesPOST(
      jsonRequest("/api/purchases", "POST", { productId: "meridian-oversized-tee", listingId: "" }),
    );
    expect(invalid.status).toBe(400);
  });

  it("restores the seeded demo account on reset with a fresh session", async () => {
    await demoLogin();
    await allocationPUT(
      jsonRequest("/api/allocation", "PUT", { weights: { clothing: 1 } }),
    );
    await wishlistPOST(
      jsonRequest("/api/wishlist", "POST", { productId: "meridian-oversized-tee", targetPrice: 700 }),
    );
    expect(getWishlistRows("usr_demo")).toHaveLength(3);
    expect(
      getPlanContext("usr_demo")!.allocation.categories.find((category) => category.key === "clothing")!.allocated,
    ).toBe(12_110);
    const oldToken = jar.cookies.get(SESSION_COOKIE)!;

    const reset = await demoResetPOST(jsonRequest("/api/demo/reset", "POST"));
    expect(reset.status).toBe(200);
    expect(await readJson(reset)).toMatchObject({ ok: true, reset: true });
    expect(jar.cookies.get(SESSION_COOKIE)).toBeTruthy();
    expect(jar.cookies.get(SESSION_COOKIE)).not.toBe(oldToken);
    expect((await getSessionUser())?.id).toBe("usr_demo");

    const context = getPlanContext("usr_demo")!;
    expect(context.customAllocation).toBeNull();
    const byKey = Object.fromEntries(context.allocation.categories.map((category) => [category.key, category]));
    expect(byKey.clothing).toMatchObject({ allocated: 1_865, spent: 500, remaining: 1_365 });
    expect(context.allocation.remainingTotal).toBe(9_211);
    expect(getWishlistRows("usr_demo")).toHaveLength(2);
    expect(getWishlistRow("usr_demo", "meridian-oversized-tee")).toBeUndefined();
    expect(getGoals("usr_demo").map((goal) => goal.id).sort()).toEqual(["goal_demo_japan", "goal_demo_laptop"]);
    expect(getUnreadNotificationCount("usr_demo")).toBe(1);
    // The old session token was invalidated by the reset.
    jar.cookies.set(SESSION_COOKIE, oldToken);
    expect(await getSessionUser()).toBeNull();
  });
});
