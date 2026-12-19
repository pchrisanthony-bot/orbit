"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  FlaskConical,
  Lock,
  Percent,
  SlidersHorizontal,
  Upload,
  Wallet,
} from "lucide-react";
import { useToast } from "@/components/toast";
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  InlineNote,
  RupeeInput,
  SectionTitle,
  Segmented,
  Select,
  Textarea,
} from "@/components/ui";
import { api } from "@/lib/client/api";
import { BUDGET_CATEGORIES } from "@/lib/constants";
import {
  DEFAULT_CASH_SPLIT_PRESETS,
  SAMPLE_STATEMENT_CSV,
  allocateCashAcrossCategories,
  calculateCashEstimate,
  parseBankStatement,
  statementCategoryLabel,
  type CashEstimateMethod,
  type ParsedStatementLine,
  type StatementBucket,
} from "@/lib/engine/statement";
import { cn, formatDateShort, formatINR, toDateKey } from "@/lib/format";

const IMPORT_CATEGORIES: { value: string; label: string; defaultBucket: StatementBucket }[] = [
  ...BUDGET_CATEGORIES.map((c) => ({ value: c.key, label: `${c.label} (lifestyle)`, defaultBucket: "lifestyle" as const })),
  { value: "groceries", label: "Groceries (essential)", defaultBucket: "essential" },
  { value: "commute", label: "Commute (essential)", defaultBucket: "essential" },
  { value: "utilities", label: "Utilities & bills (essential)", defaultBucket: "essential" },
  { value: "rent", label: "Rent & housing (essential)", defaultBucket: "essential" },
  { value: "debt", label: "EMIs & debt (essential)", defaultBucket: "essential" },
  { value: "other_essential", label: "Other essentials (essential)", defaultBucket: "essential" },
  { value: "savings", label: "Savings", defaultBucket: "savings" },
  { value: "income", label: "Income", defaultBucket: "income" },
];

function extractBasicPdfText(buffer: ArrayBuffer): string {
  const raw = new TextDecoder("latin1").decode(buffer);
  const chunks: string[] = [];
  for (const match of raw.matchAll(/\(([^()\\]{2,120})\)/g)) {
    const cleaned = match[1].replace(/[^\x20-\x7E]/g, " ").trim();
    if (cleaned.length >= 2) chunks.push(cleaned);
  }
  return chunks.join(" ");
}

