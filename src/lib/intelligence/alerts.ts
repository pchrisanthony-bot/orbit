export type AlertEvaluation = {
  shouldTrigger: boolean;
  reason: "inactive" | "out_of_stock" | "above_target" | "already_notified" | "target_reached";
  explanation: string;
};

/**
 * Pure alert trigger rule. An alert fires when it is active, the listing is in
 * stock, the current price is at or below the target, and we have not already
 * notified the user at the same or a lower price.
 */
export function evaluateAlert(params: {
  targetPrice: number;
  currentPrice: number;
  availability: string;
  isActive: boolean;
  lastNotifiedAt: string | null;
  lastTriggeredPrice: number | null;
}): AlertEvaluation {
  if (!params.isActive) {
    return { shouldTrigger: false, reason: "inactive", explanation: "This alert is paused." };
  }
  if (params.availability !== "in_stock") {
    return {
      shouldTrigger: false,
      reason: "out_of_stock",
      explanation: "The listing is currently out of stock, so no price alert was sent.",
    };
  }
  if (params.currentPrice > params.targetPrice) {
    return {
      shouldTrigger: false,
      reason: "above_target",
      explanation: `Current price is above the target by ₹${Math.round(params.currentPrice - params.targetPrice).toLocaleString("en-IN")}.`,
    };
  }
  if (
    params.lastNotifiedAt !== null &&
    params.lastTriggeredPrice !== null &&
    params.currentPrice >= params.lastTriggeredPrice
  ) {
    return {
      shouldTrigger: false,
      reason: "already_notified",
      explanation: "You were already notified at this price or lower. We only re-alert on a new lower price.",
    };
  }
  return {
    shouldTrigger: true,
    reason: "target_reached",
    explanation: `Current price ₹${Math.round(params.currentPrice).toLocaleString("en-IN")} is at or below the target of ₹${Math.round(params.targetPrice).toLocaleString("en-IN")}.`,
  };
}
