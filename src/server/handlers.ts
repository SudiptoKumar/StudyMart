import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "./db";
import {
  activityLogs,
  bundleItems,
  bundles,
  cartItems,
  coupons,
  heroBanners,
  notificationQueue,
  orderItems,
  orders,
  priceAlerts,
  productComments,
  productRatings,
  products,
  promotions,
  siteSettings,
  user as userTable,
  wishlists,
} from "./schema";
import { getSessionUser, requireAdmin, requireUser, type SessionUser } from "./auth";
import {
  FILES_BUCKET,
  IMAGES_BUCKET,
  deleteObject,
  imageKeyFromValue,
  isStorageConfigured,
  presignDownload,
  presignUpload,
  publicImageUrl,
} from "./storage";
import {
  canDownloadProduct,
  canRateProduct,
  canReadOrder,
  checkoutBlocker,
  computeCouponDiscount,
  orderTotal,
} from "./logic";
import { notifyOrder, sendTelegramText, telegramConfigured } from "./telegram";
import { DEFAULT_TEMPLATE, PLACEHOLDERS } from "@/lib/telegram";

type Payload = Record<string, unknown>;

function str(payload: Payload, key: string) {
  const value = payload[key];
  return typeof value === "string" ? value : "";
}
function num(value: unknown) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}
function iso(value: Date | string | null | undefined) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
function moneyString(value: unknown) {
  return num(value).toFixed(2);
}

type ProductRow = typeof products.$inferSelect;
type BundleRow = typeof bundles.$inferSelect;

export function productOut(row: ProductRow, includeFile = false) {
  return {
    id: row.id,
    slug: row.slug,
    product_code: row.productCode,
    title: row.title,
    tagline: row.tagline,
    description: row.description,
    category: row.category,
    tags: row.tags,
    price: num(row.price),
    original_price: row.originalPrice == null ? null : num(row.originalPrice),
    currency: row.currency,
    format: row.format,
    delivery_type: row.deliveryType,
    status: row.status,
    featured: row.featured,
    image_url: publicImageUrl(row.imageKey),
    image_key: row.imageKey,
    file_url: includeFile ? row.fileKey : null,
    file_key: includeFile ? row.fileKey : null,
    file_name: row.fileName,
    file_size: row.fileSize,
    preview_url: row.previewKey,
    preview_key: row.previewKey,
    preview_type: row.previewType,
    rating: num(row.rating),
    sales_count: row.salesCount,
    created_at: iso(row.createdAt),
    updated_at: iso(row.updatedAt),
  };
}

function bundleOut(row: BundleRow) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    image_url: publicImageUrl(row.imageKey),
    image_key: row.imageKey,
    price: num(row.price),
    original_price: row.originalPrice == null ? null : num(row.originalPrice),
    status: row.status,
    featured: row.featured,
    created_at: iso(row.createdAt),
    updated_at: iso(row.updatedAt),
  };
}

function bannerOut(row: typeof heroBanners.$inferSelect) {
  return {
    id: row.id,
    heading: row.heading,
    subheading: row.subheading,
    button_label: row.buttonLabel,
    button_link: row.buttonLink,
    gradient_from: row.gradientFrom,
    gradient_to: row.gradientTo,
    image_url: publicImageUrl(row.imageKey),
    image_key: row.imageKey,
    position: row.position,
    active: row.active,
    image_only: row.imageOnly,
    show_button: row.showButton,
    text_color: row.textColor,
    background_color: row.backgroundColor,
    created_at: iso(row.createdAt),
    updated_at: iso(row.updatedAt),
  };
}

function promoOut(row: typeof promotions.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    cta_label: row.ctaLabel,
    cta_url: row.ctaUrl,
    image_url: publicImageUrl(row.imageKey),
    image_key: row.imageKey,
    active: row.active,
    starts_at: iso(row.startsAt),
    ends_at: iso(row.endsAt),
    position: row.position,
    created_at: iso(row.createdAt),
    updated_at: iso(row.updatedAt),
  };
}

function couponOut(row: typeof coupons.$inferSelect) {
  return {
    id: row.id,
    code: row.code,
    description: row.description,
    discount_type: row.discountType,
    discount_value: num(row.discountValue),
    min_amount: row.minAmount == null ? null : num(row.minAmount),
    max_uses: row.maxUses,
    used_count: row.usedCount,
    starts_at: iso(row.startsAt),
    expires_at: iso(row.expiresAt),
    active: row.active,
    created_at: iso(row.createdAt),
    updated_at: iso(row.updatedAt),
  };
}

function orderOut(row: typeof orders.$inferSelect) {
  return {
    id: row.id,
    user_id: row.userId,
    order_number: row.orderNumber,
    status: row.status,
    delivery_status: row.deliveryStatus,
    payment_method: row.paymentMethod,
    coupon_code: row.couponCode,
    discount_amount: num(row.discountAmount),
    total_amount: num(row.totalAmount),
    customer_name: row.customerName,
    customer_email: row.customerEmail,
    hidden_at: iso(row.hiddenAt),
    created_at: iso(row.createdAt),
    updated_at: iso(row.updatedAt),
  };
}

function orderItemOut(row: typeof orderItems.$inferSelect) {
  return {
    id: row.id,
    order_id: row.orderId,
    user_id: row.userId,
    product_id: row.productId,
    product_slug: row.productSlug,
    product_title: row.productTitle,
    product_image: publicImageUrl(row.productImageKey),
    product_format: row.productFormat,
    product_code: row.productCode,
    quantity: row.quantity,
    unit_price: num(row.unitPrice),
    hidden_at: iso(row.hiddenAt),
    created_at: iso(row.createdAt),
  };
}

async function logActivity(
  actor: SessionUser | null,
  action: string,
  entityType?: string | null,
  entityId?: string | null,
  metadata?: Record<string, unknown> | null,
) {
  try {
    await getDb().insert(activityLogs).values({
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      action,
      entityType: entityType ?? null,
      entityId: entityId ?? null,
      metadata: metadata ?? null,
    });
  } catch {
    // Activity logging must never break the main action.
  }
}

async function purchasedSlugs(userId: string) {
  const rows = await getDb()
    .select({ slug: orderItems.productSlug })
    .from(orderItems)
    .where(eq(orderItems.userId, userId));
  return rows.map((row) => row.slug);
}

