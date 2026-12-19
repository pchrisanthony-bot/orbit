import { BUDGET_CATEGORY_BY_KEY, isBudgetCategory, type BudgetCategoryKey } from "@/lib/constants";
import { toDateKey } from "@/lib/format";

export type StatementBucket = "essential" | "lifestyle" | "savings" | "income";
export type StatementLineKind = "atm_cash" | "digital_spend" | "essential_bill" | "income_credit" | "transfer";

export interface ParsedStatementLine {
  id: string;
  date: string;
  description: string;
  amount: number;
  direction: "debit" | "credit";
  kind: StatementLineKind;
  bucket: StatementBucket;
  category: string;
  includeByDefault: boolean;
}

export interface StatementParseResult {
  format: "csv" | "text" | "empty";
  lines: ParsedStatementLine[];
  atmWithdrawals: ParsedStatementLine[];
  detectedCashWithdrawn: number;
  digitalDebits: number;
  totalCredits: number;
  dateRange: { from: string | null; to: string | null };
  warnings: string[];
}

export type CashEstimateMethod = "all_withdrawn" | "wallet_remainder" | "share_percent" | "manual_total";

export interface CashEstimateInput {
  method: CashEstimateMethod;
  detectedCashWithdrawn: number;
  digitalDebits: number;
  cashRemainingInWallet?: number;
  sharePercent?: number;
  manualCashAmount?: number;
}

export interface CashEstimateResult {
  method: CashEstimateMethod;
  detectedCashWithdrawn: number;
  estimatedCashSpent: number;
  cashRemainingAssumed: number;
  digitalDebits: number;
  totalImpliedOutflow: number;
  cashSharePct: number;
  explanation: string;
}

export interface CashCategoryAllocation {
  category: BudgetCategoryKey | "groceries" | "commute" | "other_essential";
  label: string;
  bucket: "essential" | "lifestyle";
  percent: number;
  amount: number;
}

const ATM_CASH_RE =
  /\b(atm|atw|cash\s*wdl|cash\s*withdrawal|cwdr|nfs\s*cash|nfs\/|self\s*chq|cash\s*chq|atm\s*cash|cash\s*disp)\b/i;

const INCOME_RE = /\b(salary|payroll|neft\s*cr|imps\s*cr|interest\s*credit|refund|cashback|dividend|stipend)\b/i;

const TRANSFER_RE = /\b(self\s*transfer|own\s*account|cc\s*bill|credit\s*card\s*autopay|sweep|rd\s*installment|fd\s*creation)\b/i;

