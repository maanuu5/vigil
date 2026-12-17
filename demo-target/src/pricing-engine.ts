export type CustomerTier = "standard" | "silver" | "gold" | "enterprise";

export interface CartItem {
  readonly sku: string;
  readonly category: "physical" | "digital" | "subscription";
  readonly unitPriceCents: number;
  readonly quantity: number;
  readonly taxable?: boolean;
}

export interface CouponCode {
  readonly code: string;
  readonly kind: "percent" | "fixed";
  readonly value: number;
  readonly minSubtotalCents?: number;
  readonly maxDiscountCents?: number;
  readonly stackable?: boolean;
}

export interface PricingContext {
  readonly tier: CustomerTier;
  readonly taxRateBps: number;
  readonly shippingCents: number;
  readonly freeShippingThresholdCents?: number;
  readonly coupons?: readonly CouponCode[];
}

export interface PricingBreakdown {
  readonly rawSubtotalCents: number;
  readonly tierDiscountCents: number;
  readonly couponDiscountCents: number;
  readonly discountedSubtotalCents: number;
  readonly shippingCents: number;
  readonly taxCents: number;
  readonly totalCents: number;
  readonly appliedCoupons: readonly string[];
}

const TIER_DISCOUNT_BPS: Record<CustomerTier, number> = {
  standard: 0,
  silver: 500,
  gold: 1000,
  enterprise: 1500,
};

export function roundHalfUp(value: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError("Expected finite number for rounding");
  }
  return Math.floor(value + 0.5);
}

export function calculateTierDiscount(
  subtotalCents: number,
  tier: CustomerTier,
  totalUnits: number,
): number {
  if (subtotalCents <= 0 || totalUnits <= 0) {
    return 0;
  }
  const baseBps = TIER_DISCOUNT_BPS[tier];
  const bulkBonusBps = totalUnits >= 10 && tier !== "standard" ? 250 : 0;
  const effectiveBps = Math.min(baseBps + bulkBonusBps, 2500);
  return roundHalfUp((subtotalCents * effectiveBps) / 10_000);
}

export function evaluateCouponDiscount(
  coupon: CouponCode,
  eligibleSubtotalCents: number,
): number {
  if (eligibleSubtotalCents <= 0 || coupon.value <= 0) {
    return 0;
  }
  if (
    coupon.minSubtotalCents !== undefined &&
    eligibleSubtotalCents < coupon.minSubtotalCents
  ) {
    return 0;
  }
  let rawDiscount =
    coupon.kind === "percent"
      ? roundHalfUp((eligibleSubtotalCents * Math.min(coupon.value, 100)) / 100)
      : Math.trunc(coupon.value);

  if (coupon.maxDiscountCents !== undefined && rawDiscount > coupon.maxDiscountCents) {
    rawDiscount = coupon.maxDiscountCents;
  }
  return Math.min(rawDiscount, eligibleSubtotalCents);
}

export function resolveCoupons(
  coupons: readonly CouponCode[],
  eligibleSubtotalCents: number,
): { readonly discountCents: number; readonly appliedCoupons: string[] } {
  if (coupons.length === 0 || eligibleSubtotalCents <= 0) {
    return { discountCents: 0, appliedCoupons: [] };
  }

  let bestNonStackable = { code: "", discount: 0 };
  let stackableDiscount = 0;
  const stackableCodes: string[] = [];

  for (const coupon of coupons) {
    if (coupon.stackable) {
      const remaining = Math.max(0, eligibleSubtotalCents - stackableDiscount);
      const amount = evaluateCouponDiscount(coupon, remaining);
      if (amount > 0) {
        stackableDiscount += amount;
        stackableCodes.push(coupon.code);
      }
    } else {
      const amount = evaluateCouponDiscount(coupon, eligibleSubtotalCents);
      if (amount > bestNonStackable.discount) {
        bestNonStackable = { code: coupon.code, discount: amount };
      }
    }
  }

  if (bestNonStackable.discount >= stackableDiscount && bestNonStackable.discount > 0) {
    return {
      discountCents: bestNonStackable.discount,
      appliedCoupons: [bestNonStackable.code],
    };
  }
  return {
    discountCents: Math.min(stackableDiscount, eligibleSubtotalCents),
    appliedCoupons: stackableCodes,
  };
}

export function computeShippingCents(
  items: readonly CartItem[],
  discountedSubtotalCents: number,
  baseShippingCents: number,
  freeThresholdCents?: number,
): number {
  if (baseShippingCents <= 0) {
    return 0;
  }
  const hasPhysicalItem = items.some(
    (item) => item.category === "physical" && item.quantity > 0,
  );
  if (!hasPhysicalItem) {
    return 0;
  }
  if (
    freeThresholdCents !== undefined &&
    discountedSubtotalCents >= freeThresholdCents
  ) {
    return 0;
  }
  return baseShippingCents;
}

export function computeTaxCents(
  items: readonly CartItem[],
  rawSubtotalCents: number,
  totalDiscountCents: number,
  taxRateBps: number,
): number {
  if (taxRateBps <= 0 || rawSubtotalCents <= 0) {
    return 0;
  }
  const taxableRaw = items.reduce((sum, item) => {
    if (item.taxable === false || item.quantity <= 0 || item.unitPriceCents <= 0) {
      return sum;
    }
    return sum + item.unitPriceCents * item.quantity;
  }, 0);

  if (taxableRaw <= 0) {
    return 0;
  }
  const taxableShare = taxableRaw / rawSubtotalCents;
  const allocatedDiscount = roundHalfUp(totalDiscountCents * taxableShare);
  const taxableBase = Math.max(0, taxableRaw - allocatedDiscount);
  return roundHalfUp((taxableBase * taxRateBps) / 10_000);
}

export function calculateOrderTotal(
  items: readonly CartItem[],
  context: PricingContext,
): PricingBreakdown {
  if (context.taxRateBps < 0 || context.taxRateBps > 5000) {
    throw new RangeError("Tax rate must be between 0 and 5000 bps");
  }
  if (context.shippingCents < 0) {
    throw new RangeError("Shipping cannot be negative");
  }

  let rawSubtotalCents = 0;
  let totalUnits = 0;

  for (const item of items) {
    if (item.quantity < 0 || item.unitPriceCents < 0) {
      throw new RangeError(`Invalid item price or quantity for ${item.sku}`);
    }
    rawSubtotalCents += item.unitPriceCents * item.quantity;
    totalUnits += item.quantity;
  }

  const tierDiscountCents = calculateTierDiscount(
    rawSubtotalCents,
    context.tier,
    totalUnits,
  );
  const afterTierCents = Math.max(0, rawSubtotalCents - tierDiscountCents);
  const couponResult = resolveCoupons(context.coupons ?? [], afterTierCents);
  const discountedSubtotalCents = Math.max(
    0,
    afterTierCents - couponResult.discountCents,
  );

  const shippingCents = computeShippingCents(
    items,
    discountedSubtotalCents,
    context.shippingCents,
    context.freeShippingThresholdCents,
  );

  const taxCents = computeTaxCents(
    items,
    rawSubtotalCents,
    tierDiscountCents + couponResult.discountCents,
    context.taxRateBps,
  );

  return {
    rawSubtotalCents,
    tierDiscountCents,
    couponDiscountCents: couponResult.discountCents,
    discountedSubtotalCents,
    shippingCents,
    taxCents,
    totalCents: discountedSubtotalCents + shippingCents + taxCents,
    appliedCoupons: couponResult.appliedCoupons,
  };
}
