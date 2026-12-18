import { describe, expect, it } from "vitest";
import { assessPurchase, reallocationImpact } from "@/lib/engine/affordability";

describe("assessPurchase", () => {
  it("accepts a purchase that fits the remaining category budget", () => {
    // Clothing: ₹1,865 allocated, ₹500 already spent → ₹1,365 remaining; ₹899 tee fits.
    const result = assessPurchase({
      totalCost: 899,
      categoryAllocated: 1_865,
      categorySpent: 500,
      categoryLabel: "Clothing",
    });
    expect(result.affordable).toBe(true);
    expect(result.categoryRemainingBefore).toBe(1_365);
    expect(result.categoryRemainingAfter).toBe(466);
    expect(result.categorySpentAfter).toBe(1_399);
    expect(result.shortfall).toBe(0);
    expect(result.verdict).toContain("Fits your remaining clothing budget");
    expect(result.verdict).toContain("₹466");
    expect(result.impactLines[0]).toContain("₹1,365");
    expect(result.impactLines[0]).toContain("₹466");
    expect(result.impactLines.join(" ")).toMatch(/emergency fund and other savings goals are not used/i);
  });

  it("allows a purchase that exactly uses the remaining budget", () => {
    const result = assessPurchase({
      totalCost: 1_365,
      categoryAllocated: 1_865,
      categorySpent: 500,
      categoryLabel: "Clothing",
    });
    expect(result.affordable).toBe(true);
    expect(result.categoryRemainingAfter).toBe(0);
    expect(result.shortfall).toBe(0);
  });

  it("rejects a purchase that exceeds the remaining budget and reports the shortfall", () => {
    // Power bank ₹1,349 (incl. delivery) vs ₹1,260 remaining electronics budget.
    const result = assessPurchase({
      totalCost: 1_349,
      categoryAllocated: 1_260,
      categorySpent: 0,
      categoryLabel: "Electronics",
    });
    expect(result.affordable).toBe(false);
    expect(result.shortfall).toBe(89);
    expect(result.categoryRemainingBefore).toBe(1_260);
    expect(result.categoryRemainingAfter).toBe(0);
    // The spend attempt is still tracked for transparency.
    expect(result.categorySpentAfter).toBe(1_349);
    expect(result.verdict).toContain("Not affordable");
    expect(result.verdict).toContain("electronics");
    expect(result.impactLines[0]).toContain("₹89");
    expect(result.impactLines[0]).toContain("₹1,260");
    expect(result.impactLines.join(" ")).toMatch(/emergency fund and other savings goals are not used/i);
  });

  it("treats a category with no allocation as unaffordable", () => {
    const result = assessPurchase({
      totalCost: 100,
      categoryAllocated: 0,
      categorySpent: 0,
      categoryLabel: "Travel",
    });
    expect(result.affordable).toBe(false);
    expect(result.shortfall).toBe(100);
    expect(result.categoryRemainingBefore).toBe(0);
    expect(result.impactLines[0]).toMatch(/no travel budget allocated/i);
  });

  it("treats an already overspent category as having zero remaining", () => {
    const result = assessPurchase({
      totalCost: 1,
      categoryAllocated: 1_000,
      categorySpent: 1_400,
      categoryLabel: "Dining",
    });
    expect(result.affordable).toBe(false);
    expect(result.categoryRemainingBefore).toBe(0);
    expect(result.shortfall).toBe(1);
  });

  it("sanitises negative and non-finite inputs", () => {
    const result = assessPurchase({
      totalCost: -500,
      categoryAllocated: 1_000,
      categorySpent: -200,
      categoryLabel: "Home",
    });
    expect(result.totalCost).toBe(0);
    expect(result.categorySpentBefore).toBe(0);
    expect(result.categoryRemainingBefore).toBe(1_000);
    expect(result.affordable).toBe(true);
    expect(result.verdict).toMatch(/No cost recorded/);
  });

  it("rounds fractional rupee inputs to whole rupees", () => {
    const result = assessPurchase({
      totalCost: 899.6,
      categoryAllocated: 1_865.4,
      categorySpent: 500.2,
      categoryLabel: "Clothing",
    });
    expect(result.totalCost).toBe(900);
    expect(result.categoryAllocated).toBe(1_865);
    expect(result.categorySpentBefore).toBe(500);
    expect(result.affordable).toBe(true);
    expect(result.categoryRemainingAfter).toBe(465);
  });
});

describe("reallocationImpact", () => {
  it("describes increases, decreases and unchanged allocations", () => {
    const up = reallocationImpact({ categoryLabel: "Clothing", currentAllocation: 1_865, newAllocation: 2_500, unallocated: 300 });
    expect(up).toContain("Clothing would increase by ₹635");
    expect(up).toContain("₹300");

    const down = reallocationImpact({ categoryLabel: "Dining", currentAllocation: 2_259, newAllocation: 2_000, unallocated: 0 });
    expect(down).toContain("Dining would decrease by ₹259");

    const same = reallocationImpact({ categoryLabel: "Travel", currentAllocation: 1_287, newAllocation: 1_287, unallocated: 0 });
    expect(same).toContain("Travel stays at ₹1,287");
  });
});
