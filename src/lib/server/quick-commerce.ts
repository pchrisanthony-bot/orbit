import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db/client";
import { formatINR } from "@/lib/format";
import {
  computeNextRecheckIso,
  evaluateQcAlertForObservation,
  evaluateQcRecheckReminder,
} from "@/lib/quick-commerce/alerts";
import { compareQcObservations, summarizeQcHistory } from "@/lib/quick-commerce/history";
import type {
  QcAlert,
  QcCaptureMethod,
  QcComparisonRow,
  QcConfidence,
  QcDataFreshness,
  QcHistorySummary,
  QcItem,
  QcItemSourceType,
  QcObservation,
  QcVerificationStatus,
} from "@/lib/quick-commerce/types";
import { createNotification } from "./portfolio";
import { getNotificationPreferences } from "./preferences";

interface QcItemRow {
  id: string;
  user_id: string;
  name: string;
  brand: string;
  barcode: string | null;
  net_quantity: string;
  category: string;
  image_url: string | null;
  source_type: QcItemSourceType;
  source_attribution: string;
  created_at: string;
  updated_at: string;
}

interface QcObservationRow {
  id: string;
  user_id: string;
  item_id: string;
  retailer: string;
  variant: string;
  pincode: string | null;
  listed_price: number;
  mrp: number | null;
  discount_text: string | null;
  observed_at: string;
  capture_method: QcCaptureMethod;
  data_freshness: QcDataFreshness;
  verification_status: QcVerificationStatus;
  confidence: QcConfidence;
  source_label: string;
  source_url: string | null;
  is_private: number;
  has_screenshot: number;
  ocr_raw_text: string | null;
  created_at: string;
}

interface QcAlertRow {
  id: string;
  user_id: string;
  item_id: string;
  target_price: number;
  pincode: string | null;
  preferred_retailer: string | null;
  recheck_interval_hours: number;
  next_recheck_at: string;
  is_active: number;
  last_notified_at: string | null;
  last_triggered_price: number | null;
  last_trigger_reason: string | null;
  created_at: string;
  updated_at: string;
}

