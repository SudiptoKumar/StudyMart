import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Bell, CheckCircle2, Loader2, Send, XCircle } from "lucide-react";
import { toast } from "sonner";
import { callApi } from "@/lib/api";

export const Route = createFileRoute("/admin/notifications")({
  head: () => ({ meta: [{ title: "Notifications - Admin" }] }),
  component: NotificationsPage,
});

type Tab = "setup" | "template";

type NotificationStatus = {
  telegramConfigured: boolean;
  chatConfigured: boolean;
  template: string;
  placeholders: { key: string; description: string }[];
};

function NotificationsPage() {
  const [tab, setTab] = useState<Tab>("setup");
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await callApi<NotificationStatus>("admin.notifications.status", {});
      setStatus({
        telegramConfigured: !!data.telegramConfigured,
        chatConfigured: !!data.chatConfigured,
        template: data.template ?? "",
        placeholders: data.placeholders ?? [],
      });
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendTest = async () => {
    setTesting(true);
    try {
      const result = await callApi<{ ok: boolean; error?: string }>(
        "admin.notifications.test",
        {},
      );
      if (result?.ok) {
        toast.success("Test message sent!");
      } else {
        toast.error(result?.error || "Failed to send");
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setTesting(false);
    }
  };

  const configured = !!status?.telegramConfigured && !!status?.chatConfigured;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <Bell className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Send a Telegram message every time an order is placed.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 inline-flex rounded-xl border border-border bg-background p-1">
        {(["setup", "template"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg px-4 py-1.5 text-sm font-semibold capitalize transition-colors ${
              tab === t ? "bg-brand text-primary-foreground" : "text-muted-foreground hover:bg-secondary"
            }`}
          >
            {t === "setup" ? "Telegram setup" : "Message template"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading...
        </div>
      ) : loadError || !status ? (
        <div className="space-y-4 rounded-2xl border border-border bg-background p-5 text-center">
          <p className="text-sm text-muted-foreground">
            {loadError || "Could not load notification status."}
          </p>
          <button
            onClick={load}
            className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary"
          >
            Try again
          </button>
        </div>
      ) : tab === "setup" ? (
        <div className="space-y-5 rounded-2xl border border-border bg-background p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <StatusRow
              label="Bot token"
              configured={status.telegramConfigured}
              hint={
                status.telegramConfigured
                  ? "Configured on the server"
                  : "Not set on the server yet"
              }
            />
            <StatusRow
              label="Chat ID"
              configured={status.chatConfigured}
              hint={
                status.chatConfigured
                  ? "Configured on the server"
                  : "Not set on the server yet"
              }
            />
          </div>

          <div className="rounded-xl bg-secondary/60 p-4 text-sm text-muted-foreground">
            <p className="mb-1 font-semibold text-foreground">Set in Vercel, never shown here</p>
            <p>
              The bot token and chat ID are set as environment variables in Vercel. They are
              never stored in the database, never sent to this page, and cannot be viewed or
              edited here. To change them, update the environment variables in the Vercel
              project settings and redeploy.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={sendTest}
              disabled={testing || !configured}
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send test
            </button>
            {!configured && (
              <span className="text-xs text-muted-foreground">
                Test send unlocks once both values are configured in Vercel.
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5 rounded-2xl border border-border bg-background p-5">
          <Field label="Available placeholders" hint="Filled in by the server for each order">
            {status.placeholders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No placeholders reported by the server.</p>
            ) : (
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {status.placeholders.map((p) => (
                  <li
                    key={p.key}
                    className="flex items-baseline gap-2 rounded-md border border-border bg-secondary px-2 py-1.5"
                  >
                    <span className="font-mono text-xs font-semibold">{`{${p.key}}`}</span>
                    <span className="min-w-0 truncate text-xs text-muted-foreground">
                      {p.description}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Field>

          <Field label="Message template" hint="Read-only preview">
            <pre className="whitespace-pre-wrap rounded-lg border border-border bg-secondary/40 p-3 font-mono text-sm">
              {status.template || "No template reported by the server."}
            </pre>
            <p className="mt-1.5 text-xs text-muted-foreground">
              This template is set on the server and shown here read-only. It cannot be edited
              from this page.
            </p>
          </Field>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={sendTest}
              disabled={testing || !configured}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50"
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send test
            </button>
            {!configured && (
              <span className="text-xs text-muted-foreground">
                Test send unlocks once both values are configured in Vercel.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatusRow({
  label,
  configured,
  hint,
}: {
  label: string;
  configured: boolean;
  hint: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{label}</p>
        <p className="truncate text-xs text-muted-foreground">{hint}</p>
      </div>
      <span
        className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
          configured
            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
            : "bg-secondary text-muted-foreground"
        }`}
      >
        {configured ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
        {configured ? "Configured" : "Not configured"}
      </span>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label className="text-sm font-semibold">{label}</label>
        {hint && <span className="text-right text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