const CATEGORY_RULES: {
  pattern: RegExp;
  bucket: StatementBucket;
  category: string;
  kind: StatementLineKind;
}[] = [
  { pattern: /\b(rent|landlord|nobroker|maintenance|society)\b/i, bucket: "essential", category: "rent", kind: "essential_bill" },
  { pattern: /\b(emi|loan|bajaj\s*fin|hdfc\s*loan|icici\s*loan)\b/i, bucket: "essential", category: "debt", kind: "essential_bill" },
  {
    pattern: /\b(bescom|mahavitaran|tata\s*power|electricity|water\s*bill|airtel|jiofiber|act\s*fibernet|broadband|gas\s*bill|indane|bharatgas)\b/i,
    bucket: "essential",
    category: "utilities",
    kind: "essential_bill",
  },
  {
    pattern: /\b(grocer|bigbasket|bbnow|blinkit|zepto|instamart|dmart|more\s*super|reliance\s*smart|spencers|mother\s*dairy|amul|sabzi|kirana)\b/i,
    bucket: "essential",
    category: "groceries",
    kind: "essential_bill",
  },
  {
    pattern: /\b(metro|dmrc|bmrc|uber|ola|rapido|namma\s*yatri|petrol|diesel|hpcl|bpcl|iocl|shell|fastag|toll|irctc|local\s*train|bus\s*pass)\b/i,
    bucket: "essential",
    category: "commute",
    kind: "essential_bill",
  },
  { pattern: /\b(insurance|lic|acko|hdfc\s*ergo|star\s*health)\b/i, bucket: "essential", category: "other_essential", kind: "essential_bill" },
  { pattern: /\b(sip|mutual\s*fund|zerodha|groww|coin|ppf|nps|savings\s*goal)\b/i, bucket: "savings", category: "savings", kind: "transfer" },
  { pattern: /\b(swiggy|zomato|eatsure|starbucks|cafe|chai|restaurant|biryani|dominos|pizza|mcdonald|kfc|diner|bakery)\b/i, bucket: "lifestyle", category: "dining", kind: "digital_spend" },
  { pattern: /\b(myntra|ajio|zara|h&m|uniqlo|westside|pantaloons|fabindia|marks\s*&\s*spencer|apparel)\b/i, bucket: "lifestyle", category: "clothing", kind: "digital_spend" },
  { pattern: /\b(nike|adidas|puma|bata|skechers|metro\s*shoes|footwear|sneaker)\b/i, bucket: "lifestyle", category: "footwear", kind: "digital_spend" },
  { pattern: /\b(croma|reliance\s*digital|apple|samsung|amazon|flipkart|boat|headphone|electronics)\b/i, bucket: "lifestyle", category: "electronics", kind: "digital_spend" },
  { pattern: /\b(nykaa|salon|urban\s*company|grooming|barber|sephora|tira)\b/i, bucket: "lifestyle", category: "grooming", kind: "digital_spend" },
  { pattern: /\b(netflix|spotify|prime\s*video|hotstar|bookmyshow|pvr|inox|concert|gaming|steam)\b/i, bucket: "lifestyle", category: "entertainment", kind: "digital_spend" },
  { pattern: /\b(cult\.?fit|gold'?s\s*gym|decathlon|fitness|yoga)\b/i, bucket: "lifestyle", category: "fitness", kind: "digital_spend" },
  { pattern: /\b(indigo|air\s*india|vistara|makemytrip|goibibo|oyo|airbnb|hotel|flight)\b/i, bucket: "lifestyle", category: "travel", kind: "digital_spend" },
  { pattern: /\b(ikea|pepperfry|urban\s*ladder|home\s*centre|chumbak)\b/i, bucket: "lifestyle", category: "home", kind: "digital_spend" },
];

const MONTHS_MAP: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

export function normalizeStatementDate(raw: string, fallbackDate = toDateKey()): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return fallbackDate;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const dmyMatch = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmyMatch) {
    const [, d, m, yRaw] = dmyMatch;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    const monthNum = Number(m);
    const dayNum = Number(d);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }

  // DD MMM YYYY or DD-MMM-YYYY (e.g., 14 Dec 2026)
  const monMatch = cleaned.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[\s-](\d{2,4})$/);
  if (monMatch) {
    const [, d, mon, yRaw] = monMatch;
    const m = MONTHS_MAP[mon.toLowerCase()];
    if (m) {
      const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
      return `${y}-${m}-${d.padStart(2, "0")}`;
    }
  }

  return fallbackDate;
}

function parseMoneyCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/[₹,\s]/g, "")
    .replace(/^(?:rs\.?|inr)/i, "")
    .replace(/\(([^)]+)\)/, "-$1")
    .trim();
  if (!cleaned || cleaned === "-" || cleaned === "--") return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num === 0) return null;
  return Math.round(Math.abs(num) * 100) / 100;
}

function splitCsvRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function classifyStatementLine(
  description: string,
  direction: "debit" | "credit",
): { kind: StatementLineKind; bucket: StatementBucket; category: string; includeByDefault: boolean } {
  if (direction === "credit") {
    if (INCOME_RE.test(description)) {
      return { kind: "income_credit", bucket: "income", category: "income", includeByDefault: false };
    }
    return { kind: "transfer", bucket: "income", category: "income", includeByDefault: false };
  }

  if (ATM_CASH_RE.test(description)) {
    return { kind: "atm_cash", bucket: "lifestyle", category: "misc", includeByDefault: false };
  }

  if (TRANSFER_RE.test(description)) {
    return { kind: "transfer", bucket: "essential", category: "other_essential", includeByDefault: false };
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(description)) {
      return {
        kind: rule.kind,
        bucket: rule.bucket,
        category: rule.category,
        includeByDefault: true,
      };
    }
  }

  return { kind: "digital_spend", bucket: "lifestyle", category: "misc", includeByDefault: true };
}

function detectColumns(headers: string[]): {
  dateIdx: number;
  descIdx: number;
  debitIdx: number;
  creditIdx: number;
  amountIdx: number;
  typeIdx: number;
} {
  const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const find = (candidates: string[]) => norm.findIndex((h) => candidates.some((c) => h.includes(c)));

  const dateIdx = find(["txndate", "transactiondate", "valuedate", "date"]);
  const descIdx = find(["narration", "description", "particulars", "remarks", "details", "memo"]);
  const debitIdx = find(["withdrawal", "debit", "dramt", "paidout"]);
  const creditIdx = find(["deposit", "credit", "cramt", "paidin"]);
  const amountIdx = find(["amount", "txnamount"]);
  const typeIdx = find(["type", "drcr", "crdr", "indicator"]);

  return { dateIdx, descIdx, debitIdx, creditIdx, amountIdx, typeIdx };
}