export async function handleApi(action: string, payload: Payload, headers: Headers) {
  // Honest empty state before infra is configured, so the storefront shell boots.
  if (!isDatabaseConfigured()) {
    if (action === "products.list" || action === "bundles.list" || action === "search.products" || action === "recommendations.list") return [];
    if (action === "banners.feed") return { banners: [], promos: [], coupons: [], intervalSeconds: 5 };
    if (action === "banners.interval") return { intervalSeconds: 5 };
    if (action === "products.bySlug" || action === "bundles.bySlug" || action === "orders.byId") return null;
    if (action === "comments.list" || action === "notifications.list" || action === "orders.mine" || action === "alerts.list") return [];
    if (action === "ratings.summary") return { average: 0, count: 0, distribution: [0, 0, 0, 0, 0], myRating: null, canRate: false };
    throw new Error("Database is not configured yet. Set DATABASE_URL in Vercel env vars.");
  }

  const db = getDb();
  const viewer = await getSessionUser(headers);

  switch (action) {
    case "products.list": {
      const rows = await db
        .select()
        .from(products)
        .where(eq(products.status, "published"))
        .orderBy(desc(products.createdAt));
      return rows.map((row) => productOut(row));
    }
    case "products.bySlug": {
      const slug = str(payload, "slug");
      const [row] = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
      if (!row) return null;
      if (row.status !== "published" && viewer?.role !== "admin") return null;
      return productOut(row);
    }
    case "products.bySlugs": {
      const slugs = z.array(z.string()).max(100).parse(payload.slugs ?? []);
      if (!slugs.length) return [];
      const rows = await db
        .select()
        .from(products)
        .where(and(inArray(products.slug, slugs), eq(products.status, "published")));
      return rows.map((row) => productOut(row));
    }
    case "bundles.list": {
      const rows = await db
        .select()
        .from(bundles)
        .where(eq(bundles.status, "published"))
        .orderBy(desc(bundles.createdAt));
      return rows.map(bundleOut);
    }
    case "bundles.bySlug": {
      const slug = str(payload, "slug");
      const [bundle] = await db.select().from(bundles).where(eq(bundles.slug, slug)).limit(1);
      if (!bundle) return null;
      if (bundle.status !== "published" && viewer?.role !== "admin") return null;
      const items = await db
        .select({ product: products })
        .from(bundleItems)
        .innerJoin(products, eq(bundleItems.productId, products.id))
        .where(eq(bundleItems.bundleId, bundle.id))
        .orderBy(asc(bundleItems.position));
      return {
        bundle: bundleOut(bundle),
        items: items
          .filter((item) => item.product.status === "published" || viewer?.role === "admin")
          .map((item) => productOut(item.product)),
      };
    }
    case "banners.feed": {
      const [bannerRows, promoRows, couponRows, settingRows] = await Promise.all([
        db.select().from(heroBanners).where(eq(heroBanners.active, true)).orderBy(asc(heroBanners.position)),
        db.select().from(promotions).where(eq(promotions.active, true)).orderBy(asc(promotions.position)),
        db.select().from(coupons).where(eq(coupons.active, true)).orderBy(desc(coupons.createdAt)),
        db.select().from(siteSettings).where(eq(siteSettings.key, "hero_banner_settings")).limit(1),
      ]);
      const value = settingRows[0]?.value as { interval_seconds?: number } | undefined;
      return {
        banners: bannerRows.map(bannerOut),
        promos: promoRows.map(promoOut),
        coupons: couponRows.map(couponOut),
        intervalSeconds:
          typeof value?.interval_seconds === "number" && value.interval_seconds > 0
            ? value.interval_seconds
            : 5,
      };
    }
    case "search.products": {
      const q = str(payload, "q").trim().slice(0, 100);
      if (!q) return [];
      const pattern = `%${q.replace(/[%_]/g, "")}%`;
      const rows = await db
        .select()
        .from(products)
        .where(
          and(
            eq(products.status, "published"),
            or(
              ilike(products.title, pattern),
              ilike(products.tagline, pattern),
              ilike(products.category, pattern),
              ilike(products.description, pattern),
            ),
          ),
        )
        .limit(24);
      return rows.map((row) => productOut(row));
    }
    case "recommendations.list": {
      const recentSlugs = z.array(z.string()).max(50).parse(payload.recentSlugs ?? []);
      const limit = Math.min(24, Math.max(1, num(payload.limit) || 4));
      const seen = new Set(recentSlugs);
      const scores = new Map<string, number>();
      const addScore = (category: string, points: number) =>
        scores.set(category, (scores.get(category) ?? 0) + points);
      if (recentSlugs.length) {
        const viewed = await db
          .select({ slug: products.slug, category: products.category })
          .from(products)
          .where(inArray(products.slug, recentSlugs));
        viewed.forEach((row) => addScore(row.category, 2));
      }
      if (viewer) {
        const [wish, owned] = await Promise.all([
          db
            .select({ slug: products.slug, category: products.category })
            .from(wishlists)
            .innerJoin(products, eq(wishlists.productId, products.id))
            .where(eq(wishlists.userId, viewer.id)),
          db
            .select({ slug: orderItems.productSlug })
            .from(orderItems)
            .where(eq(orderItems.userId, viewer.id)),
        ]);
        wish.forEach((row) => {
          seen.add(row.slug);
          addScore(row.category, 3);
        });
        const ownedSlugs = owned.map((row) => row.slug);
        ownedSlugs.forEach((slug) => seen.add(slug));
        if (ownedSlugs.length) {
          const ownedRows = await db
            .select({ category: products.category })
            .from(products)
            .where(inArray(products.slug, ownedSlugs));
          ownedRows.forEach((row) => addScore(row.category, 4));
        }
      }
      const topCats = [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);
      const rows = await db
        .select()
        .from(products)
        .where(
          topCats.length
            ? and(eq(products.status, "published"), inArray(products.category, topCats))
            : eq(products.status, "published"),
        )
        .orderBy(desc(products.rating), desc(products.salesCount))
        .limit(limit * 3);
      let result = rows.filter((row) => !seen.has(row.slug)).slice(0, limit);
      if (result.length < 2) {
        const fallback = await db
          .select()
          .from(products)
          .where(eq(products.status, "published"))
          .orderBy(desc(products.salesCount))
          .limit(limit);
        result = fallback.filter((row) => !seen.has(row.slug)).slice(0, limit);
      }
      return result.map((row) => productOut(row));
    }
    case "comments.list": {
      const productId = str(payload, "productId");
      const rows = await db
        .select({
          id: productComments.id,
          body: productComments.body,
          createdAt: productComments.createdAt,
          userId: productComments.userId,
          authorName: userTable.name,
          authorImage: userTable.image,
        })
        .from(productComments)
        .innerJoin(userTable, eq(productComments.userId, userTable.id))
        .where(eq(productComments.productId, productId))
        .orderBy(desc(productComments.createdAt))
        .limit(100);
      return rows.map((row) => ({
        id: row.id,
        body: row.body,
        created_at: iso(row.createdAt),
        user_id: row.userId,
        author_name: row.authorName,
        author_image: row.authorImage,
      }));
    }
    case "comments.create": {
      const sessionUser = await requireUser(headers);
      const productId = str(payload, "productId");
      const body = z.string().trim().min(1).max(2000).parse(payload.body);
      const [product] = await db
        .select({ id: products.id, status: products.status })
        .from(products)
        .where(eq(products.id, productId))
        .limit(1);
      if (!product || product.status !== "published") throw new Error("Product not found.");
      const [row] = await db
        .insert(productComments)
        .values({ productId, userId: sessionUser.id, body })
        .returning();
      return {
        id: row.id,
        body: row.body,
        created_at: iso(row.createdAt),
        user_id: row.userId,
        author_name: sessionUser.name,
        author_image: sessionUser.image,
      };
    }
    case "comments.delete": {
      const sessionUser = await requireUser(headers);
      const id = str(payload, "id");
      const [row] = await db
        .select()
        .from(productComments)
        .where(eq(productComments.id, id))
        .limit(1);
      if (!row) return { ok: true };
      if (row.userId !== sessionUser.id && sessionUser.role !== "admin") {
        throw new Error("You can only delete your own comment.");
      }
      await db.delete(productComments).where(eq(productComments.id, id));
      return { ok: true };
    }
    case "ratings.summary": {
      const productId = str(payload, "productId");
      const rows = await db
        .select({ rating: productRatings.rating, userId: productRatings.userId })
        .from(productRatings)
        .where(eq(productRatings.productId, productId));
      const distribution = [0, 0, 0, 0, 0];
      rows.forEach((row) => {
        if (row.rating >= 1 && row.rating <= 5) distribution[row.rating - 1] += 1;
      });
      const average = rows.length
        ? Math.round((rows.reduce((sum, row) => sum + row.rating, 0) / rows.length) * 10) / 10
        : 0;
      let myRating: number | null = null;
      let canRate = false;
      if (viewer) {
        myRating = rows.find((row) => row.userId === viewer.id)?.rating ?? null;
        const [product] = await db
          .select({ slug: products.slug })
          .from(products)
          .where(eq(products.id, productId))
          .limit(1);
        if (product) canRate = canRateProduct(await purchasedSlugs(viewer.id), product.slug);
      }
      return { average, count: rows.length, distribution, myRating, canRate };
    }
    case "ratings.set": {
      const sessionUser = await requireUser(headers);
      const productId = str(payload, "productId");
      const rating = z.number().int().min(1).max(5).parse(payload.rating);
      const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
      if (!product) throw new Error("Product not found.");
      if (!canRateProduct(await purchasedSlugs(sessionUser.id), product.slug)) {
        throw new Error("Only buyers can rate this product.");
      }
      await db.transaction(async (tx) => {
        await tx
          .insert(productRatings)
          .values({ productId, userId: sessionUser.id, rating })
          .onConflictDoUpdate({
            target: [productRatings.productId, productRatings.userId],
            set: { rating, updatedAt: new Date() },
          });
        const [agg] = await tx
          .select({ average: sql<string>`coalesce(avg(${productRatings.rating}), 0)` })
          .from(productRatings)
          .where(eq(productRatings.productId, productId));
        await tx
          .update(products)
          .set({ rating: Number(agg?.average ?? 0).toFixed(2), updatedAt: new Date() })
          .where(eq(products.id, productId));
      });
      return handleApi("ratings.summary", { productId }, headers);
    }
    case "cart.list": {
      const sessionUser = await requireUser(headers);
      const rows = await db
        .select({ slug: products.slug, qty: cartItems.quantity })
        .from(cartItems)
        .innerJoin(products, eq(cartItems.productId, products.id))
        .where(eq(cartItems.userId, sessionUser.id));
      return rows;
    }
    case "cart.upsert": {
      const sessionUser = await requireUser(headers);
      const slug = str(payload, "slug");
      const qty = Math.min(99, Math.max(1, Math.trunc(num(payload.qty) || 1)));
      const [product] = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.slug, slug))
        .limit(1);
      if (!product) throw new Error("Product not found.");
      await db
        .insert(cartItems)
        .values({ userId: sessionUser.id, productId: product.id, quantity: qty })
        .onConflictDoUpdate({
          target: [cartItems.userId, cartItems.productId],
          set: { quantity: qty, updatedAt: new Date() },
        });
      return { ok: true };
    }
    case "cart.remove": {
      const sessionUser = await requireUser(headers);
      const slug = str(payload, "slug");
      const [product] = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.slug, slug))
        .limit(1);
      if (product) {
        await db
          .delete(cartItems)
          .where(and(eq(cartItems.userId, sessionUser.id), eq(cartItems.productId, product.id)));
      }
      return { ok: true };
    }
    case "cart.clear": {
      const sessionUser = await requireUser(headers);
      await db.delete(cartItems).where(eq(cartItems.userId, sessionUser.id));
      return { ok: true };
    }
    case "cart.replace": {
      const sessionUser = await requireUser(headers);
      const items = z
        .array(z.object({ slug: z.string().min(1), qty: z.number().int().min(1).max(99) }))
        .max(50)
        .parse(payload.items ?? []);
      await db.transaction(async (tx) => {
        await tx.delete(cartItems).where(eq(cartItems.userId, sessionUser.id));
        for (const item of items) {
          const [product] = await tx
            .select({ id: products.id })
            .from(products)
            .where(eq(products.slug, item.slug))
            .limit(1);
          if (!product) continue;
          await tx
            .insert(cartItems)
            .values({ userId: sessionUser.id, productId: product.id, quantity: item.qty })
            .onConflictDoUpdate({
              target: [cartItems.userId, cartItems.productId],
              set: { quantity: item.qty, updatedAt: new Date() },
            });
        }
      });
      return { ok: true };
    }
    case "wishlist.state": {
      const sessionUser = await requireUser(headers);
      const productId = str(payload, "productId");
      const [row] = await db
        .select({ id: wishlists.id })
        .from(wishlists)
        .where(and(eq(wishlists.userId, sessionUser.id), eq(wishlists.productId, productId)))
        .limit(1);
      return { inWishlist: Boolean(row) };
    }
    case "wishlist.toggle": {
      const sessionUser = await requireUser(headers);
      const productId = str(payload, "productId");
      const [row] = await db
        .select({ id: wishlists.id })
        .from(wishlists)
        .where(and(eq(wishlists.userId, sessionUser.id), eq(wishlists.productId, productId)))
        .limit(1);
      if (row) {
        await db.delete(wishlists).where(eq(wishlists.id, row.id));
        return { inWishlist: false };
      }
      await db.insert(wishlists).values({ userId: sessionUser.id, productId });
      return { inWishlist: true };
    }
    case "alerts.state": {
      const sessionUser = await requireUser(headers);
      const productId = str(payload, "productId");
      const [row] = await db
        .select()
        .from(priceAlerts)
        .where(and(eq(priceAlerts.userId, sessionUser.id), eq(priceAlerts.productId, productId)))
        .limit(1);
      return row
        ? {
            id: row.id,
            product_id: row.productId,
            target_price: row.targetPrice == null ? null : num(row.targetPrice),
            created_at: iso(row.createdAt),
            notified_at: iso(row.notifiedAt),
          }
        : null;
    }
    case "alerts.create": {
      const sessionUser = await requireUser(headers);
      const productId = str(payload, "productId");
      const targetPrice =
        payload.targetPrice == null ? null : moneyString(payload.targetPrice);
      const [row] = await db
        .insert(priceAlerts)
        .values({ userId: sessionUser.id, productId, targetPrice })
        .onConflictDoUpdate({
          target: [priceAlerts.userId, priceAlerts.productId],
          set: { targetPrice, notifiedAt: null },
        })
        .returning();
      return {
        id: row.id,
        product_id: row.productId,
        target_price: row.targetPrice == null ? null : num(row.targetPrice),
        created_at: iso(row.createdAt),
        notified_at: iso(row.notifiedAt),
      };
    }
    case "alerts.remove": {
      const sessionUser = await requireUser(headers);
      const id = str(payload, "id");
      await db
        .delete(priceAlerts)
        .where(and(eq(priceAlerts.id, id), eq(priceAlerts.userId, sessionUser.id)));
      return { ok: true };
    }
    case "alerts.list": {
      const sessionUser = await requireUser(headers);
      const rows = await db
        .select({ alert: priceAlerts, product: products })
        .from(priceAlerts)
        .innerJoin(products, eq(priceAlerts.productId, products.id))
        .where(eq(priceAlerts.userId, sessionUser.id))
        .orderBy(desc(priceAlerts.createdAt));
      return rows.map(({ alert, product }) => ({
        id: alert.id,
        product_id: alert.productId,
        target_price: alert.targetPrice == null ? null : num(alert.targetPrice),
        created_at: iso(alert.createdAt),
        notified_at: iso(alert.notifiedAt),
        product_title: product.title,
        product_slug: product.slug,
        product_price: num(product.price),
      }));
    }
    case "notifications.list": {
      const sessionUser = await requireUser(headers);
      const rows = await db
        .select()
        .from(notificationQueue)
        .where(eq(notificationQueue.userId, sessionUser.id))
        .orderBy(desc(notificationQueue.createdAt))
        .limit(20);
      return rows.map((row) => ({
        id: row.id,
        type: row.type,
        payload: row.payload,
        read_at: iso(row.readAt),
        created_at: iso(row.createdAt),
      }));
    }
    case "notifications.markAllRead": {
      const sessionUser = await requireUser(headers);
      await db
        .update(notificationQueue)
        .set({ readAt: new Date() })
        .where(
          and(eq(notificationQueue.userId, sessionUser.id), isNull(notificationQueue.readAt)),
        );
      return { ok: true };
    }
    case "orders.mine": {
      const sessionUser = await requireUser(headers);
      const limit = Math.min(100, Math.max(1, num(payload.limit) || 20));
      const rows = await db
        .select()
        .from(orders)
        .where(and(eq(orders.userId, sessionUser.id), isNull(orders.hiddenAt)))
        .orderBy(desc(orders.createdAt))
        .limit(limit);
      return rows.map(orderOut);
    }
    case "orders.hideAll": {
      const sessionUser = await requireUser(headers);
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx
          .update(orders)
          .set({ hiddenAt: now })
          .where(and(eq(orders.userId, sessionUser.id), isNull(orders.hiddenAt)));
        await tx
          .update(orderItems)
          .set({ hiddenAt: now })
          .where(and(eq(orderItems.userId, sessionUser.id), isNull(orderItems.hiddenAt)));
      });
      return { ok: true };
    }
    case "orders.byId": {
      const sessionUser = await requireUser(headers);
      const id = str(payload, "id");
      const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!order || !canReadOrder(sessionUser, order.userId)) return null;
      const items = await db
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, id));
      const slugs = items.map((item) => item.productSlug);
      const productRows = slugs.length
        ? await db.select().from(products).where(inArray(products.slug, slugs))
        : [];
      return {
        order: orderOut(order),
        items: items.map(orderItemOut),
        products: productRows.map((row) => productOut(row)),
      };
    }
    case "library.list": {
      const sessionUser = await requireUser(headers);
      const items = await db
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.userId, sessionUser.id), isNull(orderItems.hiddenAt)))
        .orderBy(desc(orderItems.createdAt));
      const slugs = [...new Set(items.map((item) => item.productSlug))];
      const productRows = slugs.length
        ? await db.select().from(products).where(inArray(products.slug, slugs))
        : [];
      return { items: items.map(orderItemOut), products: productRows.map((row) => productOut(row)) };
    }
    case "coupons.validate": {
      const code = str(payload, "code").trim();
      const subtotal = num(payload.subtotal);
      if (!code) return { ok: false, error: "Invalid coupon code" };
      const [coupon] = await db
        .select()
        .from(coupons)
        .where(ilike(coupons.code, code))
        .limit(1);
      return computeCouponDiscount(
        coupon
          ? {
              code: coupon.code,
              description: coupon.description,
              discountType: coupon.discountType,
              discountValue: num(coupon.discountValue),
              minAmount: coupon.minAmount == null ? null : num(coupon.minAmount),
              maxUses: coupon.maxUses,
              usedCount: coupon.usedCount,
              startsAt: coupon.startsAt,
              expiresAt: coupon.expiresAt,
              active: coupon.active,
            }
          : null,
        subtotal,
      );
    }
    case "orders.create": {
      const sessionUser = await requireUser(headers);
      const parsed = z
        .object({
          items: z
            .array(z.object({ slug: z.string().min(1).max(255), qty: z.number().int().min(1).max(99) }))
            .min(1)
            .max(50),
          couponCode: z.string().trim().min(1).max(64).nullable().optional(),
          paymentMethod: z.enum(["card", "apple", "wallet"]),
          clientMeta: z
            .object({
              user_agent: z.string().max(1000).nullable().optional(),
              language: z.string().max(64).nullable().optional(),
              referrer: z.string().max(2000).nullable().optional(),
              screen: z.string().max(32).nullable().optional(),
            })
            .nullable()
            .optional(),
        })
        .parse(payload);
      const slugs = parsed.items.map((item) => item.slug);
      const productRows = await db.select().from(products).where(inArray(products.slug, slugs));
      const bySlug = new Map(productRows.map((row) => [row.slug, row]));
      const blocker = checkoutBlocker(
        parsed.items.map((item) => {
          const product = bySlug.get(item.slug);
          return {
            slug: item.slug,
            status: product?.status ?? "missing",
            fileKey: product?.fileKey ?? null,
          };
        }),
      );
      if (blocker) return { ok: false, error: blocker };
      const subtotal =
        Math.round(
          parsed.items.reduce(
            (sum, item) => sum + num(bySlug.get(item.slug)?.price) * item.qty,
            0,
          ) * 100,
        ) / 100;
      let discountAmount = 0;
      let couponCode: string | null = null;
      let couponId: string | null = null;
      if (parsed.couponCode) {
        const [coupon] = await db
          .select()
          .from(coupons)
          .where(ilike(coupons.code, parsed.couponCode.trim()))
          .limit(1);
        const result = computeCouponDiscount(
          coupon
            ? {
                code: coupon.code,
                description: coupon.description,
                discountType: coupon.discountType,
                discountValue: num(coupon.discountValue),
                minAmount: coupon.minAmount == null ? null : num(coupon.minAmount),
                maxUses: coupon.maxUses,
                usedCount: coupon.usedCount,
                startsAt: coupon.startsAt,
                expiresAt: coupon.expiresAt,
                active: coupon.active,
              }
            : null,
          subtotal,
        );
        if (!result.ok) return result;
        discountAmount = result.discountAmount;
        couponCode = result.code;
        couponId = coupon?.id ?? null;
      }
      const total = orderTotal(subtotal, discountAmount);
      const orderNumber = `SM-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;
      const order = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(orders)
          .values({
            userId: sessionUser.id,
            orderNumber,
            status: "completed",
            deliveryStatus: "delivered",
            paymentMethod: parsed.paymentMethod,
            couponCode,
            discountAmount: discountAmount.toFixed(2),
            totalAmount: total.toFixed(2),
            customerName: sessionUser.name,
            customerEmail: sessionUser.email,
          })
          .returning();
        for (const item of parsed.items) {
          const product = bySlug.get(item.slug) as ProductRow;
          await tx.insert(orderItems).values({
            orderId: created.id,
            userId: sessionUser.id,
            productId: product.id,
            productSlug: product.slug,
            productTitle: product.title,
            productImageKey: product.imageKey,
            productFormat: product.format,
            productCode: product.productCode,
            quantity: item.qty,
            unitPrice: moneyString(product.price),
            downloadToken: crypto.randomUUID(),
          });
          await tx
            .update(products)
            .set({ salesCount: sql`${products.salesCount} + ${item.qty}`, updatedAt: new Date() })
            .where(eq(products.id, product.id));
        }
        if (couponId) {
          await tx
            .update(coupons)
            .set({ usedCount: sql`${coupons.usedCount} + 1`, updatedAt: new Date() })
            .where(eq(coupons.id, couponId));
        }
        await tx.delete(cartItems).where(eq(cartItems.userId, sessionUser.id));
        return created;
      });
      await logActivity(sessionUser, "created_order", "order", order.id, {
        order_number: order.orderNumber,
        total,
      });
      const notifyResult = await notifyOrder({
        orderNumber: order.orderNumber,
        customerName: sessionUser.name,
        customerEmail: sessionUser.email,
        productTitles: parsed.items.map((item) => bySlug.get(item.slug)?.title ?? item.slug),
        total,
        subtotal,
        discount: discountAmount,
        paymentMethod: parsed.paymentMethod,
        couponCode,
        headers,
        clientMeta: parsed.clientMeta ?? null,
      });
      if (!notifyResult.ok && telegramConfigured()) {
        await logActivity(sessionUser, "telegram_notification_failed", "order", order.id, {
          error: notifyResult.error ?? "unknown",
        });
      }
      return { ok: true, orderId: order.id };
    }
    case "storage.presign": {
      await requireAdmin(headers);
      const kind = z.enum(["image", "file", "preview"]).parse(payload.kind);
      const name = str(payload, "name") || "upload";
      const contentType = str(payload, "contentType") || "application/octet-stream";
      const size = num(payload.size);
      const limits = { image: 10 * 1024 * 1024, preview: 10 * 1024 * 1024, file: 200 * 1024 * 1024 };
      if (size > limits[kind]) throw new Error("File is too large for this upload type.");
      if (kind === "image" && !contentType.startsWith("image/")) {
        throw new Error("Only image files can be uploaded as product images.");
      }
      const safe = name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").slice(0, 80);
      const random = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
      const key =
        kind === "image"
          ? `${random}.${safe.split(".").pop()?.toLowerCase() || "jpg"}`
          : kind === "preview"
            ? `previews/${random}-${safe}`
            : `${random}-${safe}`;
      const bucket = kind === "image" ? IMAGES_BUCKET : FILES_BUCKET;
      const uploadUrl = await presignUpload({ bucket, key, contentType });
      return {
        key,
        uploadUrl,
        publicUrl: kind === "image" ? publicImageUrl(key) : null,
        storageConfigured: isStorageConfigured(),
      };
    }
    case "storage.delete": {
      await requireAdmin(headers);
      const kind = z.enum(["image", "file", "preview"]).parse(payload.kind);
      const key = imageKeyFromValue(str(payload, "key")) || "";
      await deleteObject(kind === "image" ? IMAGES_BUCKET : FILES_BUCKET, key);
      return { ok: true };
    }
    case "storage.previewUrl": {
      const key = str(payload, "key");
      const [product] = await db
        .select({ status: products.status })
        .from(products)
        .where(eq(products.previewKey, key))
        .limit(1);
      if (!product && viewer?.role !== "admin") throw new Error("Preview not found.");
      if (product && product.status !== "published" && viewer?.role !== "admin") {
        throw new Error("Preview not found.");
      }
      const url = await presignDownload({ bucket: FILES_BUCKET, key, inline: true });
      return { url };
    }
    case "storage.downloadUrl":
    case "storage.streamUrl": {
      const sessionUser = await requireUser(headers);
      const slug = str(payload, "slug");
      const [product] = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
      if (!product?.fileKey) throw new Error("No file attached to this product.");
      const owned = await purchasedSlugs(sessionUser.id);
      if (
        sessionUser.role !== "admin" &&
        !canDownloadProduct({
          viewerId: sessionUser.id,
          purchasedSlugs: owned,
          slug,
          fileKey: product.fileKey,
        })
      ) {
        throw new Error("Buy this product first to download it.");
      }
      const filename =
        product.fileName ||
        product.fileKey.split("/").pop()?.replace(/^[^-]+-/, "") ||
        `${slug}-download`;
      const url = await presignDownload({
        bucket: FILES_BUCKET,
        key: product.fileKey,
        downloadName: filename,
        inline: action === "storage.streamUrl",
      });
      return { url, filename };
    }
    case "activity.log": {
      const sessionUser = await requireAdmin(headers);
      const allowed = new Set([
        "created_product",
        "updated_product",
        "created_bundle",
        "updated_bundle",
        "created_banner",
        "updated_banner",
        "deleted_banner",
        "created_coupon",
        "updated_coupon",
        "deleted_coupon",
        "delivered_order",
        "sent_notification",
      ]);
      const activityAction = str(payload, "action");
      if (!allowed.has(activityAction)) throw new Error("Unknown activity action.");
      await logActivity(
        sessionUser,
        activityAction,
        str(payload, "entityType") || null,
        str(payload, "entityId") || null,
        (payload.metadata as Record<string, unknown> | undefined) ?? null,
      );
      return { ok: true };
    }
    case "banners.all": {
      await requireAdmin(headers);
      const rows = await db.select().from(heroBanners).orderBy(asc(heroBanners.position));
      return rows.map(bannerOut);
    }
    case "banners.interval": {
      const [row] = await db
        .select()
        .from(siteSettings)
        .where(eq(siteSettings.key, "hero_banner_settings"))
        .limit(1);
      const value = row?.value as { interval_seconds?: number } | undefined;
      return {
        intervalSeconds:
          typeof value?.interval_seconds === "number" && value.interval_seconds > 0
            ? value.interval_seconds
            : 5,
      };
    }
    case "banners.saveInterval": {
      await requireAdmin(headers);
      const seconds = Math.min(60, Math.max(2, Math.trunc(num(payload.seconds) || 5)));
      await db
        .insert(siteSettings)
        .values({ key: "hero_banner_settings", value: { interval_seconds: seconds } })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: { interval_seconds: seconds }, updatedAt: new Date() },
        });
      return { ok: true };
    }
    case "banners.create":
    case "banners.update": {
      await requireAdmin(headers);
      const input = (payload.input ?? payload.patch ?? {}) as Payload;
      const values = {
        heading: str(input, "heading"),
        subheading: str(input, "subheading"),
        buttonLabel: str(input, "button_label") || "Shop now",
        buttonLink: str(input, "button_link") || "/shop",
        imageKey: imageKeyFromValue(
          typeof input.image_url === "string" ? input.image_url : null,
        ),
        imageOnly: Boolean(input.image_only),
        showButton: input.show_button !== false,
        backgroundColor:
          typeof input.background_color === "string" ? input.background_color : null,
        gradientFrom: str(input, "gradient_from") || "#3D5FEF",
        gradientTo: str(input, "gradient_to") || "#141A3D",
        textColor: str(input, "text_color") || "#ffffff",
        position: Math.trunc(num(input.position)),
        active: input.active !== false,
        updatedAt: new Date(),
      };
      if (action === "banners.create") {
        const [row] = await db.insert(heroBanners).values(values).returning();
        return bannerOut(row);
      }
      const id = str(payload, "id");
      const [row] = await db
        .update(heroBanners)
        .set(values)
        .where(eq(heroBanners.id, id))
        .returning();
      return row ? bannerOut(row) : null;
    }
    case "banners.delete": {
      await requireAdmin(headers);
      await db.delete(heroBanners).where(eq(heroBanners.id, str(payload, "id")));
      return { ok: true };
    }
    case "banners.reorder": {
      await requireAdmin(headers);
      const orderedIds = z.array(z.string()).max(100).parse(payload.orderedIds ?? []);
      await db.transaction(async (tx) => {
        for (const [index, id] of orderedIds.entries()) {
          await tx
            .update(heroBanners)
            .set({ position: index, updatedAt: new Date() })
            .where(eq(heroBanners.id, id));
        }
      });
      return { ok: true };
    }
    case "admin.shellCounts": {
      await requireAdmin(headers);
      const [pending, unread] = await Promise.all([
        db
          .select({ value: count() })
          .from(orders)
          .where(eq(orders.deliveryStatus, "pending")),
        db
          .select({ value: count() })
          .from(notificationQueue)
          .where(isNull(notificationQueue.readAt)),
      ]);
      return {
        pendingOrders: pending[0]?.value ?? 0,
        unreadNotifications: unread[0]?.value ?? 0,
      };
    }
    case "admin.stats": {
      await requireAdmin(headers);
      const [orderRows, productCount, customerCount] = await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select({ value: count() }).from(products),
        db.select({ value: count() }).from(userTable),
      ]);
      return {
        revenue: orderRows.reduce((sum, row) => sum + num(row.totalAmount), 0),
        orders: orderRows.length,
        customers: customerCount[0]?.value ?? 0,
        products: productCount[0]?.value ?? 0,
        recentOrders: orderRows.slice(0, 8).map(orderOut),
      };
    }
    case "admin.search": {
      await requireAdmin(headers);
      const q = str(payload, "q").trim().slice(0, 100);
      if (!q) return { products: [], bundles: [], orders: [], customers: [] };
      const pattern = `%${q.replace(/[%_]/g, "")}%`;
      const [productRows, bundleRows, orderRows, customerRows] = await Promise.all([
        db
          .select({ id: products.id, title: products.title, slug: products.slug })
          .from(products)
          .where(or(ilike(products.title, pattern), ilike(products.slug, pattern)))
          .limit(8),
        db
          .select({ id: bundles.id, title: bundles.title, slug: bundles.slug })
          .from(bundles)
          .where(or(ilike(bundles.title, pattern), ilike(bundles.slug, pattern)))
          .limit(8),
        db
          .select({
            id: orders.id,
            order_number: orders.orderNumber,
            customer_email: orders.customerEmail,
          })
          .from(orders)
          .where(
            or(ilike(orders.orderNumber, pattern), ilike(orders.customerEmail, pattern)),
          )
          .limit(8),
        db
          .select({ id: userTable.id, name: userTable.name, email: userTable.email })
          .from(userTable)
          .where(or(ilike(userTable.name, pattern), ilike(userTable.email, pattern)))
          .limit(8),
      ]);
      return {
        products: productRows,
        bundles: bundleRows,
        orders: orderRows,
        customers: customerRows,
      };
    }
    case "admin.activity":
    case "admin.logs.list": {
      await requireAdmin(headers);
      const limit = Math.min(200, Math.max(1, num(payload.limit) || 50));
      const rows = await db
        .select()
        .from(activityLogs)
        .orderBy(desc(activityLogs.createdAt))
        .limit(limit);
      return rows.map((row) => ({
        id: row.id,
        action: row.action,
        entity_type: row.entityType,
        entity_id: row.entityId,
        actor_id: row.actorId,
        actor_email: row.actorEmail,
        metadata: row.metadata,
        created_at: iso(row.createdAt),
      }));
    }
    case "admin.products.list": {
      await requireAdmin(headers);
      const rows = await db.select().from(products).orderBy(desc(products.createdAt));
      return rows.map((row) => productOut(row));
    }
    case "admin.products.get": {
      await requireAdmin(headers);
      const [row] = await db
        .select()
        .from(products)
        .where(eq(products.id, str(payload, "id")))
        .limit(1);
      return row ? productOut(row, true) : null;
    }
    case "admin.products.create":
    case "admin.products.update": {
      const admin = await requireAdmin(headers);
      const values = (payload.values ?? {}) as Payload;
      const productValues = {
        slug: str(values, "slug"),
        productCode: str(values, "product_code") || null,
        title: str(values, "title"),
        tagline: str(values, "tagline") || null,
        description: str(values, "description") || null,
        category: str(values, "category") || "Notes",
        tags: Array.isArray(values.tags) ? (values.tags as string[]) : null,
        price: moneyString(values.price),
        originalPrice:
          values.original_price == null ? null : moneyString(values.original_price),
        currency: str(values, "currency") || "BDT",
        format: str(values, "format") || null,
        deliveryType: str(values, "delivery_type") === "stream" ? "stream" : "download",
        status: str(values, "status") === "published" ? "published" : "draft",
        featured: Boolean(values.featured),
        imageKey: imageKeyFromValue(
          typeof values.image_url === "string" ? values.image_url : null,
        ),
        fileKey: typeof values.file_url === "string" && values.file_url ? values.file_url : null,
        fileName: str(values, "file_name") || null,
        fileSize: values.file_size == null ? null : Math.trunc(num(values.file_size)),
        previewKey:
          typeof values.preview_url === "string" && values.preview_url
            ? values.preview_url
            : null,
        previewType: str(values, "preview_type") || null,
        updatedAt: new Date(),
      };
      if (!productValues.slug || !productValues.title) {
        throw new Error("Product slug and title are required.");
      }
      if (action === "admin.products.create") {
        const [row] = await db.insert(products).values(productValues).returning();
        await logActivity(admin, "created_product", "product", row.id, { slug: row.slug });
        return { id: row.id, product: productOut(row, true) };
      }
      const id = str(payload, "id");
      const [before] = await db.select().from(products).where(eq(products.id, id)).limit(1);
      if (!before) throw new Error("Product not found.");
      const [row] = await db
        .update(products)
        .set(productValues)
        .where(eq(products.id, id))
        .returning();
      const oldPrice = num(before.price);
      const newPrice = num(row.price);
      if (newPrice < oldPrice) {
        const alerts = await db
          .select()
          .from(priceAlerts)
          .where(eq(priceAlerts.productId, id));
        for (const alert of alerts) {
          if (alert.targetPrice != null && newPrice > num(alert.targetPrice)) continue;
          await db.insert(notificationQueue).values({
            userId: alert.userId,
            type: "price_drop",
            payload: {
              product_slug: row.slug,
              product_title: row.title,
              product_image: publicImageUrl(row.imageKey),
              old_price: oldPrice,
              new_price: newPrice,
            },
          });
          await db
            .update(priceAlerts)
            .set({ notifiedAt: new Date() })
            .where(eq(priceAlerts.id, alert.id));
        }
      }
      await logActivity(admin, "updated_product", "product", row.id, { slug: row.slug });
      return { id: row.id, product: productOut(row, true) };
    }
    case "admin.products.delete": {
      const admin = await requireAdmin(headers);
      const id = str(payload, "id");
      const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1);
      await db.delete(products).where(eq(products.id, id));
      if (row) {
        await Promise.allSettled([
          row.imageKey && !row.imageKey.startsWith("/")
            ? deleteObject(IMAGES_BUCKET, row.imageKey)
            : Promise.resolve(),
          row.fileKey ? deleteObject(FILES_BUCKET, row.fileKey) : Promise.resolve(),
          row.previewKey ? deleteObject(FILES_BUCKET, row.previewKey) : Promise.resolve(),
        ]);
        await logActivity(admin, "deleted_product", "product", id, { slug: row.slug });
      }
      return { ok: true };
    }
    case "admin.bundles.list": {
      await requireAdmin(headers);
      const rows = await db.select().from(bundles).orderBy(desc(bundles.createdAt));
      return rows.map(bundleOut);
    }
    case "admin.bundles.get": {
      await requireAdmin(headers);
      const id = str(payload, "id");
      const [bundle] = await db.select().from(bundles).where(eq(bundles.id, id)).limit(1);
      if (!bundle) return null;
      const items = await db
        .select({ slug: products.slug })
        .from(bundleItems)
        .innerJoin(products, eq(bundleItems.productId, products.id))
        .where(eq(bundleItems.bundleId, id))
        .orderBy(asc(bundleItems.position));
      return { bundle: bundleOut(bundle), itemSlugs: items.map((item) => item.slug) };
    }
    case "admin.bundles.save": {
      const admin = await requireAdmin(headers);
      const values = (payload.values ?? {}) as Payload;
      const itemSlugs = z.array(z.string()).max(100).parse(payload.itemSlugs ?? []);
      const bundleValues = {
        slug: str(values, "slug"),
        title: str(values, "title"),
        description: str(values, "description") || null,
        imageKey: imageKeyFromValue(
          typeof values.image_url === "string" ? values.image_url : null,
        ),
        price: moneyString(values.price),
        originalPrice:
          values.original_price == null ? null : moneyString(values.original_price),
        status: str(values, "status") === "published" ? "published" : "draft",
        featured: Boolean(values.featured),
        updatedAt: new Date(),
      };
      if (!bundleValues.slug || !bundleValues.title) {
        throw new Error("Bundle slug and title are required.");
      }
      const id = str(payload, "id");
      const savedId = await db.transaction(async (tx) => {
        let bundleId = id;
        if (bundleId) {
          await tx.update(bundles).set(bundleValues).where(eq(bundles.id, bundleId));
        } else {
          const [row] = await tx.insert(bundles).values(bundleValues).returning();
          bundleId = row.id;
        }
        await tx.delete(bundleItems).where(eq(bundleItems.bundleId, bundleId));
        for (const [position, slug] of itemSlugs.entries()) {
          const [product] = await tx
            .select({ id: products.id })
            .from(products)
            .where(eq(products.slug, slug))
            .limit(1);
          if (!product) continue;
          await tx
            .insert(bundleItems)
            .values({ bundleId, productId: product.id, position })
            .onConflictDoNothing();
        }
        return bundleId;
      });
      await logActivity(
        admin,
        id ? "updated_bundle" : "created_bundle",
        "bundle",
        savedId,
        { slug: bundleValues.slug },
      );
      return { id: savedId };
    }
    case "admin.bundles.delete": {
      await requireAdmin(headers);
      await db.delete(bundles).where(eq(bundles.id, str(payload, "id")));
      return { ok: true };
    }
    case "admin.coupons.list": {
      await requireAdmin(headers);
      const rows = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
      return rows.map(couponOut);
    }
    case "admin.coupons.save": {
      await requireAdmin(headers);
      const values = (payload.values ?? {}) as Payload;
      const couponValues = {
        code: str(values, "code").toUpperCase(),
        description: str(values, "description") || null,
        discountType: str(values, "discount_type") === "fixed" ? "fixed" : "percent",
        discountValue: moneyString(values.discount_value),
        minAmount: values.min_amount == null ? null : moneyString(values.min_amount),
        maxUses: values.max_uses == null ? null : Math.trunc(num(values.max_uses)),
        startsAt: values.starts_at ? new Date(String(values.starts_at)) : null,
        expiresAt: values.expires_at ? new Date(String(values.expires_at)) : null,
        active: values.active !== false,
        updatedAt: new Date(),
      };
      const id = str(payload, "id");
      if (id) {
        const [row] = await db
          .update(coupons)
          .set(couponValues)
          .where(eq(coupons.id, id))
          .returning();
        return { id: row.id, coupon: couponOut(row) };
      }
      const [row] = await db.insert(coupons).values(couponValues).returning();
      return { id: row.id, coupon: couponOut(row) };
    }
    case "admin.coupons.delete": {
      await requireAdmin(headers);
      await db.delete(coupons).where(eq(coupons.id, str(payload, "id")));
      return { ok: true };
    }
    case "admin.promos.list": {
      await requireAdmin(headers);
      const rows = await db.select().from(promotions).orderBy(asc(promotions.position));
      return rows.map(promoOut);
    }
    case "admin.promos.save": {
      await requireAdmin(headers);
      const values = (payload.values ?? {}) as Payload;
      const promoValues = {
        title: str(values, "title"),
        subtitle: str(values, "subtitle") || null,
        imageKey: imageKeyFromValue(
          typeof values.image_url === "string" ? values.image_url : null,
        ),
        ctaLabel: str(values, "cta_label") || null,
        ctaUrl: str(values, "cta_url") || null,
        position: Math.trunc(num(values.position)),
        startsAt: values.starts_at ? new Date(String(values.starts_at)) : null,
        endsAt: values.ends_at ? new Date(String(values.ends_at)) : null,
        active: values.active !== false,
        updatedAt: new Date(),
      };
      const id = str(payload, "id");
      if (id) {
        const [row] = await db
          .update(promotions)
          .set(promoValues)
          .where(eq(promotions.id, id))
          .returning();
        return { id: row.id, promo: promoOut(row) };
      }
      const [row] = await db.insert(promotions).values(promoValues).returning();
      return { id: row.id, promo: promoOut(row) };
    }
    case "admin.promos.delete": {
      await requireAdmin(headers);
      await db.delete(promotions).where(eq(promotions.id, str(payload, "id")));
      return { ok: true };
    }
    case "admin.orders.list": {
      await requireAdmin(headers);
      const rows = await db.select().from(orders).orderBy(desc(orders.createdAt));
      return rows.map(orderOut);
    }
    case "admin.orders.updateDelivery": {
      const admin = await requireAdmin(headers);
      const id = str(payload, "id");
      const deliveryStatus =
        str(payload, "deliveryStatus") === "delivered" ? "delivered" : "pending";
      await db
        .update(orders)
        .set({ deliveryStatus, updatedAt: new Date() })
        .where(eq(orders.id, id));
      await logActivity(admin, "delivered_order", "order", id);
      return { ok: true };
    }
    case "admin.customers.list": {
      await requireAdmin(headers);
      const [customerRows, orderRows] = await Promise.all([
        db.select().from(userTable).orderBy(desc(userTable.createdAt)),
        db
          .select({
            user_id: orders.userId,
            total_amount: orders.totalAmount,
            status: orders.status,
          })
          .from(orders),
      ]);
      return {
        customers: customerRows.map((row) => ({
          id: row.id,
          user_id: row.id,
          display_name: row.name,
          name: row.name,
          email: row.email,
          avatar_url: row.image,
          image: row.image,
          role: row.role,
          created_at: iso(row.createdAt),
        })),
        orders: orderRows.map((row) => ({
          user_id: row.user_id,
          total_amount: num(row.total_amount),
          status: row.status,
        })),
      };
    }
    case "admin.notifications.status": {
      await requireAdmin(headers);
      return {
        telegramConfigured: telegramConfigured(),
        chatConfigured: Boolean(process.env.TELEGRAM_CHAT_ID),
        template: DEFAULT_TEMPLATE,
        placeholders: PLACEHOLDERS,
      };
    }
    case "admin.notifications.test": {
      const admin = await requireAdmin(headers);
      const result = await sendTelegramText(
        "StudyMart test notification. Telegram order alerts are configured.",
      );
      await logActivity(admin, "sent_notification", "telegram", null, { ok: result.ok });
      return result;
    }
    default:
      throw new Error(`Unknown action: ${action}`);
  }
}
