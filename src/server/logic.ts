// Pure decision logic, unit tested without a database.

export type Role = "user" | "admin";

export function isAdminEmail(email: string | null | undefined, adminEmail: string | undefined) {
  if (!email || !adminEmail) return false;
  return email.trim().toLowerCase() === adminEmail.trim().toLowerCase();
}

export function canAccessAdmin(role: string | null | undefined) {
  return role === "admin";
}

export function canReadOrder(
  viewer: { id: string; role?: string | null } | null,
  orderUserId: string,
) {
  if (!viewer) return false;
  return viewer.id === orderUserId || canAccessAdmin(viewer.role);
}

export function canDownloadProduct(input: {
  viewerId: string | null;
  purchasedSlugs: string[];
  slug: string;
  fileKey: string | null;
}) {
  if (!input.viewerId || !input.fileKey) return false;
  return input.purchasedSlugs.includes(input.slug);
}

export function canRateProduct(purchasedSlugs: string[], slug: string) {
  return purchasedSlugs.includes(slug);
}

export type CouponLike = {
  code: string;
  description: string | null;
  discountType: string;
  discountValue: number;
  minAmount: number | null;
  maxUses: number | null;
  usedCount: number;
  startsAt: Date | string | null;
  expiresAt: Date | string | null;
  active: boolean;
};

export function computeCouponDiscount(
  coupon: CouponLike | null,
  subtotal: number,
  now = new Date(),
):
  | { ok: true; code: string; discountAmount: number; description: string | null }
  | { ok: false; error: string } {
  if (!coupon) return { ok: false, error: "Invalid coupon code" };
  if (!coupon.active) return { ok: false, error: "This coupon is no longer active" };
  if (coupon.startsAt && new Date(coupon.startsAt) > now) {
    return { ok: false, error: "This coupon is not active yet" };
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) {
    return { ok: false, error: "This coupon has expired" };
  }
  if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) {
    return { ok: false, error: "This coupon has reached its usage limit" };
  }
  if (coupon.minAmount != null && subtotal < coupon.minAmount) {
    return { ok: false, error: `Minimum order of ${coupon.minAmount} required` };
  }
  const raw =
    coupon.discountType === "percent"
      ? (subtotal * coupon.discountValue) / 100
      : coupon.discountValue;
  const discountAmount = Math.round(Math.min(raw, subtotal) * 100) / 100;
  return { ok: true, code: coupon.code, discountAmount, description: coupon.description };
}

export function orderTotal(subtotal: number, discountAmount: number) {
  return Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
}

export function checkoutBlocker(items: { slug: string; status: string; fileKey: string | null }[]) {
  for (const item of items) {
    if (item.status !== "published") return `Product unavailable: ${item.slug}`;
    if (!item.fileKey) return `Product has no file attached yet: ${item.slug}`;
  }
  return null;
}