function parseFreeformLines(rawLines: string[], fallbackDate: string): ParsedStatementLine[] {
  const parsed: ParsedStatementLine[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i].trim();
    if (!line || line.length < 6) continue;

    const dateMatch = line.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[\s-][A-Za-z]{3}[\s-]\d{2,4})/);
    const moneyMatches = Array.from(line.matchAll(/(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*\.[0-9]{1,2}|[0-9][0-9,]{2,})\b/gi));
    if (moneyMatches.length === 0) continue;

    const lastMoney = moneyMatches[moneyMatches.length - 1];
    const amount = parseMoneyCell(lastMoney[1]);
    if (!amount) continue;

    const isCredit = /\b(cr|credit|deposit)\b/i.test(line) && !/\b(dr|debit|withdrawal|wdl)\b/i.test(line);
    const direction: "debit" | "credit" = isCredit ? "credit" : "debit";

    const desc = line
      .replace(dateMatch?.[0] ?? "", "")
      .replace(lastMoney[0], "")
      .replace(/\b(dr|cr|debit|credit)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (desc.length < 2) continue;

    const date = dateMatch ? normalizeStatementDate(dateMatch[0], fallbackDate) : fallbackDate;
    const classified = classifyStatementLine(desc, direction);
    parsed.push({
      id: `stmt_${i + 1}`,
      date,
      description: desc.slice(0, 90),
      amount,
      direction,
      ...classified,
    });
  }
  return parsed;
}

/**
 * Parses Indian bank statement CSV/TSV exports or pasted statement rows locally
 * without requiring bank passwords, OTPs, or external APIs.
 */
