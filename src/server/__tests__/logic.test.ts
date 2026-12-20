import { describe, expect, it } from "vitest";
import {
  canAccessAdmin,
  canDownloadProduct,
  canRateProduct,
  canReadOrder,
  checkoutBlocker,
  computeCouponDiscount,
  isAdminEmail,
  orderTotal,
} from "../logic";

describe("admin guard", () => {
  it("promotes only the configured admin email", () => {
    expect(isAdminEmail("Owner@Example.com", "owner@example.com")).toBe(true);
    expect(isAdminEmail("other@example.com", "owner@example.com")).toBe(false);
    expect(isAdminEmail("owner@example.com", undefined)).toBe(false);
  });
  it("allows admin role only", () => {
    expect(canAccessAdmin("admin")).toBe(true);
    expect(canAccessAdmin("user")).toBe(false);
    expect(canAccessAdmin(null)).toBe(false);
  });
});

describe("order ownership", () => {
  it("owner and admin can read, other users cannot", () => {
    expect(canReadOrder({ id: "a", role: "user" }, "a")).toBe(true);
    expect(canReadOrder({ id: "b", role: "user" }, "a")).toBe(false);
    expect(canReadOrder({ id: "b", role: "admin" }, "a")).toBe(true);
    expect(canReadOrder(null, "a")).toBe(false);
  });
});

describe("download ownership", () => {
  it("buyer with file can download", () => {
    expect(
      canDownloadProduct({
        viewerId: "a",
        purchasedSlugs: ["notes"],
        slug: "notes",
        fileKey: "file.pdf",
      }),
    ).toBe(true);
  });
  it("non buyer, guest, and file-less product cannot download", () => {
    expect(
      canDownloadProduct({ viewerId: "a", purchasedSlugs: [], slug: "notes", fileKey: "f" }),
    ).toBe(false);
    expect(
      canDownloadProduct({ viewerId: null, purchasedSlugs: ["notes"], slug: "notes", fileKey: "f" }),
    ).toBe(false);
    expect(
      canDownloadProduct({ viewerId: "a", purchasedSlugs: ["notes"], slug: "notes", fileKey: null }),
    ).toBe(false);
  });
  it("only buyers can rate", () => {
    expect(canRateProduct(["notes"], "notes")).toBe(true);
    expect(canRateProduct([], "notes")).toBe(false);
  });
});

describe("coupon and totals", () => {
  const base = {
    code: "SAVE10",
    description: null,
    discountType: "percent",
    discountValue: 10,
    minAmount: null,
    maxUses: null,
    usedCount: 0,
    startsAt: null,
    expiresAt: null,
    active: true,
  };
  it("percent discount recomputed server side", () => {
    expect(computeCouponDiscount(base, 1000)).toEqual({
      ok: true,
      code: "SAVE10",
      discountAmount: 100,
      description: null,
    });
    expect(orderTotal(1000, 100)).toBe(900);
  });
  it("fixed discount never exceeds subtotal", () => {
    const result = computeCouponDiscount(
      { ...base, discountType: "fixed", discountValue: 500 },
      300,
    );
    expect(result.ok && result.discountAmount).toBe(300);
    expect(orderTotal(300, 300)).toBe(0);
  });
  it("expired, exhausted, inactive, and min amount coupons fail", () => {
    expect(computeCouponDiscount({ ...base, expiresAt: "2020-01-01" }, 1000).ok).toBe(false);
    expect(computeCouponDiscount({ ...base, maxUses: 2, usedCount: 2 }, 1000).ok).toBe(false);
    expect(computeCouponDiscount({ ...base, active: false }, 1000).ok).toBe(false);
    expect(computeCouponDiscount({ ...base, minAmount: 2000 }, 1000).ok).toBe(false);
    expect(computeCouponDiscount(null, 1000).ok).toBe(false);
  });
});

describe("checkout blocker", () => {
  it("blocks draft and file-less products", () => {
    expect(
      checkoutBlocker([{ slug: "a", status: "published", fileKey: "f.pdf" }]),
    ).toBeNull();
    expect(checkoutBlocker([{ slug: "a", status: "draft", fileKey: "f.pdf" }])).toContain(
      "unavailable",
    );
    expect(checkoutBlocker([{ slug: "a", status: "published", fileKey: null }])).toContain(
      "no file",
    );
  });
});
