import { defineConfig } from "drizzle-kit";

// Migrations are generated from lib/db/schema.ts and applied to Supabase with
// `npm run db:migrate` (DATABASE_URL = the Supabase *session* pooler or direct URL).
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
