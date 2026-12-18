import type { OcrExtractedFields } from "./types";

const RETAILER_PATTERNS: { retailer: string; pattern: RegExp }[] = [
  { retailer: "Blinkit", pattern: /\b(blinkit|grofers)\b/i },
  { retailer: "Zepto", pattern: /\bzepto\b/i },
  { retailer: "Swiggy Instamart", pattern: /\b(instamart|swiggy\s*instamart)\b/i },
  { retailer: "BigBasket", pattern: /\b(bigbasket|bbnow|bb\s*now)\b/i },
  { retailer: "Amazon Fresh", pattern: /\b(amazon\s*fresh|fresh\s*by\s*amazon)\b/i },
  { retailer: "Flipkart Minutes", pattern: /\b(flipkart\s*minutes|flipkart\s*grocery)\b/i },
  { retailer: "JioMart", pattern: /\b(jiomart|jio\s*mart)\b/i },
  { retailer: "DMart Ready", pattern: /\b(dmart\s*ready|d-?mart)\b/i },
];

const QUANTITY_RE =
  /\b(\d+(?:\.\d+)?\s*(?:x\s*\d+(?:\.\d+)?\s*)?(?:kg|g|gm|gms|grams|l|ltr|litre|litres|ml|pcs|pc|pieces|pack|units|tabs|capsules))\b/i;

const DISCOUNT_RE = /\b(\d{1,2}\s*%\s*off|save\s*(?:₹|rs\.?|inr)?\s*\d+(?:\.\d+)?|(?:₹|rs\.?|inr)\s*\d+\s*off)\b/i;

