import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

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

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, cache: <T,>(fn: T): T => fn };
});

import { POST as registerPOST } from "@/app/api/auth/register/route";
import { POST as importPOST } from "@/app/api/transactions/import/route";
import { closeDb, getDb } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/session";
import { getTransactionsForMonth } from "@/lib/server/plan";

let dbDir = "";

function jsonReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("Bank statement & cash estimate import API", () => {
  beforeAll(() => {
    dbDir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-stmt-int-"));
    process.env.DATABASE_PATH = path.join(dbDir, "orbit.db");
    process.env.APP_SECRET = "test-secret-for-statement-import";
    getDb();
  });

  afterAll(() => {
    closeDb();
    fs.rmSync(dbDir, { recursive: true, force: true });
    delete process.env.DATABASE_PATH;
    delete process.env.APP_SECRET;
  });

  beforeEach(() => {
    jar.cookies.clear();
  });

  it("imports reviewed bank statement lines and cash expenditure estimates atomically", async () => {
    const email = `stmt-${randomUUID()}@example.com`;
    const reg = await registerPOST(
      jsonReq("http://localhost/api/auth/register", "POST", {
        name: "Ananya Rao",
        email,
        password: "Password#123",
      }),
    );
    expect(reg.status).toBe(201);
    const user = await getSessionUser();
    expect(user).not.toBeNull();

    const res = await importPOST(
      jsonReq("http://localhost/api/transactions/import", "POST", {
        items: [
          {
            category: "dining",
            description: "UPI/ZOMATO/DINNER",
            amount: 740,
            bucket: "lifestyle",
            occurredOn: "2026-12-06",
            source: "statement_import",
          },
          {
            category: "groceries",
            description: "Cash spend estimate — Groceries & sabzi",
            amount: 2800,
            bucket: "essential",
            occurredOn: "2026-12-15",
            source: "cash_estimate",
          },
        ],
      }),
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { importedCount: number };
    expect(body.importedCount).toBe(2);

    const txns = getTransactionsForMonth(user!.id, "2026-12");
    expect(txns).toHaveLength(2);
    expect(txns.find((t) => t.source === "statement_import")?.amount).toBe(740);
    expect(txns.find((t) => t.source === "cash_estimate")?.isEssential).toBe(true);
  });
});
