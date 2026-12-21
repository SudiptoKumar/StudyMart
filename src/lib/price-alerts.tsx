import { useEffect, useState, useCallback } from "react";
import { callApi } from "./api";
import { useAuth } from "./auth";

export type PriceAlert = {
  id: string;
  product_id: string;
  target_price: number | null;
  created_at: string;
  notified_at: string | null;
};

function normalizeAlert(row: PriceAlert): PriceAlert {
  return {
    ...row,
    target_price:
      row.target_price === null || row.target_price === undefined
        ? null
        : Number(row.target_price),
  };
}

export function usePriceAlert(productId: string | undefined) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [alert, setAlert] = useState<PriceAlert | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId || !productId) {
      setAlert(null);
      return;
    }
    try {
      const row = await callApi<PriceAlert | null>("alerts.state", { productId });
      setAlert(row ? normalizeAlert(row) : null);
    } catch {
      setAlert(null);
    }
  }, [userId, productId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const create = async (targetPrice: number | null) => {
    if (!userId || !productId) return;
    setLoading(true);
    try {
      const row = await callApi<PriceAlert>("alerts.create", { productId, targetPrice });
      setAlert(normalizeAlert(row));
    } finally {
      setLoading(false);
    }
  };

  const remove = async () => {
    if (!userId || !alert) return;
    setLoading(true);
    try {
      await callApi("alerts.remove", { id: alert.id });
      setAlert(null);
    } finally {
      setLoading(false);
    }
  };

  return { alert, loading, create, remove, refresh };
}

export type PriceAlertWithProduct = PriceAlert & {
  product_title: string;
  product_slug: string;
  product_price: number;
};

export function useAllAlerts() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<PriceAlertWithProduct[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const rows = await callApi<PriceAlertWithProduct[]>("alerts.list", {});
      setItems(
        (rows ?? []).map((row: PriceAlertWithProduct) => ({
          ...normalizeAlert(row),
          product_title: row.product_title ?? "-",
          product_slug: row.product_slug ?? "",
          product_price: Number(row.product_price ?? 0),
        })),
      );
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const remove = async (id: string) => {
    await callApi("alerts.remove", { id });
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  return { items, loading, refresh, remove };
}
