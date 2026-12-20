import { useEffect, useState } from "react";
import { callApi } from "./api";
import { mapDbProduct, resolveImage, type DbProduct, type Product } from "./products";

export type Bundle = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  image: string;
  image_url: string | null;
  price: number;
  original_price: number | null;
  status: string;
  featured: boolean;
};

export type BundleWithItems = Bundle & {
  items: Product[];
  itemsTotal: number;
  savings: number;
};

export type DbBundle = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  image_url: string | null;
  price: number;
  original_price: number | null;
  status: string;
  featured: boolean;
};

function map(b: DbBundle): Bundle {
  return {
    id: b.id,
    slug: b.slug,
    title: b.title,
    description: b.description,
    image: resolveImage(b.image_url),
    image_url: b.image_url,
    price: Number(b.price),
    original_price:
      b.original_price !== null && b.original_price !== undefined
        ? Number(b.original_price)
        : null,
    status: b.status,
    featured: b.featured,
  };
}

export const BUNDLE_PREFIX = "bundle:";

export function isBundleSlug(slug: string) {
  return slug.startsWith(BUNDLE_PREFIX);
}

export function bundleSlugFromKey(key: string) {
  return key.slice(BUNDLE_PREFIX.length);
}

export function useBundles() {
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await callApi<DbBundle[]>("bundles.list", {});
        if (cancelled) return;
        setBundles((rows ?? []).map(map));
      } catch {
        if (!cancelled) setBundles([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { bundles, loading };
}

export async function fetchBundleBySlug(slug: string): Promise<BundleWithItems | null> {
  const result = await callApi<{ bundle: DbBundle; items: DbProduct[] } | null>(
    "bundles.bySlug",
    { slug },
  );
  if (!result) return null;
  const bundle = map(result.bundle);
  const items = (result.items ?? []).map(mapDbProduct);
  const itemsTotal = items.reduce((s: number, p: Product) => s + p.price, 0);
  return {
    ...bundle,
    items,
    itemsTotal,
    savings: Math.max(0, itemsTotal - bundle.price),
  };
}