export function StatementImporter({ onImported }: { onImported: () => void }) {
  const router = useRouter();
  const { push } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [isSample, setIsSample] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  // Parsed lines & editable overrides
  const parsed = useMemo(() => parseBankStatement(rawText), [rawText]);
  const [overrides, setOverrides] = useState<
    Record<string, { included: boolean; category: string; bucket: StatementBucket }>
  >({});

  // Cash expenditure estimation options
  const [cashMethod, setCashMethod] = useState<CashEstimateMethod>("wallet_remainder");
  const [cashInWallet, setCashInWallet] = useState(1500);
  const [sharePercent, setSharePercent] = useState(75);
  const [manualCash, setManualCash] = useState(3000);
  const [includeCashEstimate, setIncludeCashEstimate] = useState(true);
  const [splitPresetId, setSplitPresetId] = useState<string>(DEFAULT_CASH_SPLIT_PRESETS[0].id);
  const [singleCashCategory, setSingleCashCategory] = useState<string>("misc");
  const [cashLogDate, setCashLogDate] = useState<string>(() => toDateKey());
  const [importing, setImporting] = useState(false);

  const effectiveLines = useMemo(() => {
    return parsed.lines.map((line) => {
      const ov = overrides[line.id];
      return {
        ...line,
        included: ov?.included ?? line.includeByDefault,
        category: ov?.category ?? line.category,
        bucket: ov?.bucket ?? line.bucket,
      };
    });
  }, [parsed.lines, overrides]);

  const cashEstimate = useMemo(
    () =>
      calculateCashEstimate({
        method: cashMethod,
        detectedCashWithdrawn: parsed.detectedCashWithdrawn,
        digitalDebits: parsed.digitalDebits,
        cashRemainingInWallet: cashInWallet,
        sharePercent,
        manualCashAmount: manualCash,
      }),
    [cashMethod, parsed.detectedCashWithdrawn, parsed.digitalDebits, cashInWallet, sharePercent, manualCash],
  );

  const cashAllocations = useMemo(() => {
    if (!includeCashEstimate || cashEstimate.estimatedCashSpent <= 0) return [];
    if (splitPresetId === "custom_single") {
      const found = IMPORT_CATEGORIES.find((c) => c.value === singleCashCategory);
      const bucket = found?.defaultBucket === "essential" ? "essential" : "lifestyle";
      return [
        {
          category: singleCashCategory as "misc",
          label: `Estimated cash (${statementCategoryLabel(singleCashCategory)})`,
          bucket,
          percent: 100,
          amount: cashEstimate.estimatedCashSpent,
        },
      ];
    }
    const preset = DEFAULT_CASH_SPLIT_PRESETS.find((p) => p.id === splitPresetId) ?? DEFAULT_CASH_SPLIT_PRESETS[0];
    return allocateCashAcrossCategories(cashEstimate.estimatedCashSpent, preset.splits);
  }, [includeCashEstimate, cashEstimate.estimatedCashSpent, splitPresetId, singleCashCategory]);

  const selectedBankRows = effectiveLines.filter((l) => l.included);
  const totalItemsToImport = selectedBankRows.length + cashAllocations.filter((a) => a.amount > 0).length;

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setIsSample(false);
    setPdfNotice(null);
    setOverrides({});

    const lower = file.name.toLowerCase();
    if (lower.endsWith(".pdf") || file.type === "application/pdf") {
      const buffer = await file.arrayBuffer();
      const extracted = extractBasicPdfText(buffer);
      const candidate = parseBankStatement(extracted);
      if (candidate.lines.length > 0) {
        setRawText(extracted);
        push({
          title: `Extracted ${candidate.lines.length} rows from PDF`,
          description: "Review every row and your cash expenditure option before importing.",
          tone: "info",
        });
      } else {
        setRawText("");
        setShowPaste(true);
        setPdfNotice(
          "This PDF appears encrypted, compressed, or scanned. Export a CSV/Excel-to-CSV statement from your bank app, or paste statement rows below.",
        );
      }
      return;
    }

    const text = await file.text();
    setRawText(text);
    const result = parseBankStatement(text);
    if (result.lines.length > 0) {
      push({
        title: `Parsed ${result.lines.length} statement rows`,
        description:
          result.atmWithdrawals.length > 0
            ? `Detected ${result.atmWithdrawals.length} ATM/cash withdrawal(s) totalling ${formatINR(result.detectedCashWithdrawn)}.`
            : "Choose a cash expenditure option below if you also spent cash.",
        tone: "success",
      });
    }
  }

  function loadSampleCsv() {
    setFileName("sample-indian-bank-statement.csv");
    setIsSample(true);
    setPdfNotice(null);
    setOverrides({});
    setRawText(SAMPLE_STATEMENT_CSV);
    setCashMethod("wallet_remainder");
    setCashInWallet(1500);
    setCashLogDate("2026-12-15");
  }

  function setLineOverride(line: ParsedStatementLine, patch: Partial<{ included: boolean; category: string; bucket: StatementBucket }>) {
    setOverrides((prev) => {
      const curr = prev[line.id] ?? {
        included: line.includeByDefault,
        category: line.category,
        bucket: line.bucket,
      };
      return { ...prev, [line.id]: { ...curr, ...patch } };
    });
  }

  async function importSelected() {
    const itemsToSend = [
      ...selectedBankRows.map((row) => ({
        category: row.category,
        description: row.description,
        amount: Math.round(row.amount),
        bucket: row.bucket,
        occurredOn: row.date,
        source: "statement_import" as const,
      })),
      ...cashAllocations
        .filter((a) => a.amount > 0)
        .map((a) => ({
          category: a.category,
          description: `Cash spend estimate — ${a.label}`,
          amount: Math.round(a.amount),
          bucket: a.bucket,
          occurredOn: cashLogDate || toDateKey(),
          source: "cash_estimate" as const,
        })),
    ].filter((item) => item.amount >= 1);

    if (itemsToSend.length === 0) {
      push({ title: "Select at least one statement row or cash estimate to import.", tone: "error" });
      return;
    }

    setImporting(true);
    const res = await api<{ importedCount: number }>("/api/transactions/import", {
      method: "POST",
      body: { items: itemsToSend },
    });
    setImporting(false);

    if (!res.ok) {
      push({ title: res.error, tone: "error" });
      return;
    }

    push({
      title: `Imported ${res.data.importedCount} entries into My Money`,
      description: "Your category budgets, dashboard, and monthly review now reflect these entries.",
      tone: "success",
    });
    router.refresh();
    onImported();
  }

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <SectionTitle
              icon={FileSpreadsheet}
              title="Upload bank statement & estimate cash spending"
              subtitle="Import a CSV/TXT bank export (or paste statement rows) to classify digital debits, detect ATM withdrawals, and choose how much cash expenditure to include."
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" icon={FlaskConical} onClick={loadSampleCsv}>
              Load sample statement
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShowPaste((v) => !v)}>
              {showPaste ? "Hide paste box" : "Paste rows manually"}
            </Button>
          </div>
        </div>

        <InlineNote tone="info" icon={Lock} className="mb-5">
          <strong>Private &amp; credential-free:</strong> Statements are parsed locally in your browser. ORBIT never asks
          for bank passwords, net-banking logins, OTPs, or UPI PINs, and raw files are never uploaded.
        </InlineNote>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt,.pdf,text/csv,text/plain,application/pdf"
          className="sr-only"
          aria-label="Upload bank statement file"
          onChange={(e) => void handleFileUpload(e.target.files?.[0])}
        />

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFileUpload(e.dataTransfer.files?.[0]);
          }}
          className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-navy-900/50 p-6 text-center transition-colors hover:border-brand/50"
        >
          <div className="mb-3 flex size-11 items-center justify-center rounded-2xl border border-brand/25 bg-brand/10 text-brand">
            <Upload className="size-5" aria-hidden />
          </div>
          <p className="text-sm font-semibold text-ink">
            {fileName ? `Loaded: ${fileName}` : "Drop your bank statement CSV / TXT export here"}
          </p>
          <p className="mt-1 max-w-md text-xs text-muted">
            Supports HDFC, ICICI, SBI, Axis, Kotak and standard Date / Narration / Debit / Credit CSV exports.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button variant="primary" size="md" icon={Upload} onClick={() => fileInputRef.current?.click()}>
              Select statement file
            </Button>
            {rawText ? (
              <Button
                variant="ghost"
                size="md"
                onClick={() => {
                  setRawText("");
                  setFileName(null);
                  setIsSample(false);
                  setOverrides({});
                  setPdfNotice(null);
                }}
              >
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        {isSample ? (
          <InlineNote tone="warning" icon={FlaskConical} className="mt-4">
            <strong>Sample statement loaded (demonstration only):</strong> Replace this with your own exported CSV/TXT
            statement whenever you&apos;re ready.
          </InlineNote>
        ) : null}

        {pdfNotice ? (
          <InlineNote tone="warning" icon={AlertCircle} className="mt-4">
            {pdfNotice}
          </InlineNote>
        ) : null}

        {showPaste ? (
          <div className="mt-4 space-y-2">
            <Field label="Paste bank statement rows (CSV or lines with Date, Description, Amount)" htmlFor="stmt-paste">
              <Textarea
                id="stmt-paste"
                rows={5}
                placeholder={"04/12/2026,ATM WDL INDIRANAGAR,4000,\n05/12/2026,UPI/BIGBASKET/GROCERIES,2850,"}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setFileName("Pasted statement text");
                  setIsSample(false);
                  setOverrides({});
                }}
              />
            </Field>
          </div>
        ) : null}
      </Card>

      {/* Cash Expenditure Estimation Options (always available, enhanced when statement loaded) */}
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <Card className="p-5 sm:p-6">
          <SectionTitle
            icon={Banknote}
            title="Cash expenditure options"
            subtitle="Statements show ATM withdrawals, not what stayed in your wallet. Choose how ORBIT should estimate your cash spending."
          />

          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="card-soft p-3">
              <div className="text-[0.66rem] text-dim uppercase">Digital debits</div>
              <div className="font-display num mt-1 text-lg font-semibold text-ink">
                {formatINR(parsed.digitalDebits)}
              </div>
            </div>
            <div className="card-soft p-3">
              <div className="text-[0.66rem] text-dim uppercase">ATM / cash wdl</div>
              <div className="font-display num mt-1 text-lg font-semibold text-amber">
                {formatINR(parsed.detectedCashWithdrawn)}
              </div>
              <div className="text-[0.65rem] text-dim">{parsed.atmWithdrawals.length} withdrawal(s)</div>
            </div>
            <div className="card-soft border-brand/25 p-3">
              <div className="text-[0.66rem] text-brand uppercase">Est. cash spent</div>
              <div className="font-display num mt-1 text-lg font-semibold text-brand">
                {formatINR(cashEstimate.estimatedCashSpent)}
              </div>
            </div>
            <div className="card-soft p-3">
              <div className="text-[0.66rem] text-dim uppercase">Cash share</div>
              <div className="font-display num mt-1 text-lg font-semibold text-mint">
                {cashEstimate.cashSharePct}%
              </div>
              <div className="text-[0.65rem] text-dim">of outflow</div>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold tracking-wide text-dim uppercase">Choose estimation method</p>

            {[
              {
                id: "all_withdrawn" as const,
                title: "All ATM / cash withdrawals spent (100%)",
                desc: `Count the full ${formatINR(parsed.detectedCashWithdrawn)} withdrawn from ATMs as spent.`,
              },
              {
                id: "wallet_remainder" as const,
                title: "Withdrawn minus cash still in wallet",
                desc: "Subtract the cash you still have on hand so unspent cash isn't counted as expenditure.",
              },
              {
                id: "share_percent" as const,
                title: "Estimated % of withdrawn cash spent",
                desc: "Pick 25%, 50%, 75%, 90% or a custom percentage of ATM cash.",
              },
              {
                id: "manual_total" as const,
                title: "Enter exact cash expenditure directly",
                desc: "Use when you spent cash from an existing wallet float, family cash, or had no ATM lines.",
              },
            ].map((option) => {
              const active = cashMethod === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCashMethod(option.id)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all",
                    active
                      ? "border-brand/50 bg-brand/[0.07]"
                      : "border-line bg-white/[0.015] hover:border-line-strong",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                      active ? "border-brand bg-brand text-navy-950" : "border-line-strong",
                    )}
                  >
                    {active ? <Check className="size-3" /> : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">{option.title}</span>
                    <span className="mt-0.5 block text-xs text-muted">{option.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {cashMethod === "wallet_remainder" ? (
            <div className="mt-4">
              <Field label="Cash still left in your wallet / at home" htmlFor="cash-wallet-rem">
                <RupeeInput
                  id="cash-wallet-rem"
                  value={cashInWallet}
                  onChange={setCashInWallet}
                  ariaLabel="Cash still in wallet"
                />
              </Field>
            </div>
          ) : null}

          {cashMethod === "share_percent" ? (
            <div className="mt-4 space-y-2">
              <p className="text-xs font-medium text-muted">Share of withdrawn cash spent</p>
              <div className="flex flex-wrap items-center gap-2">
                {[25, 50, 75, 90].map((pct) => (
                  <Chip key={pct} active={sharePercent === pct} onClick={() => setSharePercent(pct)}>
                    <Percent className="size-3" /> {pct}%
                  </Chip>
                ))}
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={sharePercent}
                  aria-label="Custom cash share percentage"
                  onChange={(e) => setSharePercent(Number(e.target.value))}
                  className="ml-2 accent-cyan-300"
                />
                <span className="num text-xs font-semibold text-brand">{sharePercent}%</span>
              </div>
            </div>
          ) : null}

          {cashMethod === "manual_total" ? (
            <div className="mt-4">
              <Field label="Total cash expenditure to record" htmlFor="cash-manual-amt">
                <RupeeInput
                  id="cash-manual-amt"
                  value={manualCash}
                  onChange={setManualCash}
                  ariaLabel="Manual cash expenditure"
                />
              </Field>
            </div>
          ) : null}

          <InlineNote tone="neutral" icon={Wallet} className="mt-4">
            <strong>Calculation:</strong> {cashEstimate.explanation}
          </InlineNote>
        </Card>

        {/* Cash Category Split & Import Confirmation */}
        <Card className="p-5 sm:p-6">
          <SectionTitle
            icon={SlidersHorizontal}
            title="How to categorize cash spending"
            subtitle="Split your estimated cash spend across everyday categories or log it under one category."
          />

          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-line bg-navy-900/50 px-3.5 py-2.5">
              <span className="text-sm font-medium text-ink">Include estimated cash in import</span>
              <Segmented
                size="sm"
                ariaLabel="Include cash estimate"
                value={includeCashEstimate ? "yes" : "no"}
                onChange={(v) => setIncludeCashEstimate(v === "yes")}
                options={[
                  { value: "yes", label: "Yes" },
                  { value: "no", label: "Skip" },
                ]}
              />
            </div>

            {includeCashEstimate ? (
              <>
                <Field label="Cash split preset" htmlFor="cash-split-preset">
                  <Select
                    id="cash-split-preset"
                    value={splitPresetId}
                    onChange={(e) => setSplitPresetId(e.target.value)}
                  >
                    {DEFAULT_CASH_SPLIT_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                    <option value="custom_single">Custom single category</option>
                  </Select>
                </Field>

                {splitPresetId === "custom_single" ? (
                  <Field label="Assign all cash spending to" htmlFor="cash-single-cat">
                    <Select
                      id="cash-single-cat"
                      value={singleCashCategory}
                      onChange={(e) => setSingleCashCategory(e.target.value)}
                    >
                      {IMPORT_CATEGORIES.filter((c) => c.value !== "income" && c.value !== "savings").map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : null}

                <Field label="Date to record cash estimate" htmlFor="cash-log-date">
                  <input
                    id="cash-log-date"
                    type="date"
                    value={cashLogDate}
                    max={toDateKey()}
                    onChange={(e) => setCashLogDate(e.target.value)}
                    className="field-input"
                  />
                </Field>

                {cashAllocations.length > 0 ? (
                  <div className="space-y-2 rounded-2xl border border-line bg-navy-900/50 p-3.5">
                    <p className="text-[0.7rem] font-semibold tracking-wide text-dim uppercase">
                      Cash entries to be logged ({formatINR(cashEstimate.estimatedCashSpent)})
                    </p>
                    {cashAllocations.map((alloc) => (
                      <div key={alloc.category + alloc.label} className="flex items-center justify-between text-xs">
                        <span className="text-muted">
                          {alloc.label} <span className="text-dim">({alloc.bucket})</span>
                        </span>
                        <span className="num font-semibold text-ink">{formatINR(alloc.amount)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <InlineNote tone="neutral" icon={AlertCircle}>
                    Estimated cash spent is ₹0 — no cash lines will be created.
                  </InlineNote>
                )}
              </>
            ) : null}

            <div className="border-t border-line pt-4">
              <Button
                variant="primary"
                className="w-full"
                icon={CheckCircle2}
                loading={importing}
                disabled={importing || totalItemsToImport === 0}
                onClick={() => void importSelected()}
              >
                Import {selectedBankRows.length} bank row{selectedBankRows.length === 1 ? "" : "s"}
                {cashAllocations.length > 0 ? ` + ${cashAllocations.length} cash line(s)` : ""}
              </Button>
              <p className="mt-2 text-center text-[0.7rem] text-dim">
                Total implied outflow: {formatINR(cashEstimate.totalImpliedOutflow)} (
                {formatINR(parsed.digitalDebits)} digital + {formatINR(cashEstimate.estimatedCashSpent)} cash est.)
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Parsed Bank Statement Transactions Table */}
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-ink">Parsed bank statement lines</h3>
            <p className="text-xs text-muted">
              {parsed.lines.length} rows detected
              {parsed.dateRange.from && parsed.dateRange.to
                ? ` · ${formatDateShort(parsed.dateRange.from)} to ${formatDateShort(parsed.dateRange.to)}`
                : ""}
              {" · "}ATM withdrawals are unchecked by default so they aren&apos;t double-counted with your cash estimate.
            </p>
          </div>
        </div>

        {parsed.warnings.map((w) => (
          <InlineNote key={w} tone="warning" icon={AlertCircle} className="mb-4">
            {w}
          </InlineNote>
        ))}

        {effectiveLines.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No statement rows loaded yet"
            body="Upload a CSV/TXT bank export or click 'Load sample statement' above to inspect detected transactions and cash withdrawals."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-line bg-navy-900/70 text-[0.68rem] tracking-wide text-dim uppercase">
                <tr>
                  <th className="px-3 py-3">Import</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Narration</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {effectiveLines.map((line) => (
                  <tr key={line.id} className={cn("hover:bg-white/[0.02]", !line.included && "opacity-65")}>
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={line.included}
                        aria-label={`Include ${line.description}`}
                        onChange={(e) => setLineOverride(line, { included: e.target.checked })}
                        className="size-4 accent-cyan-300"
                      />
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted">{formatDateShort(line.date)}</td>
                    <td className="max-w-[260px] truncate px-3 py-2.5 font-medium text-ink" title={line.description}>
                      {line.description}
                    </td>
                    <td className="px-3 py-2.5">
                      {line.kind === "atm_cash" ? (
                        <Badge tone="amber">ATM / Cash wdl</Badge>
                      ) : line.direction === "credit" ? (
                        <Badge tone="mint">Credit</Badge>
                      ) : (
                        <Badge tone="neutral">{line.bucket}</Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <select
                        aria-label={`Category for ${line.description}`}
                        value={line.category}
                        onChange={(e) => {
                          const cat = e.target.value;
                          const meta = IMPORT_CATEGORIES.find((c) => c.value === cat);
                          setLineOverride(line, {
                            category: cat,
                            bucket: meta?.defaultBucket ?? line.bucket,
                          });
                        }}
                        className="field-select h-8 py-1 text-xs"
                      >
                        {IMPORT_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="num px-3 py-2.5 text-right font-semibold text-ink">
                      {line.direction === "credit" ? "+" : ""}
                      {formatINR(line.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
