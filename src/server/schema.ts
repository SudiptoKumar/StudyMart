import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// Better Auth tables. Column names in the database are snake_case.
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const money = (name: string) => numeric(name, { precision: 12, scale: 2 });

export const products = pgTable(
  "products",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    productCode: text("product_code").unique(),
    title: text("title").notNull(),
    tagline: text("tagline"),
    description: text("description"),
    category: text("category").notNull(),
    tags: text("tags").array(),
    price: money("price").notNull().default("0"),
    originalPrice: money("original_price"),
    currency: text("currency").notNull().default("BDT"),
    format: text("format"),
    deliveryType: text("delivery_type").notNull().default("download"),
    status: text("status").notNull().default("draft"),
    featured: boolean("featured").notNull().default(false),
    imageKey: text("image_key"),
    fileKey: text("file_key"),
    fileName: text("file_name"),
    fileSize: integer("file_size"),
    previewKey: text("preview_key"),
    previewType: text("preview_type"),
    rating: numeric("rating", { precision: 3, scale: 2 }).notNull().default("0"),
    salesCount: integer("sales_count").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_status_created_idx").on(t.status, t.createdAt),
    check("products_status_check", sql`${t.status} in ('draft','published')`),
    check("products_delivery_check", sql`${t.deliveryType} in ('download','stream')`),
    check("products_price_check", sql`${t.price} >= 0`),
  ],
);

export const bundles = pgTable(
  "bundles",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description"),
    imageKey: text("image_key"),
    price: money("price").notNull().default("0"),
    originalPrice: money("original_price"),
    status: text("status").notNull().default("draft"),
    featured: boolean("featured").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("bundles_status_created_idx").on(t.status, t.createdAt),
    check("bundles_status_check", sql`${t.status} in ('draft','published')`),
  ],
);

export const bundleItems = pgTable(
  "bundle_items",
  {
    bundleId: uuid("bundle_id")
      .notNull()
      .references(() => bundles.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("bundle_items_unique").on(t.bundleId, t.productId),
    index("bundle_items_bundle_position_idx").on(t.bundleId, t.position),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    orderNumber: text("order_number").notNull().unique(),
    status: text("status").notNull().default("completed"),
    deliveryStatus: text("delivery_status").notNull().default("pending"),
    paymentMethod: text("payment_method"),
    couponCode: text("coupon_code"),
    discountAmount: money("discount_amount").notNull().default("0"),
    totalAmount: money("total_amount").notNull().default("0"),
    customerName: text("customer_name"),
    customerEmail: text("customer_email"),
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("orders_user_hidden_idx").on(t.userId, t.hiddenAt),
    index("orders_created_idx").on(t.createdAt),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    productSlug: text("product_slug").notNull(),
    productTitle: text("product_title").notNull(),
    productImageKey: text("product_image_key"),
    productFormat: text("product_format"),
    productCode: text("product_code"),
    quantity: integer("quantity").notNull().default(1),
    unitPrice: money("unit_price").notNull().default("0"),
    downloadToken: text("download_token").unique(),
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("order_items_user_idx").on(t.userId),
    index("order_items_order_idx").on(t.orderId),
    index("order_items_user_slug_idx").on(t.userId, t.productSlug),
    check("order_items_quantity_check", sql`${t.quantity} > 0`),
  ],
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("cart_items_unique").on(t.userId, t.productId),
    check("cart_items_quantity_check", sql`${t.quantity} between 1 and 99`),
  ],
);

export const wishlists = pgTable(
  "wishlists",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("wishlists_unique").on(t.userId, t.productId)],
);

export const priceAlerts = pgTable(
  "price_alerts",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    targetPrice: money("target_price"),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("price_alerts_unique").on(t.userId, t.productId),
    index("price_alerts_product_idx").on(t.productId),
  ],
);

export const productRatings = pgTable(
  "product_ratings",
  {
    id: id(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    rating: smallint("rating").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("product_ratings_unique").on(t.productId, t.userId),
    index("product_ratings_product_idx").on(t.productId),
    check("product_ratings_rating_check", sql`${t.rating} between 1 and 5`),
  ],
);

export const productComments = pgTable(
  "product_comments",
  {
    id: id(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("product_comments_product_created_idx").on(t.productId, t.createdAt),
    check("product_comments_body_check", sql`char_length(${t.body}) between 1 and 2000`),
  ],
);

export const coupons = pgTable("coupons", {
  id: id(),
  code: text("code").notNull().unique(),
  description: text("description"),
  discountType: text("discount_type").notNull().default("percent"),
  discountValue: money("discount_value").notNull().default("0"),
  minAmount: money("min_amount"),
  maxUses: integer("max_uses"),
  usedCount: integer("used_count").notNull().default(0),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const promotions = pgTable("promotions", {
  id: id(),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  imageKey: text("image_key"),
  ctaLabel: text("cta_label"),
  ctaUrl: text("cta_url"),
  position: integer("position").notNull().default(0),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const heroBanners = pgTable(
  "hero_banners",
  {
    id: id(),
    heading: text("heading").notNull(),
    subheading: text("subheading").notNull().default(""),
    buttonLabel: text("button_label").notNull().default("Shop now"),
    buttonLink: text("button_link").notNull().default("/shop"),
    imageKey: text("image_key"),
    imageOnly: boolean("image_only").notNull().default(false),
    showButton: boolean("show_button").notNull().default(true),
    backgroundColor: text("background_color"),
    gradientFrom: text("gradient_from").notNull().default("#3D5FEF"),
    gradientTo: text("gradient_to").notNull().default("#141A3D"),
    textColor: text("text_color").notNull().default("#ffffff"),
    position: integer("position").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("hero_banners_position_idx").on(t.position)],
);

export const notificationQueue = pgTable(
  "notification_queue",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull().default({}),
    readAt: timestamp("read_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notification_queue_user_read_idx").on(t.userId, t.readAt)],
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: id(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    metadata: jsonb("metadata"),
    createdAt: createdAt(),
  },
  (t) => [index("activity_logs_created_idx").on(t.createdAt)],
);

// Small key value store for non secret site settings such as banner interval.
// Secrets such as Telegram token never live here, they are env vars only.
export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull().default({}),
  updatedAt: updatedAt(),
});

export const schema = {
  user,
  session,
  account,
  verification,
  products,
  bundles,
  bundleItems,
  orders,
  orderItems,
  cartItems,
  wishlists,
  priceAlerts,
  productRatings,
  productComments,
  coupons,
  promotions,
  heroBanners,
  notificationQueue,
  activityLogs,
  siteSettings,
};
