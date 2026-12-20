import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { callApi } from "@/lib/api";
import { BundleForm, type BundleFormValues } from "@/components/admin/bundle-form";

export const Route = createFileRoute("/admin/bundles/$id/edit")({
  component: EditBundle,
});

function EditBundle() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [initial, setInitial] = useState<BundleFormValues | null>(null);

  useEffect(() => {
    (async () => {
      let result: {
        bundle: {
          id: string;
          slug: string;
          title: string;
          description: string | null;
          image_url: string | null;
          price: number | string;
          original_price: number | string | null;
          status: string;
          featured: boolean;
        };
        itemSlugs: string[];
      } | null = null;
      try {
        result = await callApi("admin.bundles.get", { id });
      } catch {
        result = null;
      }
      if (!result?.bundle) {
        toast.error("Bundle not found");
        navigate({ to: "/admin/bundles" });
        return;
      }
      const b = result.bundle;
      setInitial({
        id: b.id,
        slug: b.slug,
        title: b.title,
        description: b.description ?? "",
        image_url: b.image_url,
        price: Number(b.price) || 0,
        original_price: b.original_price !== null ? Number(b.original_price) : null,
        status: b.status === "published" ? "published" : "draft",
        featured: !!b.featured,
        item_slugs: result.itemSlugs ?? [],
      });
    })();
  }, [id, navigate]);

  if (!initial) {
    return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  }
  return <BundleForm initial={initial} />;
}
