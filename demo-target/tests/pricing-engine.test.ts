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

  it("handles tier discount with non-positive values", () => {
    // These tests confirm that calculateTierDiscount correctly handles non-positive inputs.
    // The original implementation returns 0 in these cases.
    expect(calculateTierDiscount(0, "silver", 5)).toBe(0);
    expect(calculateTierDiscount(100, "silver", 0)).toBe(0);
    expect(calculateTierDiscount(100, "silver", -5)).toBe(0);
    expect(calculateTierDiscount(-100, "silver", 5)).toBe(0);
    expect(calculateTierDiscount(-100, "silver", -5)).toBe(0);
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

  it("applies percent coupon when eligible subtotal meets the minimum", () => {
    // eligibleSubtotalCents (6000) >= minSubtotalCents (5000), so the discount applies.
    // percent discount = roundHalfUp((6000 * min(10, 100)) / 100) = roundHalfUp(600) = 600.
    expect(
      evaluateCouponDiscount(
        { code: "MIN10", kind: "percent", value: 10, minSubtotalCents: 5000 },
        6000,
      ),
    ).toBe(600);
  });

  it("throws error for non-finite values in roundHalfUp", () => {
    expect(() => roundHalfUp(NaN)).toThrow(RangeError);
    expect(() => roundHalfUp(Infinity)).toThrow(RangeError);
    expect(() => roundHalfUp(-Infinity)).toThrow(RangeError);
  });

  it("calculates tier discount for standard tier without bulk bonus", () => {
    // subtotal 10000, standard tier, 10 units.
    // standard tier has 0 bulk bonus, so discount is based on 0% (or whatever base is).
    // TIER_DISCOUNT_BPS["standard"] is 0.
    // So with subtotal 10000, discount should be 0.
    expect(calculateTierDiscount(10000, "standard", 10)).toBe(0);
  });

  it("calculates tier discount for silver tier with bulk bonus", () => {
    // subtotal 10000, silver tier, 10 units.
    // silver tier has 500 bps base (5%).
    // bulk bonus 250 bps because units >= 10 and not standard.
    // effectiveBps = 500 + 250 = 750.
    // discount = 10000 * 750 / 10000 = 750.
    expect(calculateTierDiscount(10000, "silver", 10)).toBe(750);
  });

  it("calculates tier discount for silver tier without bulk bonus", () => {
    // subtotal 10000, silver tier, 9 units.
    // silver tier has 500 bps base (5%).
    // No bulk bonus because units < 10.
    // effectiveBps = 500.
    // discount = 10000 * 500 / 10000 = 500.
    expect(calculateTierDiscount(10000, "silver", 9)).toBe(500);
  });

  it("fails to identify bug in standard tier bulk bonus", () => {
    // This test specifically targets the mutant where standard tier gets 250 bps bonus
    // when units >= 10.
    // If the mutant is active, tier !== "standard" becomes true,
    // so standard tier will get 250 bps bonus.
    // subtotal 10000, standard tier, 10 units.
    // Base bps = 0.
    // Mutant: bulkBonusBps = 250.
    // Total bps = 250.
    // Discount = 10000 * 250 / 10000 = 250.
    // Original: total bps = 0, discount = 0.
    expect(calculateTierDiscount(10000, "standard", 10)).toBe(0);
  });
});
