"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FileText,
  FlaskConical,
  History,
  Info,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
} from "lucide-react";
import { PriceHistoryChart } from "@/components/charts";
import { useToast } from "@/components/toast";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  InlineNote,
  Input,
  RupeeInput,
  SectionTitle,
  Segmented,
  Select,
  type BadgeTone,
} from "@/components/ui";
import { buttonClasses } from "@/components/button-classes";
import { api } from "@/lib/client/api";
import { cn, formatDateShort, formatINR, timeAgo } from "@/lib/format";
import {
  OPEN_FOOD_FACTS_ATTRIBUTION,
  OPEN_PRICES_ATTRIBUTION,
  SMARTPRIX_GROCERY_URL,
} from "@/lib/quick-commerce/external";
import { summarizeQcHistory } from "@/lib/quick-commerce/history";
import { parseQuickCommerceOcrText } from "@/lib/quick-commerce/ocr";
import {
  QC_FRESHNESS_LABELS,
  QC_RETAILERS,
  QC_VERIFICATION_LABELS,
  type OcrExtractedFields,
  type OpenFoodFactsProduct,
  type OpenPricesObservation,
  type QcAlert,
  type QcDataFreshness,
  type QcVerificationStatus,
} from "@/lib/quick-commerce/types";
import type { QcItemBundle } from "@/lib/server/quick-commerce";

type QcTab = "capture" | "compare" | "opendata" | "alerts";

function useNotify() {
  const { push } = useToast();
  return {
    success: (title: string) => push({ title, tone: "success" }),
    error: (title: string) => push({ title, tone: "error" }),
    info: (title: string) => push({ title, tone: "info" }),
  };
}

const FRESHNESS_TONE: Record<QcDataFreshness, BadgeTone> = {
  live: "mint",
  user_reported: "cyan",
  historical: "amber",
};

const VERIFICATION_TONE: Record<QcVerificationStatus, BadgeTone> = {
  user_verified_screenshot: "mint",
  ocr_unverified: "amber",
  user_reported: "cyan",
  community_open_data: "violet",
};

