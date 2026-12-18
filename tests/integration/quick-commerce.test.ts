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
import { POST as logoutPOST } from "@/app/api/auth/logout/route";
import { GET as qcGET } from "@/app/api/quick-commerce/route";
import { POST as qcItemPOST } from "@/app/api/quick-commerce/items/route";
import { DELETE as qcItemDELETE } from "@/app/api/quick-commerce/items/[id]/route";
import { POST as qcObsPOST } from "@/app/api/quick-commerce/observations/route";
import { DELETE as qcObsDELETE } from "@/app/api/quick-commerce/observations/[id]/route";
import { POST as qcAlertPOST } from "@/app/api/quick-commerce/alerts/route";
import { POST as qcRemindersCheckPOST } from "@/app/api/quick-commerce/alerts/check-reminders/route";
import { closeDb, getDb } from "@/lib/db/client";
import { getNotificationRows } from "@/lib/server/portfolio";
import { getSessionUser } from "@/lib/auth/session";

let dbDir = "";
let dbPath = "";

function jsonReq(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("Quick Commerce API integration", () => {
  beforeAll(() => {
    dbDir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-qc-int-"));
    dbPath = path.join(dbDir, "orbit.db");
    process.env.DATABASE_PATH = dbPath;
    process.env.APP_SECRET = "test-secret-for-quick-commerce";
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

  it("stores private OCR & manual observations, enforces user isolation, fires alerts on new observations and checks due reminders", async () => {
    const emailA = `qc-a-${randomUUID()}@example.com`;
    const regA = await registerPOST(
      jsonReq("http://localhost/api/auth/register", "POST", {
        name: "Riya Sharma",
        email: emailA,
        password: "Password#123",
      }),
    );
    expect(regA.status).toBe(201);
    const userA = await getSessionUser();
    expect(userA).not.toBeNull();

    // Create item + first manual observation
    const itemRes = await qcItemPOST(
      jsonReq("http://localhost/api/quick-commerce/items", "POST", {
        name: "Amul Taaza Toned Milk",
        brand: "Amul",
        netQuantity: "1 L",
        category: "Dairy",
        sourceType: "manual",
      }),
    );
    expect(itemRes.status).toBe(201);
    const itemData = (await itemRes.json()) as { item: { id: string } };
    const itemId = itemData.item.id;

    // Create target alert (target ₹52, pincode 560001)
    const alertRes = await qcAlertPOST(
      jsonReq("http://localhost/api/quick-commerce/alerts", "POST", {
        itemId,
        targetPrice: 52,
        pincode: "560001",
        recheckIntervalHours: 24,
      }),
    );
    expect(alertRes.status).toBe(201);

    // Record manual observation ABOVE target (₹54) -> should NOT trigger alert
    const obs1 = await qcObsPOST(
      jsonReq("http://localhost/api/quick-commerce/observations", "POST", {
        itemId,
        retailer: "Blinkit",
        variant: "1 L",
        pincode: "560001",
        listedPrice: 54,
        mrp: 56,
        captureMethod: "manual",
      }),
    );
    expect(obs1.status).toBe(201);
    const obs1Body = (await obs1.json()) as { alertsTriggered: number; observation: { id: string; dataFreshness: string } };
    expect(obs1Body.alertsTriggered).toBe(0);
    expect(obs1Body.observation.dataFreshness).toBe("user_reported");

    // Record screenshot OCR observation AT/BELOW target (₹50) -> SHOULD trigger alert & notification
    const obs2 = await qcObsPOST(
      jsonReq("http://localhost/api/quick-commerce/observations", "POST", {
        itemId,
        retailer: "Zepto",
        variant: "1 L",
        pincode: "560001",
        listedPrice: 50,
        mrp: 56,
        discountText: "11% OFF",
        captureMethod: "screenshot_ocr",
        verificationStatus: "user_verified_screenshot",
        hasScreenshot: true,
        ocrRawText: "Zepto Amul Taaza 1L ₹50 MRP ₹56",
      }),
    );
    expect(obs2.status).toBe(201);
    const obs2Body = (await obs2.json()) as { alertsTriggered: number; notificationsCreated: number };
    expect(obs2Body.alertsTriggered).toBe(1);
    expect(obs2Body.notificationsCreated).toBe(1);

    const notifs = getNotificationRows(userA!.id, 10);
    expect(notifs.some((n) => n.title.includes("Amul Taaza Toned Milk"))).toBe(true);

    // Force due recheck reminder and verify check-reminders creates reminder notification
    getDb()
      .prepare("UPDATE qc_alerts SET next_recheck_at = ? WHERE user_id = ?")
      .run("2020-01-01T00:00:00.000Z", userA!.id);
    const reminderRes = await qcRemindersCheckPOST(
      jsonReq("http://localhost/api/quick-commerce/alerts/check-reminders", "POST"),
    );
    expect(reminderRes.status).toBe(200);
    const reminderBody = (await reminderRes.json()) as { dueReminders: number; notificationsCreated: number };
    expect(reminderBody.dueReminders).toBe(1);
    expect(reminderBody.notificationsCreated).toBe(1);

    // Switch to User B and verify private observations are strictly isolated
    await logoutPOST(jsonReq("http://localhost/api/auth/logout", "POST"));
    const emailB = `qc-b-${randomUUID()}@example.com`;
    await registerPOST(
      jsonReq("http://localhost/api/auth/register", "POST", {
        name: "Kabir Verma",
        email: emailB,
        password: "Password#123",
      }),
    );

    const userBWorkspace = await qcGET();
    const userBBody = (await userBWorkspace.json()) as { items: unknown[]; totalObservations: number };
    expect(userBBody.items).toHaveLength(0);
    expect(userBBody.totalObservations).toBe(0);

    // User B cannot delete User A's observation or item
    const delObsB = await qcObsDELETE(
      jsonReq(`http://localhost/api/quick-commerce/observations/${obs1Body.observation.id}`, "DELETE"),
      { params: Promise.resolve({ id: obs1Body.observation.id }) },
    );
    expect(delObsB.status).toBe(404);

    const delItemB = await qcItemDELETE(
      jsonReq(`http://localhost/api/quick-commerce/items/${itemId}`, "DELETE"),
      { params: Promise.resolve({ id: itemId }) },
    );
    expect(delItemB.status).toBe(404);
  });
});
