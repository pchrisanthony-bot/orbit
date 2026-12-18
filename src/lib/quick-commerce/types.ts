export const QC_RETAILERS = [
  "Blinkit",
  "Zepto",
  "Swiggy Instamart",
  "BigBasket",
  "Amazon Fresh",
  "Flipkart Minutes",
  "JioMart",
  "DMart Ready",
  "Local / Other",
] as const;

export type QcRetailerName = (typeof QC_RETAILERS)[number];

export type QcItemSourceType = "manual" | "screenshot_ocr" | "open_food_facts";
export type QcCaptureMethod = "screenshot_ocr" | "manual" | "open_prices_historical";
export type QcDataFreshness = "live" | "user_reported" | "historical";
export type QcVerificationStatus =
  | "user_verified_screenshot"
  | "ocr_unverified"
  | "user_reported"
  | "community_open_data";
export type QcConfidence = "high" | "medium" | "low";

export const QC_FRESHNESS_LABELS: Record<QcDataFreshness, string> = {
  live: "Live",
  user_reported: "User-reported",
  historical: "Historical",
};

export const QC_VERIFICATION_LABELS: Record<QcVerificationStatus, string> = {
  user_verified_screenshot: "User-verified screenshot",
  ocr_unverified: "OCR unverified",
  user_reported: "Manual user report",
  community_open_data: "Community open data",
};

export interface QcItem {
  id: string;
  userId: string;
  name: string;
  brand: string;
  barcode: string | null;
  netQuantity: string;
  category: string;
  imageUrl: string | null;
  sourceType: QcItemSourceType;
  sourceAttribution: string;
  createdAt: string;
  updatedAt: string;
}

export interface QcObservation {
  id: string;
  userId: string;
  itemId: string;
  retailer: string;
  variant: string;
  pincode: string | null;
  listedPrice: number;
  mrp: number | null;
  discountText: string | null;
  observedAt: string;
  captureMethod: QcCaptureMethod;
  dataFreshness: QcDataFreshness;
  verificationStatus: QcVerificationStatus;
  confidence: QcConfidence;
  sourceLabel: string;
  sourceUrl: string | null;
  isPrivate: boolean;
  hasScreenshot: boolean;
  ocrRawText: string | null;
  createdAt: string;
}

export interface QcAlert {
  id: string;
  userId: string;
  itemId: string;
  targetPrice: number;
  pincode: string | null;
  preferredRetailer: string | null;
  recheckIntervalHours: number;
  nextRecheckAt: string;
  isActive: boolean;
  lastNotifiedAt: string | null;
  lastTriggeredPrice: number | null;
  lastTriggerReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OcrExtractedFields {
  productName: string;
  retailer: string;
  listedPrice: number | null;
  mrp: number | null;
  quantity: string;
  discountText: string;
  pincode: string;
  detectedFields: string[];
  warnings: string[];
  rawText: string;
}

export interface QcHistoryPoint {
  id: string;
  observedAt: string;
  dateLabel: string;
  price: number;
  mrp: number | null;
  retailer: string;
  variant: string;
  pincode: string | null;
  sourceLabel: string;
  dataFreshness: QcDataFreshness;
  verificationStatus: QcVerificationStatus;
}

export interface QcHistorySummary {
  variantFilter: string | null;
  availableVariants: string[];
  observationCount: number;
  hasEnoughHistory: boolean;
  minimumRequired: number;
  firstObservedAt: string | null;
  lastObservedAt: string | null;
  latestPrice: number | null;
  lowestPrice: number | null;
  highestPrice: number | null;
  averagePrice: number | null;
  medianPrice: number | null;
  points: QcHistoryPoint[];
}

export interface QcComparisonRow {
  key: string;
  retailer: string;
  variant: string;
  pincode: string | null;
  listedPrice: number;
  mrp: number | null;
  discountText: string | null;
  observedAt: string;
  sourceLabel: string;
  captureMethod: QcCaptureMethod;
  dataFreshness: QcDataFreshness;
  verificationStatus: QcVerificationStatus;
  confidence: QcConfidence;
  observationCountInSlot: number;
  isLowestCurrent: boolean;
}

export interface OpenFoodFactsProduct {
  code: string;
  name: string;
  brand: string;
  netQuantity: string;
  category: string;
  imageUrl: string | null;
  productUrl: string;
  attribution: string;
}

export interface OpenPricesObservation {
  id: string;
  productCode: string | null;
  productName: string | null;
  price: number;
  currency: string;
  date: string;
  locationName: string | null;
  country: string | null;
  sourceLabel: string;
  dataFreshness: "historical";
  verificationStatus: "community_open_data";
  proofUrl: string | null;
}
