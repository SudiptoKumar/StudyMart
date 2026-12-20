import { useEffect, useState, useCallback } from "react";
import { callApi } from "./api";

export type HeroBanner = {
  id: string;
  heading: string;
  subheading: string;
  button_label: string;
  button_link: string;
  gradient_from: string;
  gradient_to: string;
  image_url: string | null;
  position: number;
  active: boolean;
  image_only: boolean;
  show_button: boolean;
  text_color: string;
  background_color: string | null;
};

export type HeroBannerInput = Omit<HeroBanner, "id">;

const DEFAULT_INTERVAL = 5;

// Accent palettes for auto-generated promo / coupon slides
const PROMO_GRADIENTS: Array<[string, string]> = [
  ["#6366f1", "#a855f7"],
  ["#f97316", "#ef4444"],
  ["#10b981", "#06b6d4"],
  ["#ec4899", "#8b5cf6"],
  ["#0ea5e9", "#6366f1"],
];
const COUPON_GRADIENTS: Array<[string, string]> = [
  ["#f59e0b", "#ef4444"],
  ["#22c55e", "#0ea5e9"],
  ["#a855f7", "#ec4899"],
  ["#14b8a6", "#6366f1"],
];

function hashIndex(seed: string, mod: number) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % mod;
}

function isPromoLive(p: { starts_at: string | null; ends_at: string | null }, now: number) {
  const start = p.starts_at ? new Date(p.starts_at).getTime() : -Infinity;
  const end = p.ends_at ? new Date(p.ends_at).getTime() : Infinity;
  return now >= start && now <= end;
}

function isCouponLive(c: { expires_at: string | null }, now: number) {
  if (!c.expires_at) return true;
  return new Date(c.expires_at).getTime() > now;
}

type PromoRow = {
  id: string;
  title: string;
  subtitle: string | null;
  cta_label: string | null;
  cta_url: string | null;
  image_url: string | null;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  position: number;
};

type CouponRow = {
  id: string;
  code: string;
  description: string | null;
  discount_type: string;
  discount_value: number;
  active: boolean;
  expires_at: string | null;
  created_at: string;
};

function promoToBanner(p: PromoRow): HeroBanner {
  const [from, to] = PROMO_GRADIENTS[hashIndex(p.id, PROMO_GRADIENTS.length)];
  return {
    id: `promo-${p.id}`,
    heading: p.title,
    subheading: p.subtitle ?? "",
    button_label: p.cta_label ?? "Learn more",
    button_link: p.cta_url ?? "/shop",
    gradient_from: from,
    gradient_to: to,
    image_url: p.image_url,
    position: p.position ?? 0,
    active: true,
    image_only: false,
    show_button: !!(p.cta_label || p.cta_url),
    text_color: "#ffffff",
    background_color: null,
  };
}

function couponSubline(c: CouponRow): string {
  if (c.description) return c.description;
  const value =
    c.discount_type === "percent"
      ? `${Number(c.discount_value)}% off`
      : `৳${Number(c.discount_value)} off`;
  if (c.expires_at) {
    const d = new Date(c.expires_at);
    const when = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    return `${value} - ends ${when}`;
  }
  return `${value} on your order`;
}

function couponToBanner(c: CouponRow): HeroBanner {
  const [from, to] = COUPON_GRADIENTS[hashIndex(c.id, COUPON_GRADIENTS.length)];
  return {
    id: `coupon-${c.id}`,
    heading: `Save with ${c.code}`,
    subheading: couponSubline(c),
    button_label: "Shop now",
    button_link: `/shop?coupon=${encodeURIComponent(c.code)}`,
    gradient_from: from,
    gradient_to: to,
    image_url: null,
    position: 0,
    active: true,
    image_only: false,
    show_button: true,
    text_color: "#ffffff",
    background_color: null,
  };
}

type BannerFeed = {
  banners: HeroBanner[];
  promos: PromoRow[];
  coupons: CouponRow[];
  intervalSeconds: number;
};

export function useHeroBanners() {
  const [adminBanners, setAdminBanners] = useState<HeroBanner[]>([]);
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [intervalSeconds, setIntervalSeconds] = useState<number>(DEFAULT_INTERVAL);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const feed = await callApi<BannerFeed>("banners.feed", {});
      setAdminBanners(feed.banners ?? []);
      setIntervalSeconds(
        typeof feed.intervalSeconds === "number" && feed.intervalSeconds > 0
          ? feed.intervalSeconds
          : DEFAULT_INTERVAL,
      );
      setPromos(feed.promos ?? []);
      setCoupons(feed.coupons ?? []);
    } catch {
      // Keep the last good feed on a transient failure.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    // Poll every 60s: refetch the feed and re-evaluate time filters
    // so expired items drop out automatically.
    const id = setInterval(() => {
      setTick((t) => t + 1);
      void load();
    }, 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(id);
    };
  }, [load]);

  const now = Date.now();
  // tick is read so the time filters refresh on each poll
  void tick;
  const livePromos = promos.filter((p) => isPromoLive(p, now)).map(promoToBanner);
  const liveCoupons = coupons.filter((c) => isCouponLive(c, now)).map(couponToBanner);
  const banners: HeroBanner[] = [...adminBanners, ...livePromos, ...liveCoupons];

  return { banners, intervalSeconds, loading, reload: load };
}

export async function fetchAllBanners(): Promise<HeroBanner[]> {
  const rows = await callApi<HeroBanner[]>("banners.all", {});
  return rows ?? [];
}

export async function fetchBannerInterval(): Promise<number> {
  try {
    const { intervalSeconds } = await callApi<{ intervalSeconds: number }>(
      "banners.interval",
      {},
    );
    return typeof intervalSeconds === "number" && intervalSeconds > 0
      ? intervalSeconds
      : DEFAULT_INTERVAL;
  } catch {
    return DEFAULT_INTERVAL;
  }
}

export async function saveBannerInterval(seconds: number) {
  await callApi("banners.saveInterval", { seconds });
}

export async function createBanner(
  input: Omit<HeroBannerInput, "position"> & { position?: number },
) {
  return callApi<HeroBanner>("banners.create", { input });
}

export async function updateBanner(id: string, patch: Partial<HeroBannerInput>) {
  await callApi("banners.update", { id, patch });
}

export async function deleteBanner(id: string) {
  await callApi("banners.delete", { id });
}

export async function reorderBanners(orderedIds: string[]) {
  await callApi("banners.reorder", { orderedIds });
}