function toLocalDateTimeInput(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDateTimeFull(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

export function QuickCommerceClient({
  initialItems,
  initialTotalObservations,
  initialActiveAlerts,
}: {
  initialItems: QcItemBundle[];
  initialTotalObservations: number;
  initialActiveAlerts: number;
}) {
  const toast = useNotify();
  const [tab, setTab] = useState<QcTab>("capture");
  const [items, setItems] = useState<QcItemBundle[]>(initialItems);
  const [totalObservations, setTotalObservations] = useState(initialTotalObservations);
  const [activeAlertsCount, setActiveAlertsCount] = useState(initialActiveAlerts);
  const [selectedItemId, setSelectedItemId] = useState<string>(initialItems[0]?.item.id ?? "");

  async function refreshWorkspace(preferredItemId?: string) {
    const res = await api<{
      items: QcItemBundle[];
      totalObservations: number;
      activeAlerts: number;
    }>("/api/quick-commerce");
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setItems(res.data.items);
    setTotalObservations(res.data.totalObservations);
    setActiveAlertsCount(res.data.activeAlerts);
    if (preferredItemId) {
      setSelectedItemId(preferredItemId);
    } else if (res.data.items.length > 0 && !res.data.items.some((b) => b.item.id === selectedItemId)) {
      setSelectedItemId(res.data.items[0].item.id);
    }
  }

  const selectedBundle = useMemo(
    () => items.find((b) => b.item.id === selectedItemId) ?? items[0] ?? null,
    [items, selectedItemId],
  );

  return (
    <div className="space-y-6">
      {/* Separation & Zero-Cost Transparency Banner */}
      <Card className="border-brand/20 bg-brand/[0.04] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="cyan" icon={Lock}>
                Private &amp; real observations only
              </Badge>
              <Badge tone="mint" icon={ShieldCheck}>
                Zero-cost · no paid APIs or scraping
              </Badge>
            </div>
            <p className="text-sm leading-relaxed text-ink">
              Track real quick-commerce prices from your own private screenshots, manual entries, and open-data history.
              This workspace is kept strictly separate from ORBIT&apos;s simulated Demo Shopping catalogue.
            </p>
            <p className="text-xs text-muted">
              Every price shows its source, pincode (when known), capture age, freshness (`User-reported` vs `Historical`),
              and verification status. Screenshots stay client-side in your browser and are never redistributed.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
            <a
              href={SMARTPRIX_GROCERY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses("primary", "md")}
            >
              Compare Live Prices <ExternalLink className="size-4" aria-hidden />
            </a>
            <span className="text-center text-[0.68rem] text-dim">
              Opens Smartprix Grocery externally · ORBIT never scrapes Smartprix
            </span>
          </div>
        </div>
      </Card>

      {/* Summary strip + Navigation tabs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          ariaLabel="Quick commerce workspace"
          value={tab}
          onChange={setTab}
          options={[
            { value: "capture", label: "Capture price", icon: Camera },
            { value: "compare", label: `Compare & history (${totalObservations})`, icon: History },
            { value: "opendata", label: "Open Food Facts", icon: Database },
            { value: "alerts", label: `Alerts (${activeAlertsCount})`, icon: BellRing },
          ]}
        />
        <div className="flex items-center gap-3 text-xs text-muted">
          <span>
            <strong className="num text-ink">{items.length}</strong> tracked product{items.length === 1 ? "" : "s"}
          </span>
          <span>·</span>
          <span>
            <strong className="num text-ink">{totalObservations}</strong> observation{totalObservations === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {tab === "capture" ? (
        <CaptureSection
          items={items}
          onSaved={async (itemId) => {
            await refreshWorkspace(itemId);
            setTab("compare");
          }}
        />
      ) : null}

      {tab === "compare" ? (
        <CompareHistorySection
          items={items}
          selectedBundle={selectedBundle}
          onSelectItem={setSelectedItemId}
          onDeleteObservation={async (obsId) => {
            const res = await api(`/api/quick-commerce/observations/${obsId}`, { method: "DELETE" });
            if (!res.ok) {
              toast.error(res.error);
              return;
            }
            toast.success("Observation deleted.");
            await refreshWorkspace();
          }}
          onDeleteItem={async (itemId) => {
            const res = await api(`/api/quick-commerce/items/${itemId}`, { method: "DELETE" });
            if (!res.ok) {
              toast.error(res.error);
              return;
            }
            toast.success("Product and its private observations removed.");
            await refreshWorkspace();
          }}
          onGoCapture={() => setTab("capture")}
        />
      ) : null}

      {tab === "opendata" ? (
        <OpenDataSection
          onImported={async (itemId) => {
            await refreshWorkspace(itemId);
            setTab("compare");
          }}
        />
      ) : null}

      {tab === "alerts" ? (
        <AlertsSection
          items={items}
          onChanged={async () => {
            await refreshWorkspace();
          }}
        />
      ) : null}
    </div>
  );
}

// ── Tab 1: Screenshot OCR + Manual Price Capture ─────────────────────────────

function CaptureSection({
  items,
  onSaved,
}: {
  items: QcItemBundle[];
  onSaved: (itemId: string) => Promise<void>;
}) {
  const toast = useNotify();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Shared mode: OCR vs manual
  const [captureMode, setCaptureMode] = useState<"ocr" | "manual">("ocr");

  // OCR state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState<string>("");
  const [ocrResult, setOcrResult] = useState<OcrExtractedFields | null>(null);
  const [showRawOcr, setShowRawOcr] = useState(false);

  // Editable capture form (used by both OCR review & manual entry)
  const [targetMode, setTargetMode] = useState<"new" | "existing">(items.length > 0 ? "existing" : "new");
  const [existingItemId, setExistingItemId] = useState<string>(items[0]?.item.id ?? "");
  const [productName, setProductName] = useState("");
  const [brand, setBrand] = useState("");
  const [retailer, setRetailer] = useState<string>(QC_RETAILERS[0]);
  const [variant, setVariant] = useState("");
  const [pincode, setPincode] = useState("");
  const [listedPrice, setListedPrice] = useState<number>(0);
  const [mrp, setMrp] = useState<number>(0);
  const [discountText, setDiscountText] = useState("");
  const [observedAt, setObservedAt] = useState<string>(() => toLocalDateTimeInput());
  const [verificationStatus, setVerificationStatus] = useState<"user_verified_screenshot" | "ocr_unverified">(
    "user_verified_screenshot",
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (items.length > 0 && !existingItemId) {
      setExistingItemId(items[0].item.id);
    }
  }, [items, existingItemId]);

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image screenshot (PNG, JPG, or WebP).");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setOcrRunning(true);
    setOcrProgress(0);
    setOcrStatus("Initializing client-side Tesseract.js OCR…");
    setOcrResult(null);

    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng", 1, {
        logger: (msg) => {
          if (msg.status) setOcrStatus(msg.status);
          if (typeof msg.progress === "number") {
            setOcrProgress(Math.round(msg.progress * 100));
          }
        },
      });
      try {
        const result = await worker.recognize(file);
        const extracted = parseQuickCommerceOcrText(result.data.text ?? "");
        setOcrResult(extracted);
        if (extracted.productName) {
          setTargetMode("new");
          setProductName(extracted.productName);
        }
        if (extracted.retailer) setRetailer(extracted.retailer);
        if (extracted.listedPrice !== null) setListedPrice(Math.round(extracted.listedPrice));
        if (extracted.mrp !== null) setMrp(Math.round(extracted.mrp));
        if (extracted.quantity) setVariant(extracted.quantity);
        if (extracted.discountText) setDiscountText(extracted.discountText);
        if (extracted.pincode) setPincode(extracted.pincode);
        setObservedAt(toLocalDateTimeInput(new Date()));
        toast.success("OCR extraction complete — review and correct any fields before saving.");
      } finally {
        await worker.terminate();
      }
    } catch {
      toast.error("Client-side OCR failed to read this screenshot. You can still enter the price manually.");
    } finally {
      setOcrRunning(false);
    }
  }

  async function submitObservation(event: FormEvent) {
    event.preventDefault();
    if (listedPrice <= 0) {
      toast.error("Enter a listed price greater than ₹0.");
      return;
    }
    if (targetMode === "new" && productName.trim().length < 2) {
      toast.error("Enter a product name (at least 2 characters).");
      return;
    }
    if (targetMode === "existing" && !existingItemId) {
      toast.error("Select an existing product or switch to New product.");
      return;
    }
    if (pincode.trim() && !/^[1-9]\d{5}$/.test(pincode.trim())) {
      toast.error("Pincode must be a valid 6-digit Indian pincode (or leave blank).");
      return;
    }

    setSaving(true);
    const isOcr = captureMode === "ocr";
    const res = await api<{
      item: { id: string; name: string };
      alertsTriggered: number;
    }>("/api/quick-commerce/observations", {
      method: "POST",
      body: {
        itemId: targetMode === "existing" ? existingItemId : undefined,
        productName: targetMode === "new" ? productName.trim() : undefined,
        brand: targetMode === "new" ? brand.trim() : undefined,
        retailer,
        variant: variant.trim(),
        pincode: pincode.trim() || null,
        listedPrice,
        mrp: mrp > 0 ? mrp : null,
        discountText: discountText.trim() || null,
        observedAt: new Date(observedAt).toISOString(),
        captureMethod: isOcr ? "screenshot_ocr" : "manual",
        verificationStatus: isOcr ? verificationStatus : "user_reported",
        hasScreenshot: isOcr && Boolean(previewUrl),
        ocrRawText: isOcr ? ocrResult?.rawText ?? null : null,
      },
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    if (res.data.alertsTriggered > 0) {
      toast.success(`Saved price for ${res.data.item.name} and triggered ${res.data.alertsTriggered} target alert!`);
    } else {
      toast.success(`Saved private observation for ${res.data.item.name}.`);
    }
    await onSaved(res.data.item.id);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      {/* Left column: Method & Private Screenshot Upload */}
      <Card className="p-5 sm:p-6">
        <SectionTitle
          icon={captureMode === "ocr" ? ScanLine : FileText}
          title="1. Choose capture method"
          subtitle="Upload a quick-commerce screenshot for free client-side OCR, or enter a price directly."
        />

        <Segmented
          ariaLabel="Capture mode"
          value={captureMode}
          onChange={setCaptureMode}
          options={[
            { value: "ocr", label: "Screenshot OCR (Tesseract.js)", icon: Camera },
            { value: "manual", label: "Manual price entry", icon: Plus },
          ]}
        />

        {captureMode === "ocr" ? (
          <div className="mt-5 space-y-4">
            <InlineNote tone="info" icon={Lock}>
              <strong>Private by default:</strong> OCR runs locally in your browser using open-source Tesseract.js. Your
              screenshot is never uploaded publicly, shared across users, or sent to any paid extraction API.
            </InlineNote>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label="Upload quick-commerce screenshot"
              onChange={(e) => void handleFileSelected(e.target.files?.[0])}
            />

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-navy-900/50 p-6 text-center transition-colors hover:border-brand/50"
            >
              {previewUrl ? (
                <div className="w-full space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Private uploaded quick-commerce screenshot preview"
                    className="mx-auto max-h-64 rounded-xl border border-line object-contain"
                  />
                  <div className="flex justify-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Upload}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={ocrRunning}
                    >
                      Choose another screenshot
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-3 flex size-12 items-center justify-center rounded-2xl border border-brand/25 bg-brand/10 text-brand">
                    <Upload className="size-5" aria-hidden />
                  </div>
                  <p className="text-sm font-semibold text-ink">Drop a Blinkit, Zepto, Instamart or BigBasket screenshot</p>
                  <p className="mt-1 max-w-sm text-xs text-muted">
                    PNG, JPG or WebP. Candidate product name, retailer, selling price, MRP, quantity, discount and pincode
                    will be pre-filled for your review.
                  </p>
                  <Button
                    variant="primary"
                    size="md"
                    icon={Camera}
                    className="mt-4"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Select screenshot
                  </Button>
                </>
              )}
            </div>

            {ocrRunning ? (
              <div className="rounded-xl border border-brand/25 bg-brand/[0.06] p-3.5">
                <div className="flex items-center justify-between text-xs font-medium text-brand">
                  <span className="capitalize">{ocrStatus || "Reading screenshot…"}</span>
                  <span className="num">{ocrProgress}%</span>
                </div>
                <div className="progress-track mt-2">
                  <div className="progress-fill bg-brand" style={{ width: `${ocrProgress}%` }} />
                </div>
              </div>
            ) : null}

            {ocrResult ? (
              <div className="space-y-2.5 rounded-2xl border border-line bg-navy-900/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    Detected {ocrResult.detectedFields.length} field{ocrResult.detectedFields.length === 1 ? "" : "s"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRawOcr((v) => !v)}
                    className="text-xs font-medium text-brand hover:underline"
                  >
                    {showRawOcr ? "Hide raw OCR text" : "View raw OCR text"}
                  </button>
                </div>
                {ocrResult.detectedFields.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {ocrResult.detectedFields.map((field) => (
                      <Badge key={field} tone="mint" icon={Check}>
                        {field}
                      </Badge>
                    ))}
                  </div>
                ) : null}
                {ocrResult.warnings.map((warning) => (
                  <p key={warning} className="flex items-start gap-1.5 text-xs text-amber">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span>{warning}</span>
                  </p>
                ))}
                {showRawOcr ? (
                  <pre className="thin-scroll max-h-36 overflow-auto rounded-lg border border-line bg-navy-950/80 p-2.5 text-[0.7rem] whitespace-pre-wrap text-muted">
                    {ocrResult.rawText || "(No text recognized)"}
                  </pre>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <InlineNote tone="neutral" icon={Info}>
              Manual entries are stored privately in your account and explicitly tagged as{" "}
              <strong>User-reported</strong> (never presented as retailer-verified live feeds).
            </InlineNote>
            <p className="text-xs leading-relaxed text-muted">
              Tip: If you want to check live prices on Smartprix first, click{" "}
              <a
                href={SMARTPRIX_GROCERY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand hover:underline"
              >
                Compare Live Prices
              </a>{" "}
              and record the price you observe on the right.
            </p>
          </div>
        )}
      </Card>

      {/* Right column: Review & Correct Form */}
      <Card className="p-5 sm:p-6">
        <SectionTitle
          icon={CheckCircle2}
          title={captureMode === "ocr" ? "2. Review & correct extracted fields" : "2. Enter price observation"}
          subtitle="Verify every field before saving to your private quick-commerce history."
        />

        <form onSubmit={submitObservation} className="space-y-4">
          {items.length > 0 ? (
            <div className="flex items-center gap-2">
              <Segmented
                size="sm"
                ariaLabel="Product selection mode"
                value={targetMode}
                onChange={setTargetMode}
                options={[
                  { value: "existing", label: "Existing product" },
                  { value: "new", label: "New product" },
                ]}
              />
            </div>
          ) : null}

          {targetMode === "existing" && items.length > 0 ? (
            <Field label="Tracked product" htmlFor="qc-existing-item">
              <Select
                id="qc-existing-item"
                value={existingItemId}
                onChange={(e) => setExistingItemId(e.target.value)}
              >
                {items.map((bundle) => (
                  <option key={bundle.item.id} value={bundle.item.id}>
                    {bundle.item.name}
                    {bundle.item.netQuantity ? ` (${bundle.item.netQuantity})` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Product name" htmlFor="qc-product-name" className="sm:col-span-2">
                <Input
                  id="qc-product-name"
                  placeholder="e.g., Amul Taaza Toned Milk"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  required
                />
              </Field>
              <Field label="Brand" htmlFor="qc-brand" optional>
                <Input
                  id="qc-brand"
                  placeholder="e.g., Amul"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                />
              </Field>
              <Field label="Variant / Net quantity" htmlFor="qc-variant" optional>
                <Input
                  id="qc-variant"
                  placeholder="e.g., 1 L, 500 g, Pack of 2"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                />
              </Field>
            </div>
          )}

          {targetMode === "existing" ? (
            <Field label="Variant / Quantity observed" htmlFor="qc-variant-existing" optional>
              <Input
                id="qc-variant-existing"
                placeholder="e.g., 500 g, 1 L"
                value={variant}
                onChange={(e) => setVariant(e.target.value)}
              />
            </Field>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Platform / Retailer" htmlFor="qc-retailer">
              <Select id="qc-retailer" value={retailer} onChange={(e) => setRetailer(e.target.value)}>
                {QC_RETAILERS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Delivery pincode" htmlFor="qc-pincode" hint="6-digit Indian pincode" optional>
              <Input
                id="qc-pincode"
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g., 560001"
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Listed price" htmlFor="qc-price">
              <RupeeInput id="qc-price" value={listedPrice} onChange={setListedPrice} ariaLabel="Listed price" />
            </Field>
            <Field label="MRP" htmlFor="qc-mrp" optional>
              <RupeeInput id="qc-mrp" value={mrp} onChange={setMrp} ariaLabel="MRP" />
            </Field>
            <Field label="Discount shown" htmlFor="qc-discount" optional>
              <Input
                id="qc-discount"
                placeholder="e.g., 15% OFF"
                value={discountText}
                onChange={(e) => setDiscountText(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Observed date & time" htmlFor="qc-observed-at">
              <Input
                id="qc-observed-at"
                type="datetime-local"
                value={observedAt}
                onChange={(e) => setObservedAt(e.target.value)}
                required
              />
            </Field>

            {captureMode === "ocr" ? (
              <Field label="Verification status" htmlFor="qc-verification">
                <Select
                  id="qc-verification"
                  value={verificationStatus}
                  onChange={(e) =>
                    setVerificationStatus(e.target.value as "user_verified_screenshot" | "ocr_unverified")
                  }
                >
                  <option value="user_verified_screenshot">User-verified screenshot</option>
                  <option value="ocr_unverified">OCR unverified (draft)</option>
                </Select>
              </Field>
            ) : (
              <Field label="Provenance tag">
                <div className="flex h-[42px] items-center rounded-xl border border-line bg-navy-900/50 px-3 text-xs text-brand">
                  User-reported · Manual entry
                </div>
              </Field>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-xs text-dim">
              Stored privately in your account. Eligible active target alerts are checked on save.
            </p>
            <Button type="submit" variant="primary" loading={saving} icon={Check}>
              Save private observation
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

// ── Tab 2: Cross-Platform Comparison & Historical Chart ─────────────────────

function CompareHistorySection({
  items,
  selectedBundle,
  onSelectItem,
  onDeleteObservation,
  onDeleteItem,
  onGoCapture,
}: {
  items: QcItemBundle[];
  selectedBundle: QcItemBundle | null;
  onSelectItem: (id: string) => void;
  onDeleteObservation: (id: string) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onGoCapture: () => void;
}) {
  const [variantFilter, setVariantFilter] = useState<string>("");

  useEffect(() => {
    setVariantFilter("");
  }, [selectedBundle?.item.id]);

  const activeHistory = useMemo(() => {
    if (!selectedBundle) return null;
    return summarizeQcHistory(selectedBundle.observations, {
      variant: variantFilter || null,
    });
  }, [selectedBundle, variantFilter]);

  if (items.length === 0 || !selectedBundle) {
    return (
      <Card className="p-8">
        <EmptyState
          icon={Camera}
          title="No quick-commerce observations recorded yet"
          body="Upload a screenshot with Tesseract.js OCR, enter a price manually, or import a product from Open Food Facts to start comparing real prices."
          action={
            <Button variant="primary" icon={Plus} onClick={onGoCapture}>
              Capture your first price
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Product selector pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {items.map((bundle) => {
            const active = bundle.item.id === selectedBundle.item.id;
            return (
              <button
                key={bundle.item.id}
                type="button"
                onClick={() => onSelectItem(bundle.item.id)}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs font-medium transition-all",
                  active
                    ? "border-brand/50 bg-brand/10 text-ink"
                    : "border-line bg-panel text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                <span className="font-semibold">{bundle.item.name}</span>
                <span className="num rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[0.65rem] text-dim">
                  {bundle.observations.length}
                </span>
              </button>
            );
          })}
        </div>

        <a
          href={SMARTPRIX_GROCERY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses("secondary", "sm")}
        >
          Compare Live Prices on Smartprix <ExternalLink className="size-3.5" />
        </a>
      </div>

      {/* Item header + summary */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {selectedBundle.item.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selectedBundle.item.imageUrl}
                alt={selectedBundle.item.name}
                className="size-16 shrink-0 rounded-xl border border-line bg-navy-900 object-cover"
              />
            ) : (
              <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-line bg-navy-900 text-brand">
                <Store className="size-6" aria-hidden />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-semibold text-ink">{selectedBundle.item.name}</h2>
                {selectedBundle.item.netQuantity ? <Badge tone="neutral">{selectedBundle.item.netQuantity}</Badge> : null}
              </div>
              <p className="mt-1 text-xs text-muted">
                {selectedBundle.item.brand ? `${selectedBundle.item.brand} · ` : ""}
                {selectedBundle.item.category}
                {selectedBundle.item.barcode ? ` · Barcode ${selectedBundle.item.barcode}` : ""}
              </p>
              <p className="mt-1 text-[0.7rem] text-dim">Item metadata source: {selectedBundle.item.sourceAttribution}</p>
            </div>
          </div>

          <Button
            variant="danger"
            size="sm"
            icon={Trash2}
            onClick={() => void onDeleteItem(selectedBundle.item.id)}
          >
            Remove product
          </Button>
        </div>

        {/* Comparison Table across platforms / pincodes */}
        <div className="mt-6">
          <SectionTitle
            icon={Store}
            title="Available price observations by platform & pincode"
            subtitle="Every price displays its exact source, pincode (when recorded), capture age, freshness and verification status."
          />

          {selectedBundle.comparison.length === 0 ? (
            <InlineNote tone="neutral" icon={Info}>
              No observations recorded for this product yet. Use Capture price or Open Food Facts to add one.
            </InlineNote>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-line bg-navy-900/70 text-[0.68rem] tracking-wide text-dim uppercase">
                  <tr>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Variant &amp; Pincode</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Source &amp; Freshness</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-4 py-3">Captured</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {selectedBundle.comparison.map((row) => (
                    <tr key={row.key} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-semibold text-ink">
                        <div className="flex items-center gap-2">
                          <span>{row.retailer}</span>
                          {row.isLowestCurrent ? <Badge tone="mint">Lowest observed</Badge> : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted">
                        <div>{row.variant || "Standard"}</div>
                        <div className="mt-0.5 flex items-center gap-1 text-[0.68rem] text-dim">
                          <MapPin className="size-3" aria-hidden />
                          {row.pincode ? `Pincode ${row.pincode}` : "Pincode not specified"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-display num text-base font-semibold text-ink">{formatINR(row.listedPrice)}</div>
                        {row.mrp ? (
                          <div className="num text-[0.68rem] text-dim">
                            MRP <span className="line-through">{formatINR(row.mrp)}</span>
                            {row.discountText ? ` · ${row.discountText}` : ""}
                          </div>
                        ) : row.discountText ? (
                          <div className="text-[0.68rem] text-mint">{row.discountText}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-muted">{row.sourceLabel}</div>
                        <div className="mt-1">
                          <Badge tone={FRESHNESS_TONE[row.dataFreshness]}>
                            {QC_FRESHNESS_LABELS[row.dataFreshness]}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={VERIFICATION_TONE[row.verificationStatus]}>
                          {QC_VERIFICATION_LABELS[row.verificationStatus]}
                        </Badge>
                        <div className="mt-1 text-[0.68rem] text-dim">Confidence: {row.confidence}</div>
                      </td>
                      <td className="px-4 py-3 text-muted">
                        <div>{timeAgo(row.observedAt)}</div>
                        <div className="text-[0.68rem] text-dim">{formatDateTimeFull(row.observedAt)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* Historical Price Chart (gated on >= 3 observations) */}
      {activeHistory ? (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="font-display flex items-center gap-2 text-lg font-semibold text-ink">
                <History className="size-[18px] text-brand" aria-hidden />
                Observed price history
              </h3>
              <p className="mt-1 text-xs text-muted">
                {activeHistory.observationCount} recorded observation{activeHistory.observationCount === 1 ? "" : "s"}
                {activeHistory.firstObservedAt && activeHistory.lastObservedAt
                  ? ` · Date range: ${formatDateShort(activeHistory.firstObservedAt)} to ${formatDateShort(activeHistory.lastObservedAt)}`
                  : ""}
              </p>
            </div>
            {activeHistory.availableVariants.length > 1 ? (
              <div className="w-full sm:w-56">
                <Select
                  aria-label="Filter history by variant"
                  value={variantFilter}
                  onChange={(e) => setVariantFilter(e.target.value)}
                >
                  <option value="">All variants ({selectedBundle.observations.length})</option>
                  {activeHistory.availableVariants.map((v) => (
                    <option key={v} value={v}>
                      Variant: {v}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
          </div>

          {activeHistory.hasEnoughHistory ? (
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="card-soft p-3">
                  <div className="text-[0.66rem] text-dim uppercase">Lowest observed</div>
                  <div className="font-display num mt-1 text-lg font-semibold text-mint">
                    {formatINR(activeHistory.lowestPrice ?? 0)}
                  </div>
                </div>
                <div className="card-soft p-3">
                  <div className="text-[0.66rem] text-dim uppercase">Median observed</div>
                  <div className="font-display num mt-1 text-lg font-semibold text-brand">
                    {formatINR(activeHistory.medianPrice ?? 0)}
                  </div>
                </div>
                <div className="card-soft p-3">
                  <div className="text-[0.66rem] text-dim uppercase">Highest observed</div>
                  <div className="font-display num mt-1 text-lg font-semibold text-amber">
                    {formatINR(activeHistory.highestPrice ?? 0)}
                  </div>
                </div>
                <div className="card-soft p-3">
                  <div className="text-[0.66rem] text-dim uppercase">Observations</div>
                  <div className="font-display num mt-1 text-lg font-semibold text-ink">
                    {activeHistory.observationCount}
                  </div>
                </div>
              </div>

              <PriceHistoryChart
                points={activeHistory.points.map((pt) => ({
                  date: pt.observedAt,
                  label: `${pt.dateLabel} · ${pt.retailer}`,
                  price: pt.price,
                }))}
                median={activeHistory.medianPrice}
                height={250}
              />

              <p className="text-xs text-dim">
                Chart reflects only your recorded observations and imported open-data points. ORBIT does not generate
                unsupported discount predictions or forecast future prices.
              </p>
            </div>
          ) : (
            <div className="mt-4">
              <InlineNote tone="warning" icon={AlertCircle}>
                Need at least <strong>{activeHistory.minimumRequired}</strong> observations to render a reliable
                historical price chart (currently {activeHistory.observationCount} recorded). Add more screenshots or
                manual checks over time — no synthetic history or discount prediction is invented.
              </InlineNote>
            </div>
          )}

          {/* Full chronological log with delete */}
          {selectedBundle.observations.length > 0 ? (
            <div className="mt-6 space-y-2">
              <p className="text-xs font-semibold tracking-wide text-dim uppercase">Observation log</p>
              <div className="divide-y divide-line rounded-2xl border border-line bg-navy-900/40">
                {selectedBundle.observations.map((obs) => (
                  <div key={obs.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display num text-sm font-semibold text-ink">{formatINR(obs.listedPrice)}</span>
                        <span className="font-medium text-ink">{obs.retailer}</span>
                        {obs.variant ? <span className="text-muted">· {obs.variant}</span> : null}
                        {obs.pincode ? <span className="text-dim">· Pin {obs.pincode}</span> : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[0.68rem] text-dim">
                        <span>{obs.sourceLabel}</span>
                        <span>·</span>
                        <span>{QC_FRESHNESS_LABELS[obs.dataFreshness]}</span>
                        <span>·</span>
                        <span>{QC_VERIFICATION_LABELS[obs.verificationStatus]}</span>
                        <span>·</span>
                        <span>{formatDateTimeFull(obs.observedAt)} ({timeAgo(obs.observedAt)})</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label="Delete observation"
                      onClick={() => void onDeleteObservation(obs.id)}
                      className="rounded-lg p-1.5 text-dim transition-colors hover:bg-coral/10 hover:text-coral"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

// ── Tab 3: Open Food Facts & Open Prices Explorer ───────────────────────────

function OpenDataSection({ onImported }: { onImported: (itemId: string) => Promise<void> }) {
  const toast = useNotify();
  const [query, setQuery] = useState("peanut butter");
  const [barcode, setBarcode] = useState("");
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<OpenFoodFactsProduct[]>([]);
  const [openPrices, setOpenPrices] = useState<OpenPricesObservation[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [importingCode, setImportingCode] = useState<string | null>(null);
  const [importingPriceId, setImportingPriceId] = useState<string | null>(null);

  async function runSearch(mode: "search" | "barcode") {
    setLoading(true);
    setErrorMsg(null);
    const params = new URLSearchParams();
    if (mode === "barcode") {
      params.set("barcode", barcode.trim());
    } else {
      params.set("q", query.trim());
    }
    const res = await api<{
      products: OpenFoodFactsProduct[];
      openPrices: OpenPricesObservation[];
      error: string | null;
    }>(`/api/quick-commerce/open-food-facts?${params.toString()}`);
    setLoading(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setProducts(res.data.products);
    setOpenPrices(res.data.openPrices);
    setErrorMsg(res.data.error);
  }

  async function importProduct(product: OpenFoodFactsProduct) {
    setImportingCode(product.code);
    const res = await api<{ item: { id: string } }>("/api/quick-commerce/items", {
      method: "POST",
      body: {
        name: product.name,
        brand: product.brand,
        barcode: product.code,
        netQuantity: product.netQuantity,
        category: product.category,
        imageUrl: product.imageUrl,
        sourceType: "open_food_facts",
        sourceAttribution: product.attribution,
      },
    });
    setImportingCode(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Added "${product.name}" to your Quick Commerce tracker.`);
    await onImported(res.data.item.id);
  }

  async function importHistoricalPrice(obs: OpenPricesObservation) {
    if (obs.currency !== "INR") {
      toast.info(`This community price is recorded in ${obs.currency}. Only INR prices can be imported into INR history.`);
      return;
    }
    setImportingPriceId(obs.id);
    const res = await api<{ item: { id: string } }>("/api/quick-commerce/observations", {
      method: "POST",
      body: {
        productName: obs.productName || `Barcode ${obs.productCode ?? "Product"}`,
        barcode: obs.productCode,
        retailer: obs.locationName || "Open Prices Community",
        variant: "",
        pincode: null,
        listedPrice: obs.price,
        observedAt: new Date(obs.date).toISOString(),
        captureMethod: "open_prices_historical",
        verificationStatus: "community_open_data",
        sourceLabel: OPEN_PRICES_ATTRIBUTION,
        sourceUrl: obs.proofUrl,
      },
    });
    setImportingPriceId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Imported historical Open Prices observation.");
    await onImported(res.data.item.id);
  }

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6">
        <SectionTitle
          icon={Database}
          title="Open Food Facts & Open Prices Explorer"
          subtitle="Free, open-source product metadata (names, brands, barcodes, net quantities, ODbL imagery) and historical community price observations."
        />

        <InlineNote tone="warning" icon={FlaskConical} className="mb-5">
          <strong>Not live quick-commerce prices:</strong> Open Food Facts ({OPEN_FOOD_FACTS_ATTRIBUTION}) and Open Prices (
          {OPEN_PRICES_ATTRIBUTION}) provide open metadata and historical community observations only. Requests are cached
          and rate-limited per user.
        </InlineNote>

        <div className="grid gap-4 md:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch("search");
            }}
            className="flex items-end gap-2"
          >
            <Field label="Search Open Food Facts by keyword" htmlFor="off-search" className="flex-1">
              <Input
                id="off-search"
                placeholder="e.g., peanut butter, rolled oats, instant coffee"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>
            <Button type="submit" variant="primary" loading={loading} icon={Search}>
              Search
            </Button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch("barcode");
            }}
            className="flex items-end gap-2"
          >
            <Field label="Lookup by barcode (EAN/UPC)" htmlFor="off-barcode" className="flex-1">
              <Input
                id="off-barcode"
                inputMode="numeric"
                placeholder="e.g., 3017624010701"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value.replace(/[^\d]/g, ""))}
              />
            </Field>
            <Button type="submit" variant="secondary" loading={loading} icon={ScanLine}>
              Lookup
            </Button>
          </form>
        </div>

        {errorMsg ? (
          <InlineNote tone="negative" icon={AlertCircle} className="mt-4">
            {errorMsg}
          </InlineNote>
        ) : null}
      </Card>

      {products.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <Card key={product.code} className="flex flex-col justify-between p-4">
              <div className="flex items-start gap-3">
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    className="size-16 shrink-0 rounded-xl border border-line bg-navy-900 object-cover"
                  />
                ) : (
                  <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-line bg-navy-900 text-muted">
                    <Database className="size-5" aria-hidden />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold text-ink">{product.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {product.brand || "Unknown brand"}
                    {product.netQuantity ? ` · ${product.netQuantity}` : ""}
                  </p>
                  <p className="mt-1 text-[0.68rem] text-dim">
                    {product.category} · Barcode {product.code}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                <a
                  href={product.productUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[0.7rem] text-brand hover:underline"
                >
                  Open Food Facts <ExternalLink className="size-3" />
                </a>
                <Button
                  size="sm"
                  variant="soft"
                  loading={importingCode === product.code}
                  icon={Plus}
                  onClick={() => void importProduct(product)}
                >
                  Track product
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {openPrices.length > 0 ? (
        <Card className="p-5 sm:p-6">
          <SectionTitle
            icon={History}
            title="Supplementary Open Prices historical observations"
            subtitle="Community-submitted historical records from prices.openfoodfacts.org — labelled Historical / Community open data."
          />
          <div className="divide-y divide-line rounded-2xl border border-line">
            {openPrices.map((obs) => (
              <div key={obs.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display num text-sm font-semibold text-ink">
                      {obs.currency} {obs.price}
                    </span>
                    <Badge tone="amber">Historical</Badge>
                    <Badge tone="violet">Community open data</Badge>
                    {obs.locationName ? <span className="text-muted">· {obs.locationName}</span> : null}
                  </div>
                  <p className="mt-1 text-[0.7rem] text-dim">
                    Recorded {obs.date} · {obs.sourceLabel}
                  </p>
                </div>
                {obs.currency === "INR" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={importingPriceId === obs.id}
                    onClick={() => void importHistoricalPrice(obs)}
                  >
                    Save as historical point
                  </Button>
                ) : (
                  <span className="text-[0.68rem] text-dim">Non-INR ({obs.currency}) reference</span>
                )}
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

// ── Tab 4: Target-Price Alerts & Manual Recheck Reminders ───────────────────

function AlertsSection({
  items,
  onChanged,
}: {
  items: QcItemBundle[];
  onChanged: () => Promise<void>;
}) {
  const toast = useNotify();
  const [itemId, setItemId] = useState(items[0]?.item.id ?? "");
  const [targetPrice, setTargetPrice] = useState(0);
  const [pincode, setPincode] = useState("");
  const [preferredRetailer, setPreferredRetailer] = useState("");
  const [intervalHours, setIntervalHours] = useState("72");
  const [saving, setSaving] = useState(false);
  const [checkingReminders, setCheckingReminders] = useState(false);

  useEffect(() => {
    if (items.length > 0 && !items.some((b) => b.item.id === itemId)) {
      setItemId(items[0].item.id);
    }
  }, [items, itemId]);

  const allAlerts: { alert: QcAlert; itemName: string }[] = useMemo(
    () =>
      items.flatMap((bundle) =>
        bundle.alerts.map((alert) => ({
          alert,
          itemName: bundle.item.name,
        })),
      ),
    [items],
  );

  async function createAlert(event: FormEvent) {
    event.preventDefault();
    if (!itemId) {
      toast.error("Add or import a quick-commerce product first.");
      return;
    }
    if (targetPrice <= 0) {
      toast.error("Enter a target price above ₹0.");
      return;
    }
    if (pincode.trim() && !/^[1-9]\d{5}$/.test(pincode.trim())) {
      toast.error("Pincode must be 6 digits (or leave blank).");
      return;
    }
    setSaving(true);
    const res = await api("/api/quick-commerce/alerts", {
      method: "POST",
      body: {
        itemId,
        targetPrice,
        pincode: pincode.trim() || null,
        preferredRetailer: preferredRetailer || null,
        recheckIntervalHours: Number(intervalHours),
      },
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Quick-commerce target alert & recheck reminder created.");
    setTargetPrice(0);
    await onChanged();
  }

  async function checkReminders() {
    setCheckingReminders(true);
    const res = await api<{ checked: number; dueReminders: number; notificationsCreated: number }>(
      "/api/quick-commerce/alerts/check-reminders",
      { method: "POST" },
    );
    setCheckingReminders(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    if (res.data.dueReminders > 0) {
      toast.success(`${res.data.dueReminders} recheck reminder(s) due — check Notifications.`);
    } else {
      toast.info(`Checked ${res.data.checked} active alert(s); no recheck reminders are due yet.`);
    }
    await onChanged();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      <Card className="p-5 sm:p-6">
        <SectionTitle
          icon={BellRing}
          title="Set a target price & recheck reminder"
          subtitle="Alerts fire ONLY when a new matching observation is saved, or when your scheduled recheck reminder becomes due."
        />
        <InlineNote tone="info" icon={Clock} className="mb-4">
          ORBIT does <strong>not</strong> scrape or poll quick-commerce apps continuously. Instead, you choose when to
          be reminded to check Smartprix or capture a fresh screenshot.
        </InlineNote>

        {items.length === 0 ? (
          <InlineNote tone="neutral" icon={Info}>
            Capture a price or import an Open Food Facts item first so you have a product to watch.
          </InlineNote>
        ) : (
          <form onSubmit={createAlert} className="space-y-4">
            <Field label="Product" htmlFor="qca-item">
              <Select id="qca-item" value={itemId} onChange={(e) => setItemId(e.target.value)}>
                {items.map((bundle) => (
                  <option key={bundle.item.id} value={bundle.item.id}>
                    {bundle.item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Target price" htmlFor="qca-target">
                <RupeeInput id="qca-target" value={targetPrice} onChange={setTargetPrice} ariaLabel="Target price" />
              </Field>
              <Field label="Recheck reminder cadence" htmlFor="qca-cadence">
                <Select id="qca-cadence" value={intervalHours} onChange={(e) => setIntervalHours(e.target.value)}>
                  <option value="24">Every 24 hours</option>
                  <option value="72">Every 3 days</option>
                  <option value="168">Every 7 days</option>
                </Select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Pincode filter" htmlFor="qca-pincode" optional>
                <Input
                  id="qca-pincode"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Any pincode"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                />
              </Field>
              <Field label="Preferred platform" htmlFor="qca-retailer" optional>
                <Select id="qca-retailer" value={preferredRetailer} onChange={(e) => setPreferredRetailer(e.target.value)}>
                  <option value="">Any platform</option>
                  {QC_RETAILERS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button type="submit" variant="primary" loading={saving} icon={BellRing}>
              Create target alert
            </Button>
          </form>
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-ink">Active alerts &amp; reminders</h3>
            <p className="text-xs text-muted">Evaluated on new observations and scheduled recheck due dates.</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            loading={checkingReminders}
            onClick={() => void checkReminders()}
          >
            Check due reminders
          </Button>
        </div>

        {allAlerts.length === 0 ? (
          <EmptyState
            icon={BellRing}
            title="No quick-commerce alerts yet"
            body="Create a target price on the left to get notified when a new matching observation hits your target or when a recheck reminder is due."
          />
        ) : (
          <div className="space-y-3">
            {allAlerts.map(({ alert, itemName }) => (
              <div key={alert.id} className="card-soft flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{itemName}</span>
                    <Badge tone={alert.isActive ? "cyan" : "neutral"}>
                      {alert.isActive ? "Active" : "Paused"}
                    </Badge>
                    {alert.lastTriggerReason === "target_met" ? <Badge tone="mint">Target met</Badge> : null}
                  </div>
                  <p className="text-xs text-muted">
                    Target <strong className="num text-ink">{formatINR(alert.targetPrice)}</strong>
                    {alert.preferredRetailer ? ` · ${alert.preferredRetailer}` : " · Any platform"}
                    {alert.pincode ? ` · Pin ${alert.pincode}` : ""}
                  </p>
                  <p className="text-[0.7rem] text-dim">
                    Next recheck reminder: {formatDateTimeFull(alert.nextRecheckAt)} ({alert.recheckIntervalHours}h cycle)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const res = await api(`/api/quick-commerce/alerts/${alert.id}`, {
                        method: "PATCH",
                        body: { isActive: !alert.isActive },
                      });
                      if (!res.ok) {
                        toast.error(res.error);
                        return;
                      }
                      await onChanged();
                    }}
                  >
                    {alert.isActive ? "Pause" : "Resume"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    icon={Trash2}
                    aria-label="Delete alert"
                    onClick={async () => {
                      const res = await api(`/api/quick-commerce/alerts/${alert.id}`, { method: "DELETE" });
                      if (!res.ok) {
                        toast.error(res.error);
                        return;
                      }
                      await onChanged();
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
