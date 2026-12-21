// Fresh seed for StudyMart on Neon. No previous data is read or migrated.
// Usage:
//   DIRECT_URL=... node scripts/seed.mjs
//   DIRECT_URL=... SEED_PUBLISHED=1 node scripts/seed.mjs   (Preview only)
// Default status is draft so production never sells file-less placeholders.
// Published seed products still cannot be checked out until a file is attached,
// because order creation blocks products without file_key.
import { neon } from "@neondatabase/serverless";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set DIRECT_URL (owner connection) before running the seed.");
  process.exit(1);
}
const published = process.env.SEED_PUBLISHED === "1";
const status = published ? "published" : "draft";
const sql = neon(url);

const seedProducts = [
  {
    slug: "study-notes-pack",
    title: "Study Notes Pack",
    tagline: "Clear notes for fast revision",
    description: "Structured study notes you can read on any device.",
    category: "Notes",
    price: 299,
    image: "/assets/p-notes.jpg",
    format: "PDF",
  },
  {
    slug: "pdf-study-guide",
    title: "PDF Study Guide",
    tagline: "One guide, full syllabus",
    description: "A complete PDF guide with examples and practice questions.",
    category: "PDFs",
    price: 399,
    image: "/assets/p-pdf.jpg",
    format: "PDF",
  },
  {
    slug: "prompt-library",
    title: "Prompt Library",
    tagline: "Ready prompts for study and work",
    description: "A practical prompt collection for learning, writing and planning.",
    category: "Prompts",
    price: 249,
    image: "/assets/p-prompts.jpg",
    format: "PDF",
  },
  {
    slug: "mini-course",
    title: "Mini Course",
    tagline: "Learn the core skills step by step",
    description: "A short course with lessons you can finish in a weekend.",
    category: "Courses",
    price: 799,
    image: "/assets/p-course.jpg",
    format: "Video",
  },
  {
    slug: "complete-bundle",
    title: "Complete Bundle",
    tagline: "Every starter product in one pack",
    description: "Notes, guide, prompts and planner together at one price.",
    category: "Bundles",
    price: 999,
    image: "/assets/p-bundle.jpg",
    format: "ZIP",
  },
  {
    slug: "study-planner",
    title: "Study Planner",
    tagline: "Plan each week with focus",
    description: "A simple planner for classes, revision and deadlines.",
    category: "Notes",
    price: 199,
    image: "/assets/p-planner.jpg",
    format: "PDF",
  },
];

for (const product of seedProducts) {
  await sql`
    insert into products (slug, title, tagline, description, category, price, image_key, format, status, featured)
    values (${product.slug}, ${product.title}, ${product.tagline}, ${product.description},
      ${product.category}, ${product.price}, ${product.image}, ${product.format}, ${status}, true)
    on conflict (slug) do update set
      title = excluded.title,
      tagline = excluded.tagline,
      description = excluded.description,
      category = excluded.category,
      price = excluded.price,
      image_key = excluded.image_key,
      format = excluded.format,
      status = excluded.status,
      updated_at = now()
  `;
}

await sql`
  insert into bundles (slug, title, description, image_key, price, status, featured)
  values ('starter-bundle', 'Starter Bundle', 'Notes, guide and planner together.',
    '/assets/p-bundle.jpg', 699, ${status}, true)
  on conflict (slug) do update set
    title = excluded.title,
    description = excluded.description,
    image_key = excluded.image_key,
    price = excluded.price,
    status = excluded.status,
    updated_at = now()
`;

const bundleRows = await sql`select id from bundles where slug = 'starter-bundle'`;
const bundleId = bundleRows[0]?.id;
if (bundleId) {
  const itemSlugs = ["study-notes-pack", "pdf-study-guide", "study-planner"];
  for (const [position, slug] of itemSlugs.entries()) {
    await sql`
      insert into bundle_items (bundle_id, product_id, position)
      select ${bundleId}, id, ${position} from products where slug = ${slug}
      on conflict (bundle_id, product_id) do update set position = excluded.position
    `;
  }
}

await sql`
  insert into hero_banners (heading, subheading, button_label, button_link, image_key, position, active)
  select 'Digital products for curious minds', 'Notes, PDFs, prompts, courses and bundles in one store.',
    'Shop now', '/shop', '/assets/p-bundle.jpg', 0, true
  where not exists (select 1 from hero_banners where heading = 'Digital products for curious minds')
`;

await sql`
  insert into site_settings (key, value)
  values ('hero_banner_settings', '{"interval_seconds": 5}'::jsonb)
  on conflict (key) do nothing
`;

console.log(`Seed complete. Products: ${seedProducts.length}, status: ${status}.`);
