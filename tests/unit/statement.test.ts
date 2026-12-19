import { describe, expect, it } from "vitest";
import {
  DEFAULT_CASH_SPLIT_PRESETS,
  SAMPLE_STATEMENT_CSV,
  allocateCashAcrossCategories,
  calculateCashEstimate,
  normalizeStatementDate,
  parseBankStatement,
} from "@/lib/engine/statement";

describe("bank statement parser", () => {
  it("parses Indian bank CSV statements, classifies categories, and isolates ATM withdrawals", () => {
    const parsed = parseBankStatement(SAMPLE_STATEMENT_CSV, "2026-12-18");
    expect(parsed.format).toBe("csv");
    expect(parsed.lines).toHaveLength(10);
    expect(parsed.atmWithdrawals).toHaveLength(3);
    expect(parsed.detectedCashWithdrawn).toBe(8500);
    expect(parsed.totalCredits).toBe(65000);
    expect(parsed.digitalDebits).toBe(18000 + 2850 + 740 + 1450 + 480 + 1999);
    expect(parsed.dateRange).toEqual({ from: "2026-12-01", to: "2026-12-15" });

    const zomato = parsed.lines.find((l) => l.description.includes("ZOMATO"));
    expect(zomato?.bucket).toBe("lifestyle");
    expect(zomato?.category).toBe("dining");
    expect(zomato?.includeByDefault).toBe(true);

    const atm = parsed.atmWithdrawals[0];
    expect(atm.kind).toBe("atm_cash");
    expect(atm.includeByDefault).toBe(false);
  });

  it("supports single Amount + Dr/Cr column CSVs and freeform pasted rows", () => {
    const singleAmtCsv = [
      "Txn Date,Particulars,Amount,Dr/Cr",
      "14-12-2026,ATM CASH WDL CHENNAI,2500.00,DR",
      "15-12-2026,UPI/SWIGGY ORDER,420.50,DR",
      "16-12-2026,INTEREST CREDIT,180.00,CR",
    ].join("\n");
    const csvRes = parseBankStatement(singleAmtCsv, "2026-12-18");
    expect(csvRes.detectedCashWithdrawn).toBe(2500);
    expect(csvRes.digitalDebits).toBe(421);
    expect(csvRes.totalCredits).toBe(180);

    const textRows = [
      "10/12/2026 NFS CASH WDL ATM 3000.00 DR",
      "11/12/2026 UPI BLINKIT GROCERIES 640.00 DR",
    ].join("\n");
    const textRes = parseBankStatement(textRows, "2026-12-18");
    expect(textRes.format).toBe("text");
    expect(textRes.detectedCashWithdrawn).toBe(3000);
    expect(textRes.digitalDebits).toBe(640);
  });

  it("normalizes Indian date formats cleanly", () => {
    expect(normalizeStatementDate("05/12/2026")).toBe("2026-12-05");
    expect(normalizeStatementDate("14-Dec-2026")).toBe("2026-12-14");
    expect(normalizeStatementDate("2026-12-18")).toBe("2026-12-18");
  });
});

describe("cash expenditure estimator", () => {
  it("computes all four cash-spending estimation options accurately", () => {
    const all = calculateCashEstimate({
      method: "all_withdrawn",
      detectedCashWithdrawn: 8500,
      digitalDebits: 25519,
    });
    expect(all.estimatedCashSpent).toBe(8500);
    expect(all.cashRemainingAssumed).toBe(0);

    const wallet = calculateCashEstimate({
      method: "wallet_remainder",
      detectedCashWithdrawn: 8500,
      digitalDebits: 25519,
      cashRemainingInWallet: 1500,
    });
    expect(wallet.estimatedCashSpent).toBe(7000);
    expect(wallet.cashRemainingAssumed).toBe(1500);

    const share = calculateCashEstimate({
      method: "share_percent",
      detectedCashWithdrawn: 8000,
      digitalDebits: 12000,
      sharePercent: 75,
    });
    expect(share.estimatedCashSpent).toBe(6000);
    expect(share.totalImpliedOutflow).toBe(18000);
    expect(share.cashSharePct).toBe(33.3);

    const manual = calculateCashEstimate({
      method: "manual_total",
      detectedCashWithdrawn: 0,
      digitalDebits: 10000,
      manualCashAmount: 2500,
    });
    expect(manual.estimatedCashSpent).toBe(2500);
    expect(manual.cashSharePct).toBe(20);
  });

  it("allocates cash across categories without rounding drift", () => {
    const splits = DEFAULT_CASH_SPLIT_PRESETS[0].splits;
    const allocated = allocateCashAcrossCategories(7003, splits);
    const sum = allocated.reduce((acc, item) => acc + item.amount, 0);
    expect(sum).toBe(7003);
    expect(allocated.map((a) => a.category)).toEqual(["groceries", "commute", "dining", "misc"]);
  });
});
