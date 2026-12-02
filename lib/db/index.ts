import "server-only";
import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seed } from "./seed";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __opsDb?: Promise<Db> };

/**
 * DATABASE_URL, or POSTGRES_URL as set by the Supabase ↔ Vercel integration.
 * Drops Supabase-specific query parameters (e.g. `supa`, `pgbouncer`) that postgres.js
 * would otherwise send to the server as unknown settings.
 */
export function databaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    for (const key of [...url.searchParams.keys()]) if (key !== "sslmode") url.searchParams.delete(key);
    return url.toString();
  } catch {
    return raw;
  }
}

async function connect(): Promise<Db> {
  const url = databaseUrl();
  if (url) {
    const postgres = (await import("postgres")).default;
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    // Supabase transaction pooler (port 6543) does not support prepared statements.
    const client = postgres(url, {
      prepare: false, max: 5, ssl: local ? false : "require",
      connect_timeout: 10, // fail fast instead of hanging the page
      idle_timeout: 20,
    });
    return drizzlePg(client, { schema }) as unknown as Db;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("No database configured: set DATABASE_URL (or POSTGRES_URL from the Supabase integration).");
  }
  // Local development without Supabase: an embedded Postgres (PGlite) stored in .pglite/.
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(path.join(process.cwd(), ".pglite"));
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await seed(db as unknown as Db);
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  globalForDb.__opsDb ??= connect().catch((error) => {
    globalForDb.__opsDb = undefined;
    throw error;
  });
  return globalForDb.__opsDb;
}

export { schema };
