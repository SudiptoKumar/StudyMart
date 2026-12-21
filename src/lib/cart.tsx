import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { fetchProductsBySlugs, type Product } from "./products";
import { callApi } from "./api";
import { useAuth } from "./auth";

type CartItem = { slug: string; qty: number };

type CartCtx = {
  items: CartItem[];
  add: (slug: string) => void;
  replace: (items: CartItem[]) => void;
  remove: (slug: string) => void;
  setQty: (slug: string, qty: number) => void;
  clear: () => void;
  count: number;
  detailed: { product: Product; qty: number }[];
  subtotal: number;
};

const Ctx = createContext<CartCtx | null>(null);

const LS_KEY = "cart";

function normalizeItems(items: CartItem[]): CartItem[] {
  const qtyBySlug = new Map<string, number>();

  for (const item of items) {
    if (!item?.slug) continue;
    const safeQty = Math.max(1, Math.min(99, Math.trunc(Number(item.qty) || 1)));
    qtyBySlug.set(item.slug, safeQty);
  }

  return Array.from(qtyBySlug.entries()).map(([slug, qty]) => ({ slug, qty }));
}

function readLocal(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    return normalizeItems(JSON.parse(raw) as CartItem[]);
  } catch {
    return [];
  }
}

function writeLocal(items: CartItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LS_KEY, JSON.stringify(normalizeItems(items)));
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<CartItem[]>([]);
  const [productMap, setProductMap] = useState<Record<string, Product>>({});
  const hydratedRef = useRef(false);
  const lastUserIdRef = useRef<string | null | undefined>(undefined);

  // Wait for auth to resolve before hydrating cart state.
  useEffect(() => {
    if (loading || hydratedRef.current) return;

    if (userId) {
      hydratedRef.current = true;
      return;
    }

    setItems(readLocal());
    hydratedRef.current = true;
  }, [loading, userId]);

  // Sync with the server cart on login/logout changes
  useEffect(() => {
    if (loading || !hydratedRef.current) return;

    const uid = userId;
    if (uid === lastUserIdRef.current) return;
    lastUserIdRef.current = uid;

    if (!uid) {
      const guestItems = readLocal();
      setItems(guestItems);
      writeLocal(guestItems);
      return;
    }

    void (async () => {
      const guestItems = readLocal();
      let dbItems: CartItem[];
      try {
        const rows = await callApi<CartItem[]>("cart.list", {});
        dbItems = normalizeItems(rows ?? []);
      } catch (error) {
        console.error("Could not load saved cart", error);
        setItems([]);
        writeLocal([]);
        return;
      }

      const guestOnlyItems = guestItems.filter(
        (guestItem) => !dbItems.some((dbItem) => dbItem.slug === guestItem.slug),
      );
      const mergedItems = normalizeItems([...dbItems, ...guestOnlyItems]);

      setItems(mergedItems);
      writeLocal([]);

      if (guestOnlyItems.length > 0) {
        try {
          await callApi("cart.replace", { items: mergedItems });
        } catch (error) {
          console.error("Could not save merged cart", error);
        }
      }
    })();
  }, [loading, userId]);

  // Persist guest cart only
  useEffect(() => {
    if (!hydratedRef.current || userId) return;
    writeLocal(items);
  }, [items, userId]);

  // Fetch product details for cart items
  useEffect(() => {
    const slugs = items.map((i) => i.slug).filter((s) => !productMap[s]);
    if (!slugs.length) return;
    (async () => {
      try {
        const fetched = await fetchProductsBySlugs(slugs);
        setProductMap((prev) => {
          const next = { ...prev };
          for (const p of fetched) next[p.slug] = p;
          return next;
        });
      } catch {
        // Product details retry on the next cart change.
      }
    })();
  }, [items, productMap]);

  const value = useMemo<CartCtx>(() => {
    const detailed = items
      .map((i) => {
        const product = productMap[i.slug];
        return product ? { product, qty: i.qty } : null;
      })
      .filter(Boolean) as { product: Product; qty: number }[];

    const dbUpsert = (slug: string, qty: number) => {
      if (!userId) return;
      void callApi("cart.upsert", {
        slug,
        qty: Math.max(1, Math.min(99, qty)),
      }).catch((error: unknown) => console.error("Could not save cart item", error));
    };
    const dbDelete = (slug: string) => {
      if (!userId) return;
      void callApi("cart.remove", { slug }).catch((error: unknown) =>
        console.error("Could not remove cart item", error),
      );
    };
    const dbClear = () => {
      if (!userId) return;
      void callApi("cart.clear", {}).catch((error: unknown) =>
        console.error("Could not clear saved cart", error),
      );
    };

    return {
      items,
      add: (slug) => {
        const next = normalizeItems(
          items.some((item) => item.slug === slug)
            ? items.map((item) => (item.slug === slug ? { ...item, qty: item.qty + 1 } : item))
            : [...items, { slug, qty: 1 }],
        );
        const qty = next.find((item) => item.slug === slug)?.qty ?? 1;
        setItems(next);
        dbUpsert(slug, qty);
      },
      replace: (nextItems) => {
        const normalized = normalizeItems(nextItems);
        setItems(normalized);
        if (!userId) return;
        void callApi("cart.replace", { items: normalized }).catch((error: unknown) =>
          console.error("Could not replace saved cart", error),
        );
      },
      remove: (slug) => {
        setItems(items.filter((item) => item.slug !== slug));
        dbDelete(slug);
      },
      setQty: (slug, qty) => {
        if (qty <= 0) {
          setItems(items.filter((item) => item.slug !== slug));
          dbDelete(slug);
          return;
        }
        const safeQty = Math.max(1, Math.min(99, qty));
        setItems(items.map((item) => (item.slug === slug ? { ...item, qty: safeQty } : item)));
        dbUpsert(slug, safeQty);
      },
      clear: () => {
        dbClear();
        setItems([]);
      },
      count: items.reduce((n, i) => n + i.qty, 0),
      detailed,
      subtotal: detailed.reduce((s, { product, qty }) => s + product.price * qty, 0),
    };
  }, [items, productMap, userId]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCart = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
};
