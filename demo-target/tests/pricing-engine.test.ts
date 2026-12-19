import { describe, expect, it } from "vitest";
import {
  calculateOrderTotal,
  calculateTierDiscount,
  computeTaxCents,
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
    expect(calculateTierDiscount(-100, "gold", 12)).toBe(0);
    expect(calculateTierDiscount(10000, "gold", 0)).toBe(0);
    expect(calculateTierDiscount(10000, "gold", -5)).toBe(0);
    expect(calculateTierDiscount(0, "gold", 5)).toBe(0);
    expect(calculateTierDiscount(10000, "gold", 0)).toBe(0);
    expect(calculateTierDiscount(10000, "gold", -1)).toBe(0);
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

  it("returns 0 for zero or negative eligibleSubtotalCents or coupon value", () => {
    const coupon = { code: "TEST", kind: "percent" as const, value: 10 };
    expect(evaluateCouponDiscount(coupon, 0)).toBe(0);
    expect(evaluateCouponDiscount(coupon, -100)).toBe(0);
    expect(evaluateCouponDiscount({ code: "TEST", kind: "fixed" as const, value: 0 }, 5000)).toBe(0);
    expect(evaluateCouponDiscount({ code: "TEST", kind: "fixed" as const, value: -50 }, 5000)).toBe(0);
  });

  it("returns 0 when coupon value is exactly 0 for percent coupons too", () => {
    const zeroPercentCoupon = { code: "ZERO", kind: "percent" as const, value: 0 };
    expect(evaluateCouponDiscount(zeroPercentCoupon, 5000)).toBe(0);
  });

  it("caps the discount at maxDiscountCents for percent coupons", () => {
    const coupon = {
      code: "CAP10",
      kind: "percent" as const,
      value: 10,
      maxDiscountCents: 500,
    };
    // 10% of 10000 is 1000, which is > 500. Should be capped at 500.
    expect(evaluateCouponDiscount(coupon, 10000)).toBe(500);
  });

  it("caps the discount at maxDiscountCents for fixed coupons", () => {
    const coupon = {
      code: "CAPFIXED",
      kind: "fixed" as const,
      value: 1000,
      maxDiscountCents: 500,
    };
    // Fixed value 1000, which is > 500. Should be capped at 500.
    expect(evaluateCouponDiscount(coupon, 10000)).toBe(500);
  });

  it("handles edge cases and NaN values gracefully in computeTaxCents", () => {
    expect(() =>
      computeTaxCents(
        [{ sku: "ITEM-1", category: "physical", unitPriceCents: NaN, quantity: 0 }],
        NaN,
        0,
        NaN,
      ),
    ).not.toThrow();
  });

  it("throws RangeError for Infinity and NaN in roundHalfUp", () => {
    expect(() => roundHalfUp(Infinity)).toThrow(RangeError);
    expect(() => roundHalfUp(-Infinity)).toThrow(RangeError);
    expect(() => roundHalfUp(NaN)).toThrow(RangeError);
  });

  it("does not add bulk bonus when tier is standard even with totalUnits >= 10", () => {
    // TIER_DISCOUNT_BPS["standard"] is 0 (or standard tier base bps)
    // If tier is standard and totalUnits >= 10, bulkBonusBps should be 0.
    // Standard discount for 10000 cents with tier "standard" and totalUnits 10.
    // Base bps for standard is 0, so effectiveBps should be 0.
    // If mutant `tier !== "standard"` becomes `true`, bulkBonusBps would be 250, resulting in 250 bps discount (250 cents).
    expect(calculateTierDiscount(10000, "standard", 10)).toBe(0);
  });
});
