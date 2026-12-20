import { useCallback, useEffect, useState } from "react";
import { Star } from "lucide-react";
import { callApi } from "@/lib/api";

type Props = { productId: string };

type RatingSummary = {
  average: number;
  count: number;
  distribution: number[];
  myRating: number | null;
  canRate: boolean;
};

export function RatingBreakdown({ productId }: Props) {
  const [counts, setCounts] = useState<Record<number, number>>({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  const [total, setTotal] = useState(0);

  const load = useCallback(async () => {
    try {
      const summary = await callApi<RatingSummary>("ratings.summary", { productId });
      const distribution = summary.distribution ?? [];
      const tally: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      for (let n = 1; n <= 5; n += 1) {
        tally[n] = Number(distribution[n - 1] ?? 0);
      }
      setCounts(tally);
      setTotal(Number(summary.count ?? 0));
    } catch {
      // Keep the last known breakdown on a failed poll.
    }
  }, [productId]);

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
  }, [load]);

  if (total === 0) return null;

  return (
    <div className="mt-4 space-y-1.5">
      {[5, 4, 3, 2, 1].map((n) => {
        const pct = total > 0 ? Math.round((counts[n] / total) * 100) : 0;
        return (
          <div key={n} className="flex items-center gap-2 text-xs">
            <span className="flex w-10 items-center gap-0.5 font-semibold">
              {n} <Star className="h-3 w-3 fill-amber-500 text-amber-500" strokeWidth={0} />
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-10 text-right font-mono text-muted-foreground">
              {counts[n]}
            </span>
          </div>
        );
      })}
    </div>
  );
}