export function parseBankStatement(rawText: string, fallbackDate = toDateKey()): StatementParseResult {
  const normalized = rawText.replace(/^\uFEFF/, "").trim();
  if (!normalized) {
    return {
      format: "empty",
      lines: [],
      atmWithdrawals: [],
      detectedCashWithdrawn: 0,
      digitalDebits: 0,
      totalCredits: 0,
      dateRange: { from: null, to: null },
      warnings: ["No statement rows found. Upload a CSV/TXT export or paste statement lines."],
    };
  }

  const rawLines = normalized.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const firstSample = rawLines.slice(0, 5).join("\n");
  const delimiter = firstSample.includes("\t") ? "\t" : firstSample.includes(";") ? ";" : ",";

  let headerIdx = -1;
  let cols = { dateIdx: -1, descIdx: -1, debitIdx: -1, creditIdx: -1, amountIdx: -1, typeIdx: -1 };

  for (let i = 0; i < Math.min(rawLines.length, 15); i += 1) {
    const cells = splitCsvRow(rawLines[i], delimiter);
    if (cells.length < 3) continue;
    const candidate = detectColumns(cells);
    if (
      candidate.descIdx !== -1 &&
      (candidate.debitIdx !== -1 || candidate.creditIdx !== -1 || candidate.amountIdx !== -1)
    ) {
      headerIdx = i;
      cols = candidate;
      break;
    }
  }

  let parsedLines: ParsedStatementLine[] = [];
  let format: "csv" | "text" = "text";

  if (headerIdx !== -1) {
    format = "csv";
    for (let i = headerIdx + 1; i < rawLines.length; i += 1) {
      const cells = splitCsvRow(rawLines[i], delimiter);
      if (cells.length < 2) continue;

      const rawDesc = cells[cols.descIdx]?.trim() ?? "";
      if (!rawDesc || /^(opening|closing)\s+balance/i.test(rawDesc)) continue;

      const rawDate = cols.dateIdx !== -1 ? cells[cols.dateIdx] ?? "" : "";
      const date = normalizeStatementDate(rawDate, fallbackDate);

      let direction: "debit" | "credit" | null = null;
      let amount: number | null = null;

      if (cols.debitIdx !== -1 || cols.creditIdx !== -1) {
        const debitVal = cols.debitIdx !== -1 ? parseMoneyCell(cells[cols.debitIdx]) : null;
        const creditVal = cols.creditIdx !== -1 ? parseMoneyCell(cells[cols.creditIdx]) : null;
        if (debitVal !== null) {
          direction = "debit";
          amount = debitVal;
        } else if (creditVal !== null) {
          direction = "credit";
          amount = creditVal;
        }
      } else if (cols.amountIdx !== -1) {
        const rawAmt = cells[cols.amountIdx] ?? "";
        const val = parseMoneyCell(rawAmt);
        if (val !== null) {
          amount = val;
          const typeCell = cols.typeIdx !== -1 ? (cells[cols.typeIdx] ?? "").toLowerCase() : "";
          const isNegative = rawAmt.trim().startsWith("-") || /\([^)]+\)/.test(rawAmt);
          if (typeCell.includes("cr") || typeCell.includes("credit") || typeCell.includes("deposit")) {
            direction = "credit";
          } else if (typeCell.includes("dr") || typeCell.includes("debit") || typeCell.includes("withdraw") || isNegative) {
            direction = "debit";
          } else {
            direction = INCOME_RE.test(rawDesc) ? "credit" : "debit";
          }
        }
      }

      if (!amount || !direction) continue;
      const classified = classifyStatementLine(rawDesc, direction);
      parsedLines.push({
        id: `stmt_${i}`,
        date,
        description: rawDesc.slice(0, 90),
        amount,
        direction,
        ...classified,
      });
    }
  } else {
    parsedLines = parseFreeformLines(rawLines, fallbackDate);
  }

  const atmWithdrawals = parsedLines.filter((line) => line.kind === "atm_cash");
  const detectedCashWithdrawn = Math.round(atmWithdrawals.reduce((acc, l) => acc + l.amount, 0));
  const digitalDebits = Math.round(
    parsedLines
      .filter((line) => line.direction === "debit" && line.kind !== "atm_cash")
      .reduce((acc, l) => acc + l.amount, 0),
  );
  const totalCredits = Math.round(
    parsedLines.filter((line) => line.direction === "credit").reduce((acc, l) => acc + l.amount, 0),
  );

  const sortedDates = parsedLines.map((l) => l.date).sort();
  const warnings: string[] = [];
  if (parsedLines.length === 0) {
    warnings.push(
      "Could not detect transaction rows. Export a CSV/TXT statement from your bank or paste lines with Date, Narration, and Amount.",
    );
  } else if (atmWithdrawals.length === 0) {
    warnings.push(
      "No ATM or cash withdrawal lines were detected in this statement. You can still enter cash expenditure directly below.",
    );
  }

  return {
    format,
    lines: parsedLines,
    atmWithdrawals,
    detectedCashWithdrawn,
    digitalDebits,
    totalCredits,
    dateRange: {
      from: sortedDates[0] ?? null,
      to: sortedDates[sortedDates.length - 1] ?? null,
    },
    warnings,
  };
}

/**
 * Computes transparent cash-expenditure options from detected ATM/cash
 * withdrawals and the user's chosen estimation method.
 */
export function calculateCashEstimate(input: CashEstimateInput): CashEstimateResult {
  const withdrawn = Math.max(0, Math.round(input.detectedCashWithdrawn));
  const digital = Math.max(0, Math.round(input.digitalDebits));
  let estimated = 0;
  let remaining = 0;
  let explanation = "";

  switch (input.method) {
    case "all_withdrawn": {
      estimated = withdrawn;
      remaining = 0;
      explanation = `Assumes 100% of your ₹${withdrawn.toLocaleString("en-IN")} in detected ATM/cash withdrawals was spent.`;
      break;
    }
    case "wallet_remainder": {
      const inWallet = Math.max(0, Math.round(input.cashRemainingInWallet ?? 0));
      estimated = Math.max(0, withdrawn - inWallet);
      remaining = Math.min(withdrawn, inWallet);
      explanation = `₹${withdrawn.toLocaleString("en-IN")} withdrawn minus ₹${inWallet.toLocaleString("en-IN")} still in wallet/cash on hand.`;
      break;
    }
    case "share_percent": {
      const pct = Math.max(0, Math.min(100, Math.round(input.sharePercent ?? 75)));
      estimated = Math.round((withdrawn * pct) / 100);
      remaining = Math.max(0, withdrawn - estimated);
      explanation = `${pct}% of ₹${withdrawn.toLocaleString("en-IN")} withdrawn estimated as spent (₹${remaining.toLocaleString("en-IN")} kept unspent).`;
      break;
    }
    case "manual_total": {
      estimated = Math.max(0, Math.round(input.manualCashAmount ?? 0));
      remaining = Math.max(0, withdrawn - estimated);
      explanation = `User-entered cash expenditure of ₹${estimated.toLocaleString("en-IN")} (includes cash spent outside ATM withdrawals).`;
      break;
    }
  }

  const totalImpliedOutflow = digital + estimated;
  const cashSharePct = totalImpliedOutflow > 0 ? Math.round((estimated / totalImpliedOutflow) * 1000) / 10 : 0;

  return {
    method: input.method,
    detectedCashWithdrawn: withdrawn,
    estimatedCashSpent: estimated,
    cashRemainingAssumed: remaining,
    digitalDebits: digital,
    totalImpliedOutflow,
    cashSharePct,
    explanation,
  };
}

