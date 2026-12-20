import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Search, Users } from "lucide-react";
import { callApi } from "@/lib/api";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/admin/empty-state";
import { formatPrice } from "@/lib/format";

export const Route = createFileRoute("/admin/customers")({
  component: AdminCustomers,
});

type Customer = {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  created_at: string;
  order_count?: number;
  total_spent?: number;
};

function AdminCustomers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const data = await callApi<{
          customers: Customer[];
          orders: { user_id: string; total_amount: number | string; status: string }[];
        }>("admin.customers.list", {});
        const stats: Record<string, { count: number; total: number }> = {};
        (data.orders ?? []).forEach((o) => {
          if (!o.user_id) return;
          if (!stats[o.user_id]) stats[o.user_id] = { count: 0, total: 0 };
          stats[o.user_id].count += 1;
          if (o.status === "completed") stats[o.user_id].total += Number(o.total_amount) || 0;
        });
        setCustomers(
          (data.customers ?? []).map((c) => ({
            ...c,
            order_count: stats[c.id]?.count ?? 0,
            total_spent: stats[c.id]?.total ?? 0,
          })),
        );
      } catch {
        setCustomers([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = customers.filter(
    (c) =>
      !search ||
      (c.name ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (c.email ?? "").toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Customers" subtitle={`${customers.length} total`} />

      <div className="flex h-10 items-center gap-2 rounded-xl border border-border bg-background px-3">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customers…"
          className="flex-1 bg-transparent text-sm outline-none"
        />
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="admin-skeleton h-14 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Users} title="No customers" description="When users sign up, they'll appear here." />
      ) : (
        <>
          {/* Mobile list */}
          <div className="space-y-2 md:hidden">
            {filtered.map((c) => (
              <div key={c.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-sm font-bold uppercase text-brand">
                  {c.image ? (
                    <img src={c.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    (c.name ?? c.email ?? "?")[0]
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{c.name ?? "Anonymous"}</div>
                  {c.email && <div className="truncate text-xs text-muted-foreground">{c.email}</div>}
                  <div className="text-xs text-muted-foreground">
                    {c.order_count} order{c.order_count === 1 ? "" : "s"} · joined {new Date(c.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div className="font-mono text-sm font-semibold">{formatPrice(c.total_spent ?? 0, { decimals: 2 })}</div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="admin-card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th className="text-right">Orders</th>
                    <th className="text-right">Spent</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-xs font-bold uppercase text-brand">
                            {c.image ? (
                              <img src={c.image} alt="" className="h-full w-full object-cover" />
                            ) : (
                              (c.name ?? c.email ?? "?")[0]
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold">{c.name ?? "Anonymous"}</div>
                            <div className="truncate text-xs text-muted-foreground">{c.email ?? "-"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num text-xs">{c.order_count}</td>
                      <td className="num">{formatPrice(c.total_spent ?? 0, { decimals: 2 })}</td>
                      <td className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
