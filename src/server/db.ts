import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { schema } from "./schema";

export function databaseUrl() {
  return process.env.DATABASE_URL || "";
}

export function isDatabaseConfigured() {
  return Boolean(databaseUrl());
}

let pool: Pool | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  const url = databaseUrl();
  if (!url) {
    throw new Error("Database is not configured yet. Set DATABASE_URL in Vercel env vars.");
  }
  if (!dbInstance) {
    pool = new Pool({ connectionString: url, max: 5 });
    dbInstance = drizzle(pool, { schema });
  }
  return dbInstance;
}

export type Db = ReturnType<typeof getDb>;
