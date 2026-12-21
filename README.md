<div align="center">

<img src=".github/assets/logo.png" alt="StudyMart logo" width="112" height="112" />

# StudyMart

**Digital products for curious minds.**

A single-owner digital product store for students: notes, PDFs, prompts, courses and bundles with cart, checkout, a personal library, price alerts and a protected admin panel, in one mobile-first web app.

[![Live](https://img.shields.io/badge/Live-studymartbd.vercel.app-3D5FEF?style=for-the-badge&logo=vercel&logoColor=white)](https://studymartbd.vercel.app)
[![React](https://img.shields.io/badge/React_19-141A3D?style=for-the-badge&logo=react&logoColor=white)](#tech-stack)
[![TanStack Start](https://img.shields.io/badge/TanStack_Start-141A3D?style=for-the-badge)](#tech-stack)
[![Neon](https://img.shields.io/badge/Neon_Postgres-141A3D?style=for-the-badge)](#tech-stack)

**[Open StudyMart](https://studymartbd.vercel.app)** · [Browse the shop](https://studymartbd.vercel.app/shop)

</div>

## Screenshots

| Desktop | Phone |
| :---: | :---: |
| <img src=".github/assets/screenshot-desktop.png" alt="StudyMart storefront on desktop" width="820" /> | <img src=".github/assets/screenshot-phone.png" alt="StudyMart storefront on phone" width="300" /> |

## Features

### Storefront

- Home with hero banners, categories, featured and trending products, bundle deals and recently viewed items
- Catalogue with category filtering, text search and sorting by newest, price, rating or sales
- Product pages with previews, pricing, specifications, ratings, comments, wishlist and price alerts
- Digital product bundles with calculated item totals and savings
- Guest cart saved on the device, account cart saved to the database
- Checkout with server-validated coupons and server-side price calculation
- Personal library with download and streaming access to purchased files
- In-app notifications and price-drop alerts for signed-in users
- Email/password accounts with session persistence

### Admin panel

The `/admin` area is restricted to the store owner's admin account.

- Dashboard with recent order activity
- Product and bundle management, including images, sellable files and previews
- Hero banner, promotion and coupon management
- Customer and order management with delivery status updates
- Activity logs
- Telegram order-alert status and test sending, token kept in server env vars

## How it works

1. The React app (TanStack Start and Router, built with Vite) renders the storefront and admin panel.
2. Better Auth provides email and password accounts with cookie sessions. Email verification is off at launch, password reset email is sent through Brevo.
3. Neon PostgreSQL stores products, bundles, banners, promotions, ratings, comments, carts, wishlists, alerts, notifications and orders. The schema lives in `src/server/schema.ts` and migrations live in `db/migrations/`.
4. Browser code calls TanStack Start server functions only. The server checks the session and role on every protected action, so the browser never receives the database connection or storage secrets.
5. Orders are priced and coupons are validated on the server. Client-side prices are never trusted, and checkout blocks products that have no file attached.
6. Product images live in the public `product-images` bucket on Neon Object Storage. Sellable files live in the private `product-files` bucket and are delivered to buyers only, through short-lived signed URLs after an ownership check.
7. After an order is created, the server can send a Telegram notification to the owner. A notification failure never blocks the order.

> Note: checkout is a demo checkout. It records the selected payment method and completes the order in-app, and no real payment is taken. No external payment gateway is integrated yet.

## Privacy and safety

- Accounts use Better Auth with httpOnly cookie sessions
- Every protected server action checks the signed-in user, and admin actions check the admin role on the server
- The store owner account is promoted by the `ADMIN_EMAIL` server env var, never by first signup
- Purchased files are private and delivered only to buyers through short-lived signed URLs
- Orders are priced and coupons are validated on the server, never trusting client-side values
- Database, storage, email and Telegram secrets are server-only env vars and are never exposed to the browser

## Tech stack

- **Framework**: React 19, TanStack Start, TanStack Router, Vite 8
- **Styling**: Tailwind CSS 4, shadcn/ui components, Lucide icons
- **Backend**: Better Auth, Neon PostgreSQL with Drizzle ORM, Neon Object Storage
- **Hosting**: Vercel

## Setup

Requirements: Node.js 22 with npm, a Neon project in Singapore with Object Storage buckets `product-images` (public) and `product-files` (private), and a Brevo account for password reset email.

```bash
npm install
npm run dev
```

Database setup, run once per Neon branch as the owner:

```bash
DIRECT_URL=your-owner-connection npm run db:migrate
# then run db/migrations/0001_runtime_role.sql as owner and set the sm_runtime password in Neon
DIRECT_URL=your-owner-connection npm run db:seed
```

Seed products start as draft. For a Preview branch only, `SEED_PUBLISHED=1 npm run db:seed` publishes the seed catalogue for screenshots and journey testing. Never publish seed products in production before real files are attached.

Set these environment variables in Vercel, with separate values for Preview and Production (names only, keep real values out of git):

- `DATABASE_URL`: pooled Neon connection for the restricted `sm_runtime` role
- `BETTER_AUTH_SECRET`: long random auth secret
- `BETTER_AUTH_URL` and `APP_ORIGIN`: the site origin for that environment
- `ADMIN_EMAIL`: store owner email that receives the admin role
- `NEON_STORAGE_ENDPOINT`, `NEON_STORAGE_REGION`, `NEON_STORAGE_ACCESS_KEY_ID`, `NEON_STORAGE_SECRET_ACCESS_KEY`: Neon Object Storage credential
- `BREVO_API_KEY` and `EMAIL_FROM`: password reset email sender
- `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`: optional order notifications
- `DIRECT_URL`: owner connection for migrations and seed only, never set in Vercel app env

Useful commands:

```bash
npm test         # unit tests for authz, coupon, ownership and checkout rules
npm run typecheck
npm run build    # production build
npm run preview  # preview the production build
npm run lint     # ESLint
```

## Project structure

```text
.
├── public/                 # Logo, favicon, app icons, OG image, fonts
├── src/
│   ├── components/         # Storefront, admin and reusable UI components
│   ├── hooks/              # React hooks
│   ├── server/             # Schema, auth, storage and server action handlers
│   ├── lib/                # Auth, products, bundles, cart, storage, Telegram
│   ├── routes/             # TanStack Router pages and server API routes
│   ├── assets/             # Bundled hero and product images
│   ├── router.tsx          # Router creation and global error handling
│   └── styles.css          # Application styles and design tokens
├── db/
│   └── migrations/         # Neon PostgreSQL migrations and runtime role
├── scripts/
│   └── seed.mjs            # Fresh seed, draft by default, published on Preview only
├── package.json            # Scripts and dependencies
├── vite.config.ts          # Vite / TanStack Start configuration
└── vercel.json             # Vercel deployment configuration
```

## Data and credits

- Product, order and account data belong to the store owner and its customers; no third-party dataset is bundled
- Bundled hero and product images in `src/assets/` are project assets
- Built with open-source libraries including React, TanStack, Tailwind CSS, Radix UI and Lucide

## Author

**Sudipto Kumar (Karn)**

[Portfolio](https://sudiptokumar.vercel.app) · [GitHub](https://github.com/SudiptoKumar) · [LinkedIn](https://www.linkedin.com/in/sudipto-kumar) · [Support](https://buymeacoffee.com/sudiptokumar)
