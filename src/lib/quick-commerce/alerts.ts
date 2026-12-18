import type { QcAlert, QcObservation } from "./types";

export interface QcAlertEvaluation {
  shouldTrigger: boolean;
  reason: "target_met" | "recheck_due" | "not_eligible" | "above_target" | "already_notified" | "not_due" | "paused";
  detail: string;
}

/**
 * Evaluates a target-price alert ONLY against a newly recorded observation.
 * ORBIT never pretends quick-commerce prices are continuously monitored.
 */
export function evaluateQcAlertForObservation(alert: QcAlert, observation: QcObservation): QcAlertEvaluation {
  if (!alert.isActive) {
    return { shouldTrigger: false, reason: "paused", detail: "Alert is paused." };
  }
  if (alert.itemId !== observation.itemId) {
    return { shouldTrigger: false, reason: "not_eligible", detail: "Observation is for a different product." };
  }
  if (alert.pincode && observation.pincode && alert.pincode.trim() !== observation.pincode.trim()) {
    return {
      shouldTrigger: false,
      reason: "not_eligible",
      detail: `Observation pincode (${observation.pincode}) does not match alert pincode (${alert.pincode}).`,
    };
  }
  if (alert.pincode && !observation.pincode) {
    return {
      shouldTrigger: false,
      reason: "not_eligible",
      detail: `Alert requires pincode ${alert.pincode}, but this observation has no pincode.`,
    };
  }
  if (
    alert.preferredRetailer &&
    alert.preferredRetailer.trim().toLowerCase() !== observation.retailer.trim().toLowerCase()
  ) {
    return {
      shouldTrigger: false,
      reason: "not_eligible",
      detail: `Observation retailer (${observation.retailer}) does not match preferred retailer (${alert.preferredRetailer}).`,
    };
  }
  if (observation.listedPrice > alert.targetPrice) {
    return {
      shouldTrigger: false,
      reason: "above_target",
      detail: `Recorded ₹${observation.listedPrice} is above target ₹${alert.targetPrice}.`,
    };
  }
  if (
    alert.lastTriggeredPrice !== null &&
    alert.lastTriggerReason === "target_met" &&
    observation.listedPrice >= alert.lastTriggeredPrice
  ) {
    return {
      shouldTrigger: false,
      reason: "already_notified",
      detail: `Already notified at ₹${alert.lastTriggeredPrice}.`,
    };
  }

  return {
    shouldTrigger: true,
    reason: "target_met",
    detail: `New ${observation.sourceLabel} observation on ${observation.retailer} is ₹${observation.listedPrice} (at or below ₹${alert.targetPrice} target).`,
  };
}

/**
 * Checks whether a scheduled manual-recheck reminder is due.
 */
export function evaluateQcRecheckReminder(alert: QcAlert, now: Date = new Date()): QcAlertEvaluation {
  if (!alert.isActive) {
    return { shouldTrigger: false, reason: "paused", detail: "Alert is paused." };
  }
  const dueAt = new Date(alert.nextRecheckAt).getTime();
  if (Number.isNaN(dueAt) || dueAt > now.getTime()) {
    return { shouldTrigger: false, reason: "not_due", detail: "Recheck reminder is not due yet." };
  }
  return {
    shouldTrigger: true,
    reason: "recheck_due",
    detail: `Scheduled ${alert.recheckIntervalHours}h recheck reminder is due.`,
  };
}

export function computeNextRecheckIso(intervalHours: number, from: Date = new Date()): string {
  const safeHours = Math.max(1, Math.min(720, Math.round(intervalHours)));
  return new Date(from.getTime() + safeHours * 3_600_000).toISOString();
}
