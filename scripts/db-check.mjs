// Print table and seed counts only. No row data, no connection values.
// Usage: DIRECT_URL=... node scripts/db-check.mjs
import { neon } from "@neondatabase/serverless";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set DIRECT_URL before running this script.");
  process.exit(1);
}

const sql = neon(url);
const tables = await sql.query(
  "select count(*)::int as count from information_schema.tables where table_schema = 'public'",
);
const products = await sql.query(
  "select status, count(*)::int as count from products group by status order by status",
);
const bundles = await sql.query("select count(*)::int as count from bundles");
const banners = await sql.query("select count(*)::int as count from hero_banners");
console.log(`Public tables: ${tables[0].count}`);
for (const row of products) console.log(`Products ${row.status}: ${row.count}`);
console.log(`Bundles: ${bundles[0].count}`);
console.log(`Hero banners: ${banners[0].count}`);
