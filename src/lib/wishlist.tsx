import { useEffect, useState, useCallback } from "react";
import { callApi } from "./api";
import { useAuth } from "./auth";
import { toast } from "sonner";

export function useWishlist(productId: string | undefined) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [inWishlist, setInWishlist] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId || !productId) {
      setInWishlist(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { inWishlist: state } = await callApi<{ inWishlist: boolean }>(
          "wishlist.state",
          { productId },
        );
        if (!cancelled) setInWishlist(!!state);
      } catch {
        if (!cancelled) setInWishlist(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, productId]);

  const toggle = useCallback(async () => {
    if (!userId) {
      toast.error("Sign in to save favorites");
      return;
    }
    if (!productId) return;
    setLoading(true);
    try {
      const { inWishlist: next } = await callApi<{ inWishlist: boolean }>(
        "wishlist.toggle",
        { productId },
      );
      setInWishlist(!!next);
      toast.success(next ? "Added to wishlist" : "Removed from wishlist");
    } catch (e) {
      toast.error((e as Error).message || "Could not update wishlist");
    } finally {
      setLoading(false);
    }
  }, [userId, productId]);

  return { inWishlist, toggle, loading, canSave: !!userId };
}
