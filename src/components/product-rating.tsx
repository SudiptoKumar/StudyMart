import { useCallback, useEffect, useState } from "react";
import { Star, Loader2 } from "lucide-react";
import { callApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

type Props = {
  productId: string;
  productSlug: string;
};

type RatingSummary = {
  average: number;
  count: number;
  distribution: number[];
  myRating: number | null;
  canRate: boolean;
};

export function ProductRating({ productId }: Props) {
  const { user } = useAuth();
  const [avg, setAvg] = useState<number>(0);
  const [count, setCount] = useState<number>(0);
  const [myRating, setMyRating] = useState<number | null>(null);
  const [hover, setHover] = useState<number>(0);
  const [canRate, setCanRate] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);

  const applySummary = useCallback((summary: RatingSummary) => {
    setAvg(Number(summary.average ?? 0));
    setCount(Number(summary.count ?? 0));
    setMyRating(summary.myRating ?? null);
    setCanRate(Boolean(summary.canRate));
  }, []);

  const load = useCallback(async () => {
    try {
      const summary = await callApi<RatingSummary>("ratings.summary", { productId });
      applySummary(summary);
    } catch {
      // Keep the last known summary on a failed poll.
    }
  }, [productId, applySummary]);

  useEffect(() => {
    void load();
    const interval = setInterval(() => {
      if (!document.hidden) void load();
    }, 25000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [load, user?.id]);

  const submit = async (value: number) => {
    if (!user) return toast.error("Sign in to rate");
    if (!canRate) return toast.error("Only buyers can rate this product");
    setSaving(true);
    try {
      const summary = await callApi<RatingSummary>("ratings.set", { productId, rating: value });
      applySummary(summary);
      toast.success("Thanks for your rating!");
    } catch (e) {
      toast.error((e as Error).message || "Could not save rating");
    } finally {
      setSaving(false);
    }
  };

  const display = hover || myRating || 0;

  return (
    <section className="mt-6 rounded-2xl bg-card p-4 shadow-soft">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold">Ratings</h2>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Star className="h-3.5 w-3.5 fill-current text-amber-500" strokeWidth={0} />
          <span className="font-semibold text-foreground">{avg.toFixed(1)}</span>
          <span>({count})</span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            disabled={!canRate || saving}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onClick={() => submit(n)}
            className="p-0.5 disabled:cursor-not-allowed"
            aria-label={`Rate ${n} stars`}
          >
            <Star
              className={`h-7 w-7 transition ${
                n <= display ? "fill-amber-500 text-amber-500" : "text-muted-foreground/40"
              }`}
              strokeWidth={1.5}
            />
          </button>
        ))}
        {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin text-muted-foreground" />}
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        {!user
          ? "Sign in and purchase to rate this product."
          : !canRate
            ? "Only buyers can rate this product."
            : myRating
              ? `Your rating is ${myRating} of 5. Tap a star to update.`
              : "Tap a star to leave your rating."}
      </p>
    </section>
  );
}
