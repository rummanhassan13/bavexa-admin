import "server-only";
import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seed } from "./seed";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __opsDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    // Supabase transaction pooler (port 6543) does not support prepared statements.
    const client = postgres(url, { prepare: false, max: 5 });
    return drizzlePg(client, { schema }) as unknown as Db;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is not set.");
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
