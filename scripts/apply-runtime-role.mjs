// Apply the restricted runtime role grants. Run as the Neon owner.
// Usage: DIRECT_URL=... node scripts/apply-runtime-role.mjs
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set DIRECT_URL (owner connection) before running this script.");
  process.exit(1);
}

const sqlText = await readFile(new URL("../db/migrations/0001_runtime_role.sql", import.meta.url), "utf8");
// Neon HTTP runs one statement at a time. Split on semicolons outside $$ blocks.
const statements = [];
let current = "";
let inDollar = false;
for (let i = 0; i < sqlText.length; i += 1) {
  if (sqlText.startsWith("$$", i)) {
    inDollar = !inDollar;
    current += "$$";
    i += 1;
    continue;
  }
  const ch = sqlText[i];
  if (ch === ";" && !inDollar) {
    if (current.trim()) statements.push(current.trim());
    current = "";
  } else {
    current += ch;
  }
}
if (current.trim()) statements.push(current.trim());

const sql = neon(url);
for (const statement of statements) {
  await sql.query(statement);
}
console.log(`Runtime role grants applied (${statements.length} statements).`);
