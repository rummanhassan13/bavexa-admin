import { and, count, eq, ne } from "drizzle-orm";
import { connection } from "next/server";
import { getDb, schema } from "@/lib/db";

const TOTAL = 10;

/** Public, count-only: lets bavexa.tech show the real founding-slot counter. Cached at the CDN for 5 minutes. */
export async function GET() {
  await connection();
  const db = await getDb();
  const [row] = await db.select({ n: count() }).from(schema.clients)
    .where(and(eq(schema.clients.isFounding, true), ne(schema.clients.status, "churned")));
  const used = Math.min(row?.n ?? 0, TOTAL);
  return Response.json({ total: TOTAL, used, remaining: TOTAL - used }, {
    headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600", "Access-Control-Allow-Origin": "*" },
  });
}
