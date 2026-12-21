import { useCallback, useEffect, useState } from "react";
import { callApi } from "./api";
import { useAuth } from "./auth";

export type Notification = {
  id: string;
  type: string;
  payload: {
    product_slug?: string;
    product_title?: string;
    product_image?: string | null;
    old_price?: number;
    new_price?: number;
    [k: string]: unknown;
  };
  read_at: string | null;
  created_at: string;
};

function normalizeNotification(row: Notification): Notification {
  let payload = row.payload;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload) as Notification["payload"];
    } catch {
      payload = {};
    }
  }
  return { ...row, payload: payload ?? {} };
}

export function useNotifications() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }
    try {
      const rows = await callApi<Notification[]>("notifications.list", {});
      setItems((rows ?? []).map(normalizeNotification));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const markAllRead = async () => {
    if (!userId) return;
    await callApi("notifications.markAllRead", {});
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
  };

  const unreadCount = items.filter((n) => !n.read_at).length;

  return { items, unreadCount, loading, refresh, markAllRead };
}
