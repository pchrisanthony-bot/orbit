import { describe, expect, it } from "vitest";
import { parseQuickCommerceOcrText } from "@/lib/quick-commerce/ocr";

describe("parseQuickCommerceOcrText", () => {
  it("extracts product, retailer, selling price, MRP, quantity, discount and pincode from a Blinkit-style screenshot", () => {
    const raw = `
      Blinkit
      Delivering in 10 mins to 560001
      Amul Taaza Toned Milk
      1 L
      ₹54
      MRP ₹56
      4% OFF
      ADD
    `;
    const result = parseQuickCommerceOcrText(raw);
    expect(result.retailer).toBe("Blinkit");
    expect(result.pincode).toBe("560001");
    expect(result.productName).toBe("Amul Taaza Toned Milk");
    expect(result.quantity).toBe("1 L");
    expect(result.listedPrice).toBe(54);
    expect(result.mrp).toBe(56);
    expect(result.discountText).toBe("4% OFF");
    expect(result.warnings).toEqual([]);
  });

  it("extracts Zepto screenshot text with Rs. notation and Save discount", () => {
    const raw = `
      Zepto · 400001
      Pintola All Natural Peanut Butter
      500 g
      Rs. 199
      M.R.P. Rs. 249
      Save ₹50
    `;
    const result = parseQuickCommerceOcrText(raw);
    expect(result.retailer).toBe("Zepto");
    expect(result.pincode).toBe("400001");
    expect(result.productName).toBe("Pintola All Natural Peanut Butter");
    expect(result.quantity).toBe("500 g");
    expect(result.listedPrice).toBe(199);
    expect(result.mrp).toBe(249);
    expect(result.discountText).toContain("Save");
  });

  it("detects Swiggy Instamart and BigBasket variants cleanly", () => {
    const instamart = parseQuickCommerceOcrText("Swiggy Instamart\nTata Sampann Toor Dal\n1 kg\n₹175\nMRP ₹210");
    expect(instamart.retailer).toBe("Swiggy Instamart");
    expect(instamart.listedPrice).toBe(175);
    expect(instamart.mrp).toBe(210);
    expect(instamart.quantity).toBe("1 kg");

    const bigbasket = parseQuickCommerceOcrText("bbnow by BigBasket\nAashirvaad Select Atta\n5 kg\n₹315");
    expect(bigbasket.retailer).toBe("BigBasket");
    expect(bigbasket.listedPrice).toBe(315);
    expect(bigbasket.quantity).toBe("5 kg");
  });

  it("returns clear warnings on empty or partial OCR text without fabricating fields", () => {
    const empty = parseQuickCommerceOcrText("   ");
    expect(empty.listedPrice).toBeNull();
    expect(empty.productName).toBe("");
    expect(empty.warnings.length).toBe(1);

    const partial = parseQuickCommerceOcrText("Organic Rolled Oats 500 g");
    expect(partial.productName).toBe("Organic Rolled Oats 500 g");
    expect(partial.listedPrice).toBeNull();
    expect(partial.retailer).toBe("");
    expect(partial.warnings.length).toBe(2);
  });
});
