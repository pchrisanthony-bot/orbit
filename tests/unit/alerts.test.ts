import { describe, expect, it } from "vitest";
import { evaluateAlert } from "@/lib/intelligence/alerts";

describe("evaluateAlert", () => {
  const base = {
    targetPrice: 1_250,
    currentPrice: 1_200,
    availability: "in_stock",
    isActive: true,
    lastNotifiedAt: null as string | null,
    lastTriggeredPrice: null as number | null,
  };

  it("fires when an active in-stock listing is at or below the target", () => {
    const result = evaluateAlert(base);
    expect(result.shouldTrigger).toBe(true);
    expect(result.reason).toBe("target_reached");
    expect(result.explanation).toContain("1,200");
    expect(result.explanation).toContain("1,250");
  });

  it("fires when the price exactly equals the target", () => {
    const result = evaluateAlert({ ...base, currentPrice: 1_250 });
    expect(result.shouldTrigger).toBe(true);
    expect(result.reason).toBe("target_reached");
  });

  it("does not fire while the price is above target", () => {
    // Power bank at ₹1,349 against a ₹1,260 target: ₹89 above.
    const result = evaluateAlert({ ...base, currentPrice: 1_349, targetPrice: 1_260 });
    expect(result.shouldTrigger).toBe(false);
    expect(result.reason).toBe("above_target");
    expect(result.explanation).toContain("₹89");
  });

  it("does not fire when paused", () => {
    const result = evaluateAlert({ ...base, isActive: false, currentPrice: 1_000 });
    expect(result.shouldTrigger).toBe(false);
    expect(result.reason).toBe("inactive");
  });

  it("does not fire for out-of-stock listings even below target", () => {
    const result = evaluateAlert({ ...base, availability: "out_of_stock", currentPrice: 500 });
    expect(result.shouldTrigger).toBe(false);
    expect(result.reason).toBe("out_of_stock");
  });

  it("does not repeat a notification at the same or a higher price", () => {
    const same = evaluateAlert({
      ...base,
      lastNotifiedAt: "2026-05-01T10:00:00.000Z",
      lastTriggeredPrice: 1_200,
    });
    expect(same.shouldTrigger).toBe(false);
    expect(same.reason).toBe("already_notified");

    const higher = evaluateAlert({
      ...base,
      currentPrice: 1_240,
      lastNotifiedAt: "2026-05-01T10:00:00.000Z",
      lastTriggeredPrice: 1_200,
    });
    expect(higher.shouldTrigger).toBe(false);
    expect(higher.reason).toBe("already_notified");
  });

  it("re-alerts only on a new lower price", () => {
    const result = evaluateAlert({
      ...base,
      currentPrice: 1_150,
      lastNotifiedAt: "2026-05-01T10:00:00.000Z",
      lastTriggeredPrice: 1_200,
    });
    expect(result.shouldTrigger).toBe(true);
    expect(result.reason).toBe("target_reached");
  });

  it("treats missing notification history as never notified", () => {
    const noPrice = evaluateAlert({ ...base, lastNotifiedAt: "2026-05-01T10:00:00.000Z", lastTriggeredPrice: null });
    expect(noPrice.shouldTrigger).toBe(true);

    const noTimestamp = evaluateAlert({ ...base, lastNotifiedAt: null, lastTriggeredPrice: 1_100 });
    expect(noTimestamp.shouldTrigger).toBe(true);
  });
});