const MRP_RE = /(?:m\.?r\.?p\.?|mrp)[^0-9]{0,10}(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;
const CURRENCY_PRICE_RE = /(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;

const NOISE_LINE_RE =
  /^(?:add|add to cart|buy now|deliver(?:y|ing)?\s+in|mins?|minutes?|off|save|mrp|m\.r\.p|free\s+delivery|view\s+cart|checkout|search|home|categories|offers|similar\s+products|product\s+details|\d{1,2}:\d{2}(?:\s*[ap]m)?|\d+\s*%)$/i;

function parseNumber(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value > 500_000) return null;
  return Math.round(value * 100) / 100;
}

function detectRetailer(text: string): string {
  for (const entry of RETAILER_PATTERNS) {
    if (entry.pattern.test(text)) return entry.retailer;
  }
  return "";
}

function detectPincode(text: string): string {
  const pinContext = text.match(/(?:pin(?:code)?|deliver(?:y|ing)?\s*(?:to|at)?|area)[^0-9]{0,16}\b([1-9]\d{5})\b/i);
  if (pinContext?.[1]) return pinContext[1];
  const standalone = text.match(/(?:^|\s)([1-9]\d{5})(?:\s|$)/m);
  return standalone?.[1] ?? "";
}

function extractPrices(text: string): { listedPrice: number | null; mrp: number | null } {
  const mrpCandidates: number[] = [];
  for (const match of text.matchAll(MRP_RE)) {
    const val = parseNumber(match[1]);
    if (val !== null) mrpCandidates.push(val);
  }

  const allCurrencyPrices: number[] = [];
  for (const match of text.matchAll(CURRENCY_PRICE_RE)) {
    const val = parseNumber(match[1]);
    if (val !== null) allCurrencyPrices.push(val);
  }

  // Filter out values already clearly tagged as savings like "Save ₹30"
  const savingsMatches = new Set<number>();
  for (const match of text.matchAll(/save\s*(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi)) {
    const val = parseNumber(match[1]);
    if (val !== null) savingsMatches.add(val);
  }
  for (const match of text.matchAll(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*off\b/gi)) {
    const val = parseNumber(match[1]);
    if (val !== null) savingsMatches.add(val);
  }

  const mrp = mrpCandidates.length > 0 ? Math.max(...mrpCandidates) : null;

  const sellingCandidates = allCurrencyPrices.filter((price) => {
    if (savingsMatches.has(price) && allCurrencyPrices.length > 1) return false;
    if (mrp !== null && price === mrp && allCurrencyPrices.some((other) => other < mrp && !savingsMatches.has(other))) {
      return false;
    }
    return true;
  });

  let listedPrice: number | null = null;
  if (sellingCandidates.length > 0) {
    listedPrice = Math.min(...sellingCandidates);
  } else if (allCurrencyPrices.length > 0) {
    listedPrice = Math.min(...allCurrencyPrices);
  }

  // If no explicit MRP label was found, infer MRP only if two distinct currency numbers exist and larger <= 4x smaller
  let resolvedMrp = mrp;
  if (resolvedMrp === null && sellingCandidates.length >= 2) {
    const min = Math.min(...sellingCandidates);
    const max = Math.max(...sellingCandidates);
    if (max > min && max <= min * 4) {
      resolvedMrp = max;
      listedPrice = min;
    }
  }

  if (resolvedMrp !== null && listedPrice !== null && listedPrice > resolvedMrp) {
    return { listedPrice: resolvedMrp, mrp: listedPrice };
  }

  return { listedPrice, mrp: resolvedMrp };
}

function detectProductName(rawText: string, retailer: string): string {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 3);

  for (const line of lines) {
    if (NOISE_LINE_RE.test(line)) continue;
    if (/\bdeliver(?:y|ing)\b/i.test(line) || /\b\d+\s*mins?\b/i.test(line)) continue;
    if (retailer) {
      let withoutHeader = line;
      for (const entry of RETAILER_PATTERNS) {
        withoutHeader = withoutHeader.replace(new RegExp(entry.pattern.source, "ig"), "");
      }
      withoutHeader = withoutHeader
        .replace(/\b(?:by|from|on)\b/gi, "")
        .replace(/\b[1-9]\d{5}\b/g, "")
        .replace(/[·|•—–\-:,\s]/g, "");
      if (withoutHeader.length === 0) continue;
    }
    if (/^(?:₹|rs\.?|inr)\s*\d+/i.test(line)) continue;
    if (/^m\.?r\.?p\.?/i.test(line)) continue;
    if (/^\d+\s*%\s*off$/i.test(line)) continue;
    if (/^[1-9]\d{5}$/.test(line)) continue;
    // Strip trailing price tokens if OCR glued price onto the title line
    const cleaned = line
      .replace(/(?:₹|rs\.?|inr)\s*[0-9][0-9,]*(?:\.[0-9]{1,2})?/gi, "")
      .replace(/\b(?:add|mrp)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned.length >= 3 && /[a-zA-Z]{2,}/.test(cleaned)) {
      return cleaned.slice(0, 120);
    }
  }
  return "";
}

/**
 * Extracts candidate product & price fields from client-side OCR text of a
 * quick-commerce screenshot. All extracted values are treated as suggestions
 * that the user must review and can correct before saving.
 */
export function parseQuickCommerceOcrText(rawText: string): OcrExtractedFields {
  const normalized = rawText.trim();
  const retailer = detectRetailer(normalized);
  const { listedPrice, mrp } = extractPrices(normalized);
  const quantityMatch = normalized.match(QUANTITY_RE);
  const quantity = quantityMatch ? quantityMatch[1].replace(/\s+/g, " ").trim() : "";
  const discountMatch = normalized.match(DISCOUNT_RE);
  const discountText = discountMatch ? discountMatch[1].replace(/\s+/g, " ").trim() : "";
  const pincode = detectPincode(normalized);
  const productName = detectProductName(normalized, retailer);

  const detectedFields: string[] = [];
  if (productName) detectedFields.push("Product name");
  if (retailer) detectedFields.push("Retailer");
  if (listedPrice !== null) detectedFields.push("Listed price");
  if (mrp !== null) detectedFields.push("MRP");
  if (quantity) detectedFields.push("Quantity");
  if (discountText) detectedFields.push("Discount");
  if (pincode) detectedFields.push("Pincode");

  const warnings: string[] = [];
  if (!normalized) {
    warnings.push("No text was recognized in this image. Try a sharper screenshot or enter the fields manually.");
  } else {
    if (listedPrice === null) {
      warnings.push("Could not confidently detect the selling price. Please enter the listed price before saving.");
    }
    if (!productName) {
      warnings.push("Could not detect a clear product title. Please review and type the product name.");
    }
    if (!retailer) {
      warnings.push("Platform name was not visible in the screenshot text. Select the retailer manually.");
    }
  }

  return {
    productName,
    retailer,
    listedPrice,
    mrp,
    quantity,
    discountText,
    pincode,
    detectedFields,
    warnings,
    rawText: normalized,
  };
}
