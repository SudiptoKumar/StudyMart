import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Loader2, Trash2 } from "lucide-react";
import { callApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

type Comment = {
  id: string;
  body: string;
  created_at: string;
  user_id: string;
  author_name: string | null;
  author_image: string | null;
};

export function ProductComments({ productId }: { productId: string }) {
  const { user } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);
  const [loading, setLoading] = useState(true);
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    try {
      const list = await callApi<Comment[]>("comments.list", { productId });
      setComments(list ?? []);
    } catch {
      if (firstLoad.current) toast.error("Could not load comments");
    } finally {
      firstLoad.current = false;
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    firstLoad.current = true;
    setLoading(true);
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

  const post = async () => {
    if (!user) return toast.error("Sign in to comment");
    const trimmed = body.trim();
    if (!trimmed) return;
    setPosting(true);
    try {
      const created = await callApi<Comment>("comments.create", { productId, body: trimmed });
      setComments((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      setBody("");
    } catch (e) {
      toast.error((e as Error).message || "Could not post comment");
    } finally {
      setPosting(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await callApi("comments.delete", { id });
      setComments((prev) => prev.filter((c) => c.id !== id));
    } catch (e) {
      toast.error((e as Error).message || "Could not delete comment");
    }
  };

  return (
    <section className="mt-4 rounded-2xl bg-card p-4 shadow-soft">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold">Comments</h2>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <MessageCircle className="h-3.5 w-3.5" />
          {comments.length}
        </span>
      </div>

      {user ? (
        <div className="mt-3">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Share your thoughts…"
            rows={2}
            maxLength={2000}
            className="w-full resize-none rounded-xl border border-border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">{body.length}/2000</span>
            <button
              onClick={post}
              disabled={posting || !body.trim()}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-60"
            >
              {posting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Post
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">Sign in to join the discussion.</p>
      )}

      <div className="mt-4 space-y-3">
        {loading ? (
          <p className="text-xs text-muted-foreground">Loading…</p>
        ) : comments.length === 0 ? (
          <p className="text-xs text-muted-foreground">Be the first to comment.</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="rounded-xl bg-secondary/50 p-3">
              <div className="flex items-center justify-between">
                <span className="flex min-w-0 items-center gap-2">
                  {c.author_image ? (
                    <img
                      src={c.author_image}
                      alt=""
                      className="h-6 w-6 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-bold">
                      {(c.author_name || "U").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate text-xs font-semibold">
                    {c.author_name || "User"}
                  </span>
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {new Date(c.created_at).toLocaleDateString()}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{c.body}</p>
              {user?.id === c.user_id && (
                <button
                  onClick={() => remove(c.id)}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
