import { describe, expect, it } from "vitest";
import {
  calculateOrderTotal,
  calculateTierDiscount,
  evaluateCouponDiscount,
  roundHalfUp,
} from "../src/pricing-engine.js";

describe("pricing-engine", () => {
  it("rounds positive values half up", () => {
    expect(roundHalfUp(10.5)).toBe(11);
    expect(roundHalfUp(10.4)).toBe(10);
  });

  it("applies tier and bulk discounts", () => {
    expect(calculateTierDiscount(10000, "silver", 5)).toBe(500);
    expect(calculateTierDiscount(10000, "gold", 12)).toBe(1250);
    expect(calculateTierDiscount(0, "gold", 12)).toBe(0);
  });

  it("calculates full order with coupon, shipping, and tax", () => {
    const result = calculateOrderTotal(
      [
        { sku: "BOOK-1", category: "physical", unitPriceCents: 2500, quantity: 2 },
        { sku: "EBOOK-2", category: "digital", unitPriceCents: 1000, quantity: 1, taxable: false },
      ],
      {
        tier: "gold",
        taxRateBps: 800,
        shippingCents: 700,
        freeShippingThresholdCents: 8000,
        coupons: [
          { code: "SAVE10", kind: "percent", value: 10, maxDiscountCents: 1000 },
          { code: "STACK5", kind: "fixed", value: 200, stackable: true },
        ],
      },
    );

    expect(result.rawSubtotalCents).toBe(6000);
    expect(result.tierDiscountCents).toBe(600);
    expect(result.appliedCoupons).toEqual(["SAVE10"]);
    expect(result.shippingCents).toBe(700);
    expect(result.totalCents).toBeGreaterThan(5000);
  });

  it("handles stackable coupons and free shipping", () => {
    const result = calculateOrderTotal(
      [{ sku: "BOX-1", category: "physical", unitPriceCents: 10000, quantity: 1 }],
      {
        tier: "standard",
        taxRateBps: 0,
        shippingCents: 500,
        freeShippingThresholdCents: 5000,
        coupons: [
          { code: "S1", kind: "fixed", value: 300, stackable: true },
          { code: "S2", kind: "fixed", value: 400, stackable: true },
        ],
      },
    );

    expect(result.couponDiscountCents).toBe(700);
    expect(result.shippingCents).toBe(0);
  });

  it("ignores coupons below minimum subtotal", () => {
    expect(
      evaluateCouponDiscount(
        { code: "MIN50", kind: "fixed", value: 500, minSubtotalCents: 5000 },
        3000,
      ),
    ).toBe(0);
  });

  it("handles extreme floating point subtotal values", () => {
    // Regression test for property fuzz crash (fuzz-8)
    const result = evaluateCouponDiscount(
      { code: "TEST", kind: "percent", value: 10 },
      Number.MIN_VALUE,
    );
    expect(result).toBe(0);
  });

  it("throws RangeError for non-finite values in calculateTierDiscount", () => {
    expect(() => calculateTierDiscount(NaN, "gold", 10)).toThrow(RangeError);
    expect(() => calculateTierDiscount(Infinity, "gold", 10)).toThrow(RangeError);
  });

  it("returns 0 for non-positive totalUnits even with positive subtotalCents (mutation target)", () => {
    expect(calculateTierDiscount(1000, "gold", 0)).toBe(0);
    expect(calculateTierDiscount(1000, "gold", -1)).toBe(0);
    expect(calculateTierDiscount(1000, "gold", -5)).toBe(0);
  });

  it("does not apply bulk bonus for standard tier", () => {
    // Current tier discount bps for standard is 0.
    // So 10000 * 0 / 10000 = 0.
    // With mutation: 10000 * (0 + 250) / 10000 = 250.
    // If standard tier with >= 10 units still results in 0, the mutation is detected.
    expect(calculateTierDiscount(10000, "standard", 12)).toBe(0);
  });

  it("applies bulk bonus for non-standard tier", () => {
    // Silver: 500 bps base + 250 bps bonus = 750 bps.
    // 10000 * 750 / 10000 = 750.
    expect(calculateTierDiscount(10000, "silver", 12)).toBe(750);
  });

  it("returns 0 when eligibleSubtotalCents is 0 or negative", () => {
    // This targets the mutation: eligibleSubtotalCents <= 0 -> false
    expect(evaluateCouponDiscount({ code: "C", kind: "percent", value: 10 }, 0)).toBe(0);
    expect(evaluateCouponDiscount({ code: "C", kind: "percent", value: 10 }, -1)).toBe(0);
  });

  it("returns 0 for non-positive coupon values", () => {
    expect(evaluateCouponDiscount({ code: "C", kind: "percent", value: 0 }, 1000)).toBe(0);
    expect(evaluateCouponDiscount({ code: "C", kind: "percent", value: -10 }, 1000)).toBe(0);
  });

  it("caps discount at maxDiscountCents", () => {
    // rawDiscount for 1000 * 20% = 200. maxDiscountCents = 150.
    expect(
      evaluateCouponDiscount(
        { code: "CAP150", kind: "percent", value: 20, maxDiscountCents: 150 },
        1000,
      ),
    ).toBe(150);

    // rawDiscount for 1000 * 20% = 200. maxDiscountCents = 300.
    // Original behavior: 200 > 300 is false, returns 200.
    // Mutant: true, returns 300.
    expect(
      evaluateCouponDiscount(
        { code: "CAP300", kind: "percent", value: 20, maxDiscountCents: 300 },
        1000,
      ),
    ).toBe(200);

    // Specifically test the boundary where rawDiscount (e.g. 50) exceeds maxDiscountCents (e.g. 20)
    expect(
      evaluateCouponDiscount(
        { code: "CAP20", kind: "percent", value: 50, maxDiscountCents: 20 },
        100,
      ),
    ).toBe(20);
  });
});