export const DEFAULT_CASH_SPLIT_PRESETS: {
  id: string;
  label: string;
  description: string;
  splits: { category: CashCategoryAllocation["category"]; label: string; bucket: "essential" | "lifestyle"; percent: number }[];
}[] = [
  {
    id: "everyday_mix",
    label: "Everyday Indian mix",
    description: "40% local groceries & sabzi, 25% auto/commute, 20% tea/snacks & dining, 15% misc",
    splits: [
      { category: "groceries", label: "Groceries & sabzi", bucket: "essential", percent: 40 },
      { category: "commute", label: "Auto / local commute", bucket: "essential", percent: 25 },
      { category: "dining", label: "Tea, snacks & dining", bucket: "lifestyle", percent: 20 },
      { category: "misc", label: "Miscellaneous cash", bucket: "lifestyle", percent: 15 },
    ],
  },
  {
    id: "essentials_first",
    label: "Mostly groceries & commute",
    description: "60% groceries & household, 30% local commute, 10% misc",
    splits: [
      { category: "groceries", label: "Groceries & household", bucket: "essential", percent: 60 },
      { category: "commute", label: "Auto / local commute", bucket: "essential", percent: 30 },
      { category: "misc", label: "Miscellaneous cash", bucket: "lifestyle", percent: 10 },
    ],
  },
  {
    id: "single_misc",
    label: "All in Miscellaneous lifestyle",
    description: "100% tracked in Miscellaneous discretionary budget",
    splits: [{ category: "misc", label: "Cash expenditure (Miscellaneous)", bucket: "lifestyle", percent: 100 }],
  },
];

export function allocateCashAcrossCategories(
  totalCash: number,
  splits: { category: CashCategoryAllocation["category"]; label: string; bucket: "essential" | "lifestyle"; percent: number }[],
): CashCategoryAllocation[] {
  const safeTotal = Math.max(0, Math.round(totalCash));
  if (safeTotal === 0 || splits.length === 0) return [];

  const totalPct = splits.reduce((acc, s) => acc + Math.max(0, s.percent), 0) || 100;
  let assigned = 0;

  return splits.map((split, index) => {
    const isLast = index === splits.length - 1;
    const amount = isLast
      ? Math.max(0, safeTotal - assigned)
      : Math.round((safeTotal * Math.max(0, split.percent)) / totalPct);
    assigned += amount;
    return {
      category: split.category,
      label: split.label,
      bucket: split.bucket,
      percent: split.percent,
      amount,
    };
  });
}

export function statementCategoryLabel(category: string): string {
  if (isBudgetCategory(category)) return BUDGET_CATEGORY_BY_KEY[category].label;
  const essentials: Record<string, string> = {
    rent: "Rent & housing",
    debt: "EMIs & debt",
    utilities: "Utilities & bills",
    groceries: "Groceries",
    commute: "Commute",
    other_essential: "Other essentials",
    savings: "Savings",
    income: "Income",
  };
  return essentials[category] ?? category;
}

export const SAMPLE_STATEMENT_CSV = [
  "Date,Narration,Withdrawal,Deposit",
  "01/12/2026,NEFT CR SALARY ACME INDIA PVT LTD,,65000",
  "02/12/2026,IMPS/RENT/LANDLORD DEC,18000,",
  "04/12/2026,ATM WDL INDIRANAGAR 560038,4000,",
  "05/12/2026,UPI/BIGBASKET/GROCERIES,2850,",
  "06/12/2026,UPI/ZOMATO/DINNER ORDER,740,",
  "08/12/2026,BESCOM ELECTRICITY BILL,1450,",
  "10/12/2026,NFS CASH WDL KORAMANGALA ATM,3000,",
  "12/12/2026,UPI/UBER INDIA/OFFICE RIDE,480,",
  "14/12/2026,UPI/MYNTRA/WINTER JACKET,1999,",
  "15/12/2026,ATM CASH WDL MG ROAD,1500,",
].join("\n");
