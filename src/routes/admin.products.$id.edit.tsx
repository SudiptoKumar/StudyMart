import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { callApi } from "@/lib/api";
import { ProductForm, ProductFormValues } from "@/components/admin/product-form";
import { toast } from "sonner";

export const Route = createFileRoute("/admin/products/$id/edit")({
  component: EditProduct,
});

function EditProduct() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [initial, setInitial] = useState<ProductFormValues | null>(null);

  useEffect(() => {
    (async () => {
      let data: Record<string, unknown> | null = null;
      try {
        data = await callApi<Record<string, unknown> | null>("admin.products.get", { id });
      } catch {
        data = null;
      }
      if (!data) {
        toast.error("Product not found");
        navigate({ to: "/admin/products" });
        return;
      }
      const row = data as {
        id: string;
        slug: string;
        title: string;
        tagline: string | null;
        description: string | null;
        category: string;
        price: number | string;
        original_price: number | string | null;
        status: string;
        featured: boolean;
        delivery_type: string;
        format: string | null;
        image_url: string | null;
        file_url: string | null;
        file_name?: string | null;
        file_size?: number | string | null;
        preview_url?: string | null;
        preview_type?: string | null;
        tags?: string[] | null;
        product_code?: string | null;
        currency?: string | null;
      };
      setInitial({
        id: row.id,
        slug: row.slug,
        title: row.title,
        tagline: row.tagline ?? "",
        description: row.description ?? "",
        category: row.category,
        price: Number(row.price ?? 0),
        original_price: row.original_price ? Number(row.original_price) : null,
        status: (row.status === "published" ? "published" : "draft") as "draft" | "published",
        featured: !!row.featured,
        delivery_type: (row.delivery_type === "stream" ? "stream" : "download") as "download" | "stream",
        format: row.format ?? "",
        image_url: row.image_url,
        file_url: row.file_url,
        file_name: row.file_name ?? (row.file_url ? row.file_url.split("/").pop() ?? null : null),
        file_size: row.file_size != null ? Number(row.file_size) : null,
        preview_url: row.preview_url ?? null,
        preview_type: (() => {
          const pt = row.preview_type;
          return pt === "pdf" || pt === "image" || pt === "video" ? pt : null;
        })(),
        tags: row.tags ?? [],
        product_code: row.product_code ?? null,
        currency: row.currency ?? null,
      });
    })();
  }, [id, navigate]);

  if (!initial) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return <ProductForm initial={initial} />;
}
