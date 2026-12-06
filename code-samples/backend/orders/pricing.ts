// Demonstrates: money maths in integer cents, a capped coupon discount and a flat-or-free shipping rule, all pure functions.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).

// Pure money math. Every amount is an integer number of cents, so sums never drift.
// Rules copied from the storefront (CartPage / CheckoutPage): shipping is a flat 15 when the
// pre-discount subtotal is above 0 and below 150, otherwise free; there is no separate tax.
export const FREE_SHIPPING_THRESHOLD_CENTS = 15_000;
export const FLAT_SHIPPING_CENTS = 1_500;

export interface PricedLine {
  unitPriceCents: number;
  qty: number;
}

export interface CouponRule {
  type: "percent" | "flat";
  value: number;
}

export interface Totals {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
}

export function toCents(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError(`Invalid amount: ${amount}`);
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function subtotalCents(lines: readonly PricedLine[]): number {
  return lines.reduce((sum, line) => {
    if (!Number.isSafeInteger(line.unitPriceCents) || line.unitPriceCents < 0) {
      throw new RangeError(`Invalid unit price: ${line.unitPriceCents}`);
    }
    if (!Number.isSafeInteger(line.qty) || line.qty < 1)
      throw new RangeError(`Invalid qty: ${line.qty}`);
    return sum + line.unitPriceCents * line.qty;
  }, 0);
}

// Percent discounts are rounded half-up to the cent (basis points keep the maths in integers).
// The discount can never exceed the subtotal.
export function couponDiscountCents(subtotal: number, rule: CouponRule): number {
  if (subtotal <= 0) return 0;
  const raw =
    rule.type === "percent"
      ? Math.round((subtotal * Math.round(rule.value * 100)) / 10_000)
      : toCents(rule.value);
  return Math.min(raw, subtotal);
}

export function shippingCentsFor(subtotal: number): number {
  return subtotal > 0 && subtotal < FREE_SHIPPING_THRESHOLD_CENTS ? FLAT_SHIPPING_CENTS : 0;
}

export function computeTotals(lines: readonly PricedLine[], coupon?: CouponRule): Totals {
  const subtotal = subtotalCents(lines);
  const discountCents = coupon ? couponDiscountCents(subtotal, coupon) : 0;
  const shippingCents = shippingCentsFor(subtotal);
  return {
    subtotalCents: subtotal,
    discountCents,
    shippingCents,
    totalCents: subtotal - discountCents + shippingCents,
  };
}
