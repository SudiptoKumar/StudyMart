import { useEffect, useState } from "react";
import { callApi } from "./api";
import { mapDbProduct, type DbProduct, type Product } from "./products";
import { useAuth } from "./auth";
import { useRecentlyViewedSlugs } from "./recently-viewed";

export function useRecommendations(limit = 4) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { slugs: recentSlugs } = useRecentlyViewedSlugs();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const recentKey = recentSlugs.join(",");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const rows = await callApi<DbProduct[]>("recommendations.list", {
          recentSlugs: recentKey ? recentKey.split(",") : [],
          limit,
        });
        if (cancelled) return;
        setProducts((rows ?? []).map(mapDbProduct).slice(0, limit));
      } catch {
        if (!cancelled) setProducts([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, recentKey, limit]);

  return { products, loading };
}