function mapItem(row: QcItemRow): QcItem {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    brand: row.brand,
    barcode: row.barcode,
    netQuantity: row.net_quantity,
    category: row.category,
    imageUrl: row.image_url,
    sourceType: row.source_type,
    sourceAttribution: row.source_attribution,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapObservation(row: QcObservationRow): QcObservation {
  return {
    id: row.id,
    userId: row.user_id,
    itemId: row.item_id,
    retailer: row.retailer,
    variant: row.variant,
    pincode: row.pincode,
    listedPrice: Number(row.listed_price),
    mrp: row.mrp === null ? null : Number(row.mrp),
    discountText: row.discount_text,
    observedAt: row.observed_at,
    captureMethod: row.capture_method,
    dataFreshness: row.data_freshness,
    verificationStatus: row.verification_status,
    confidence: row.confidence,
    sourceLabel: row.source_label,
    sourceUrl: row.source_url,
    isPrivate: Boolean(row.is_private),
    hasScreenshot: Boolean(row.has_screenshot),
    ocrRawText: row.ocr_raw_text,
    createdAt: row.created_at,
  };
}

function mapAlert(row: QcAlertRow): QcAlert {
  return {
    id: row.id,
    userId: row.user_id,
    itemId: row.item_id,
    targetPrice: Number(row.target_price),
    pincode: row.pincode,
    preferredRetailer: row.preferred_retailer,
    recheckIntervalHours: Number(row.recheck_interval_hours),
    nextRecheckAt: row.next_recheck_at,
    isActive: Boolean(row.is_active),
    lastNotifiedAt: row.last_notified_at,
    lastTriggeredPrice: row.last_triggered_price === null ? null : Number(row.last_triggered_price),
    lastTriggerReason: row.last_trigger_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface QcItemBundle {
  item: QcItem;
  observations: QcObservation[];
  comparison: QcComparisonRow[];
  history: QcHistorySummary;
  alerts: QcAlert[];
}

export function getQuickCommerceWorkspace(userId: string): {
  items: QcItemBundle[];
  totalObservations: number;
  activeAlerts: number;
} {
  const db = getDb();
  const itemRows = db
    .prepare("SELECT * FROM qc_items WHERE user_id = ? ORDER BY updated_at DESC")
    .all(userId) as QcItemRow[];
  const obsRows = db
    .prepare("SELECT * FROM qc_observations WHERE user_id = ? ORDER BY observed_at DESC")
    .all(userId) as QcObservationRow[];
  const alertRows = db
    .prepare("SELECT * FROM qc_alerts WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as QcAlertRow[];

  const obsByItem = new Map<string, QcObservation[]>();
  for (const row of obsRows) {
    const mapped = mapObservation(row);
    const list = obsByItem.get(mapped.itemId) ?? [];
    list.push(mapped);
    obsByItem.set(mapped.itemId, list);
  }

  const alertsByItem = new Map<string, QcAlert[]>();
  for (const row of alertRows) {
    const mapped = mapAlert(row);
    const list = alertsByItem.get(mapped.itemId) ?? [];
    list.push(mapped);
    alertsByItem.set(mapped.itemId, list);
  }

  const items: QcItemBundle[] = itemRows.map((row) => {
    const item = mapItem(row);
    const observations = obsByItem.get(item.id) ?? [];
    return {
      item,
      observations,
      comparison: compareQcObservations(observations),
      history: summarizeQcHistory(observations),
      alerts: alertsByItem.get(item.id) ?? [],
    };
  });

  return {
    items,
    totalObservations: obsRows.length,
    activeAlerts: alertRows.filter((a) => Boolean(a.is_active)).length,
  };
}

export function upsertQcItem(
  userId: string,
  input: {
    name: string;
    brand?: string;
    barcode?: string | null;
    netQuantity?: string;
    category?: string;
    imageUrl?: string | null;
    sourceType?: QcItemSourceType;
    sourceAttribution?: string;
  },
): QcItem {
  const db = getDb();
  const now = new Date().toISOString();
  const trimmedName = input.name.trim();
  const barcode = input.barcode?.trim() || null;

  const existing = (
    barcode
      ? db.prepare("SELECT * FROM qc_items WHERE user_id = ? AND barcode = ?").get(userId, barcode)
      : db.prepare("SELECT * FROM qc_items WHERE user_id = ? AND LOWER(name) = LOWER(?)").get(userId, trimmedName)
  ) as QcItemRow | undefined;

  if (existing) {
    db.prepare(
      `UPDATE qc_items
       SET name = COALESCE(NULLIF(?, ''), name),
           brand = COALESCE(NULLIF(?, ''), brand),
           net_quantity = COALESCE(NULLIF(?, ''), net_quantity),
           category = COALESCE(NULLIF(?, ''), category),
           image_url = COALESCE(?, image_url),
           updated_at = ?
       WHERE id = ? AND user_id = ?`,
    ).run(
      trimmedName,
      input.brand?.trim() ?? "",
      input.netQuantity?.trim() ?? "",
      input.category?.trim() ?? "",
      input.imageUrl ?? null,
      now,
      existing.id,
      userId,
    );
    const refreshed = db.prepare("SELECT * FROM qc_items WHERE id = ? AND user_id = ?").get(existing.id, userId) as QcItemRow;
    return mapItem(refreshed);
  }

  const id = `qci_${randomUUID()}`;
  const sourceType: QcItemSourceType = input.sourceType ?? "manual";
  const attribution =
    input.sourceAttribution?.trim() ||
    (sourceType === "open_food_facts"
      ? "Open Food Facts (ODbL)"
      : sourceType === "screenshot_ocr"
        ? "Private screenshot OCR"
        : "Manual user entry");

  db.prepare(
    `INSERT INTO qc_items (id, user_id, name, brand, barcode, net_quantity, category, image_url, source_type, source_attribution, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    trimmedName,
    input.brand?.trim() ?? "",
    barcode,
    input.netQuantity?.trim() ?? "",
    input.category?.trim() || "Groceries",
    input.imageUrl ?? null,
    sourceType,
    attribution,
    now,
    now,
  );

  const created = db.prepare("SELECT * FROM qc_items WHERE id = ? AND user_id = ?").get(id, userId) as QcItemRow;
  return mapItem(created);
}

function resolveProvenance(input: {
  captureMethod: QcCaptureMethod;
  verificationStatus?: QcVerificationStatus;
  sourceLabel?: string;
}): {
  dataFreshness: QcDataFreshness;
  verificationStatus: QcVerificationStatus;
  confidence: QcConfidence;
  sourceLabel: string;
} {
  if (input.captureMethod === "open_prices_historical") {
    return {
      dataFreshness: "historical",
      verificationStatus: "community_open_data",
      confidence: "medium",
      sourceLabel: input.sourceLabel?.trim() || "Open Prices (community historical)",
    };
  }
  if (input.captureMethod === "screenshot_ocr") {
    const status = input.verificationStatus === "ocr_unverified" ? "ocr_unverified" : "user_verified_screenshot";
    return {
      dataFreshness: "user_reported",
      verificationStatus: status,
      confidence: status === "user_verified_screenshot" ? "medium" : "low",
      sourceLabel: input.sourceLabel?.trim() || "Private screenshot (client OCR)",
    };
  }
  return {
    dataFreshness: "user_reported",
    verificationStatus: "user_reported",
    confidence: "medium",
    sourceLabel: input.sourceLabel?.trim() || "Manual user observation",
  };
}

export function recordQcObservation(
  userId: string,
  input: {
    itemId?: string;
    productName?: string;
    brand?: string;
    barcode?: string | null;
    retailer: string;
    variant?: string;
    pincode?: string | null;
    listedPrice: number;
    mrp?: number | null;
    discountText?: string | null;
    observedAt?: string;
    captureMethod: QcCaptureMethod;
    verificationStatus?: QcVerificationStatus;
    sourceLabel?: string;
    sourceUrl?: string | null;
    hasScreenshot?: boolean;
    ocrRawText?: string | null;
  },
): {
  item: QcItem;
  observation: QcObservation;
  alertsTriggered: number;
  notificationsCreated: number;
} {
  const db = getDb();
  const now = new Date();
  const nowIso = now.toISOString();

  let item: QcItem | null = null;
  if (input.itemId) {
    const row = db
      .prepare("SELECT * FROM qc_items WHERE id = ? AND user_id = ?")
      .get(input.itemId, userId) as QcItemRow | undefined;
    if (!row) {
      throw new Error("Referenced quick-commerce product was not found.");
    }
    item = mapItem(row);
  } else if (input.productName) {
    item = upsertQcItem(userId, {
      name: input.productName,
      brand: input.brand,
      barcode: input.barcode ?? null,
      netQuantity: input.variant ?? "",
      sourceType: input.captureMethod === "screenshot_ocr" ? "screenshot_ocr" : "manual",
    });
  } else {
    throw new Error("Select an existing product or enter a product name.");
  }

  const provenance = resolveProvenance(input);
  const observedAt = input.observedAt ? new Date(input.observedAt).toISOString() : nowIso;
  const obsId = `qco_${randomUUID()}`;

  db.prepare(
    `INSERT INTO qc_observations (
      id, user_id, item_id, retailer, variant, pincode, listed_price, mrp, discount_text,
      observed_at, capture_method, data_freshness, verification_status, confidence,
      source_label, source_url, is_private, has_screenshot, ocr_raw_text, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
  ).run(
    obsId,
    userId,
    item.id,
    input.retailer.trim(),
    (input.variant ?? item.netQuantity ?? "").trim(),
    input.pincode?.trim() || null,
    Math.round(input.listedPrice * 100) / 100,
    input.mrp ? Math.round(input.mrp * 100) / 100 : null,
    input.discountText?.trim() || null,
    observedAt,
    input.captureMethod,
    provenance.dataFreshness,
    provenance.verificationStatus,
    provenance.confidence,
    provenance.sourceLabel,
    input.sourceUrl ?? null,
    input.hasScreenshot ? 1 : 0,
    input.ocrRawText ? input.ocrRawText.slice(0, 4000) : null,
    nowIso,
  );

  db.prepare("UPDATE qc_items SET updated_at = ? WHERE id = ? AND user_id = ?").run(nowIso, item.id, userId);

  const createdRow = db.prepare("SELECT * FROM qc_observations WHERE id = ? AND user_id = ?").get(obsId, userId) as QcObservationRow;
  const observation = mapObservation(createdRow);

  // Evaluate target alerts ONLY against this new eligible observation
  const activeAlerts = (
    db.prepare("SELECT * FROM qc_alerts WHERE user_id = ? AND item_id = ? AND is_active = 1").all(userId, item.id) as QcAlertRow[]
  ).map(mapAlert);

  const prefs = getNotificationPreferences(userId);
  let alertsTriggered = 0;
  let notificationsCreated = 0;

  for (const alert of activeAlerts) {
    const evalResult = evaluateQcAlertForObservation(alert, observation);
    if (!evalResult.shouldTrigger) continue;

    alertsTriggered += 1;
    const nextRecheckAt = computeNextRecheckIso(alert.recheckIntervalHours, now);
    db.prepare(
      `UPDATE qc_alerts
       SET last_notified_at = ?, last_triggered_price = ?, last_trigger_reason = 'target_met', next_recheck_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
    ).run(nowIso, observation.listedPrice, nextRecheckAt, nowIso, alert.id, userId);

    if (prefs.priceAlerts) {
      createNotification({
        userId,
        title: `${item.name} hit your quick-commerce target`,
        message: `${observation.retailer}${observation.pincode ? ` (${observation.pincode})` : ""} recorded at ${formatINR(observation.listedPrice)} via ${observation.sourceLabel} — at or below your ${formatINR(alert.targetPrice)} target.`,
        type: "price_alert",
        href: "/quick-commerce",
        createdAt: nowIso,
      });
      notificationsCreated += 1;
    }
  }

  return { item, observation, alertsTriggered, notificationsCreated };
}

export function createQcAlert(
  userId: string,
  input: {
    itemId: string;
    targetPrice: number;
    pincode?: string | null;
    preferredRetailer?: string | null;
    recheckIntervalHours?: number;
  },
): QcAlert {
  const db = getDb();
  const item = db
    .prepare("SELECT id FROM qc_items WHERE id = ? AND user_id = ?")
    .get(input.itemId, userId) as { id: string } | undefined;
  if (!item) {
    throw new Error("Product not found in your quick-commerce list.");
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const interval = input.recheckIntervalHours ?? 72;
  const nextRecheckAt = computeNextRecheckIso(interval, now);
  const id = `qca_${randomUUID()}`;

  db.prepare(
    `INSERT INTO qc_alerts (
      id, user_id, item_id, target_price, pincode, preferred_retailer,
      recheck_interval_hours, next_recheck_at, is_active,
      last_notified_at, last_triggered_price, last_trigger_reason, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, NULL, NULL, ?, ?)`,
  ).run(
    id,
    userId,
    input.itemId,
    Math.round(input.targetPrice * 100) / 100,
    input.pincode?.trim() || null,
    input.preferredRetailer?.trim() || null,
    interval,
    nextRecheckAt,
    nowIso,
    nowIso,
  );

  const row = db.prepare("SELECT * FROM qc_alerts WHERE id = ? AND user_id = ?").get(id, userId) as QcAlertRow;
  return mapAlert(row);
}

export function checkDueQcRecheckReminders(
  userId: string,
  now: Date = new Date(),
): { checked: number; dueReminders: number; notificationsCreated: number } {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT a.*, i.name AS item_name
       FROM qc_alerts a
       JOIN qc_items i ON i.id = a.item_id
       WHERE a.user_id = ? AND a.is_active = 1`,
    )
    .all(userId) as (QcAlertRow & { item_name: string })[];

  const prefs = getNotificationPreferences(userId);
  const nowIso = now.toISOString();
  let dueReminders = 0;
  let notificationsCreated = 0;

  for (const row of rows) {
    const alert = mapAlert(row);
    const evaluation = evaluateQcRecheckReminder(alert, now);
    if (!evaluation.shouldTrigger) continue;

    dueReminders += 1;
    const nextRecheckAt = computeNextRecheckIso(alert.recheckIntervalHours, now);
    db.prepare(
      `UPDATE qc_alerts
       SET next_recheck_at = ?, last_notified_at = ?, last_trigger_reason = 'recheck_due', updated_at = ?
       WHERE id = ? AND user_id = ?`,
    ).run(nextRecheckAt, nowIso, nowIso, alert.id, userId);

    if (prefs.priceAlerts) {
      createNotification({
        userId,
        title: `Time to recheck ${row.item_name}`,
        message: `Scheduled ${alert.recheckIntervalHours}h reminder for your ${formatINR(alert.targetPrice)} target${alert.pincode ? ` (${alert.pincode})` : ""}. Check Smartprix or capture a fresh screenshot — ORBIT does not monitor retailer apps continuously.`,
        type: "price_alert",
        href: "/quick-commerce",
        createdAt: nowIso,
      });
      notificationsCreated += 1;
    }
  }

  return { checked: rows.length, dueReminders, notificationsCreated };
}
