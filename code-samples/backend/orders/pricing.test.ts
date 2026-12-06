// Demonstrates: the unit tests that pin the pricing rules.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

// © 2026 Devstation IT (https://devstationit.com). All rights reserved.
// Author: Mhr Rony, CEO of Devstation IT (https://mhrrony.com).
import { describe, expect, it } from "vitest";
import {
  computeTotals,
  couponDiscountCents,
  fromCents,
  shippingCentsFor,
  toCents,
} from "./pricing";

const line = (unitPriceCents: number, qty = 1) => ({ unitPriceCents, qty });

describe("toCents / fromCents", () => {
  it("converts without float drift", () => {
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(0.1) + toCents(0.2)).toBe(30);
    expect(fromCents(1999)).toBe(19.99);
  });

  it("rejects negative and non-finite amounts", () => {
    expect(() => toCents(-1)).toThrow(RangeError);
    expect(() => toCents(Number.NaN)).toThrow(RangeError);
  });
});

describe("shipping", () => {
  it("is 15 below 150, free at 150 and above, and free for an empty cart", () => {
    expect(shippingCentsFor(14_999)).toBe(1_500);
    expect(shippingCentsFor(15_000)).toBe(0);
    expect(shippingCentsFor(0)).toBe(0);
  });

  it("is based on the subtotal before the coupon discount", () => {
    const totals = computeTotals([line(16_000)], { type: "percent", value: 50 });
    expect(totals).toEqual({
      subtotalCents: 16_000,
      discountCents: 8_000,
      shippingCents: 0,
      totalCents: 8_000,
    });
  });
});

describe("couponDiscountCents", () => {
  it("rounds percent discounts half-up to the cent", () => {
    expect(couponDiscountCents(12_345, { type: "percent", value: 10 })).toBe(1_235);
    expect(couponDiscountCents(10_000, { type: "percent", value: 20 })).toBe(2_000);
    expect(couponDiscountCents(999, { type: "percent", value: 12.5 })).toBe(125);
  });

  it("applies flat coupons in cents and caps every discount at the subtotal", () => {
    expect(couponDiscountCents(20_000, { type: "flat", value: 15 })).toBe(1_500);
    expect(couponDiscountCents(1_000, { type: "flat", value: 15 })).toBe(1_000);
    expect(couponDiscountCents(1_000, { type: "percent", value: 100 })).toBe(1_000);
    expect(couponDiscountCents(0, { type: "flat", value: 15 })).toBe(0);
  });
});

describe("computeTotals", () => {
  it("sums lines by unit price and quantity", () => {
    expect(computeTotals([line(6_800, 3), line(2_500, 2)])).toEqual({
      subtotalCents: 25_400,
      discountCents: 0,
      shippingCents: 0,
      totalCents: 25_400,
    });
  });

  it("adds shipping under the threshold", () => {
    expect(computeTotals([line(4_999)]).totalCents).toBe(6_499);
  });

  it("matches the mock coupons: SAVE10, WELCOME20 and FREESHIP", () => {
    const lines = [line(10_000)];
    expect(computeTotals(lines, { type: "percent", value: 10 })).toMatchObject({
      discountCents: 1_000,
      totalCents: 10_000 - 1_000 + 1_500,
    });
    expect(computeTotals(lines, { type: "percent", value: 20 })).toMatchObject({
      discountCents: 2_000,
      totalCents: 9_500,
    });
    expect(computeTotals(lines, { type: "flat", value: 15 })).toMatchObject({
      discountCents: 1_500,
      totalCents: 10_000,
    });
  });

  it("never returns a negative total", () => {
    const totals = computeTotals([line(500)], { type: "flat", value: 999 });
    expect(totals.discountCents).toBe(500);
    expect(totals.totalCents).toBe(1_500);
  });

  it("throws on invalid lines", () => {
    expect(() => computeTotals([line(100, 0)])).toThrow(RangeError);
    expect(() => computeTotals([line(100.5)])).toThrow(RangeError);
    expect(() => computeTotals([line(-1)])).toThrow(RangeError);
  });
});
