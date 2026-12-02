// Seeds the plan catalog, add-ons, email templates and the first admin into Supabase.
// Usage: DATABASE_URL=... BOOTSTRAP_ADMIN_EMAIL=you@bavexa.tech npm run db:seed
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../lib/db/schema";
import { seed } from "../lib/db/seed";
import type { Db } from "../lib/db";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL");
const client = postgres(url, { prepare: false, max: 1 });
await seed(drizzle(client, { schema }) as unknown as Db);
await client.end();
console.log("Seed complete.");
