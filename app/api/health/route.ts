import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { databaseUrl, getDb } from "@/lib/db";
import { supabaseConfigured } from "@/lib/supabase";

/**
 * Setup check: which settings are present (never their values), whether the
 * database answers, and how long it takes. Safe to share; contains no secrets.
 */
export async function GET() {
  await connection();
  const url = databaseUrl();
  let host = "not set";
  try {
    if (url) {
      const h = new URL(url).hostname;
      host = h.endsWith(".pooler.supabase.com") ? `Supabase pooler (${h.split(".")[0]})` : h.startsWith("db.") ? "Supabase direct (IPv6 only, not for Vercel)" : "other";
    }
  } catch {
    host = "invalid URL (check special characters in the password)";
  }

  let database: string;
  const started = Date.now();
  try {
    const db = await getDb();
    await Promise.race([
      db.execute(sql`select 1`),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timed out after 10s")), 10_000)),
    ]);
    database = `ok in ${Date.now() - started}ms`;
  } catch (error) {
    const root = error instanceof Error && error.cause instanceof Error ? error.cause : error;
    database = `error: ${root instanceof Error ? root.message.replace(/postgres(ql)?:\/\/\S+/g, "[url]").slice(0, 300) : "unknown"}`;
  }

  return Response.json({
    region: process.env.VERCEL_REGION ?? "local",
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    database, databaseHost: host,
    supabaseAuth: supabaseConfigured,
    serviceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    siteUrl: Boolean(process.env.SITE_URL),
    webhooks: {
      elevenlabs: Boolean(process.env.ELEVENLABS_WEBHOOK_SECRET),
      n8n: Boolean(process.env.TOOL_EVENTS_SECRET),
      siteContact: Boolean(process.env.SITE_CONTACT_SECRET),
    },
    email: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
  }, { headers: { "Cache-Control": "no-store" } });
}
