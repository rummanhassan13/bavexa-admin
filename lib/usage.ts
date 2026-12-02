import "server-only";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "./db";
import { schema } from "./db";
import { currentPeriod } from "./format";

export type Usage = { clientId: string; minutes: number; includedMinutes: number; pct: number; periodStart: Date; periodEnd: Date };

/** Voice minutes used in the client's current anniversary period. SMS is added once a provider is chosen. */
export async function clientUsage(db: Db, client: { id: string; contractStart: string; planId: string }): Promise<Usage> {
  const { start, end } = currentPeriod(client.contractStart);
  const [row] = await db
    .select({ secs: sql<number>`coalesce(sum(${schema.conversations.durationSecs}), 0)::int` })
    .from(schema.conversations)
    .where(and(eq(schema.conversations.clientId, client.id), gte(schema.conversations.startedAt, start), lt(schema.conversations.startedAt, end)));
  const [plan] = await db.select().from(schema.plans).where(eq(schema.plans.id, client.planId));
  const minutes = Math.ceil(Number(row?.secs ?? 0) / 60);
  const includedMinutes = plan?.voiceMinutes ?? 0;
  return { clientId: client.id, minutes, includedMinutes, pct: includedMinutes ? Math.round((minutes / includedMinutes) * 100) : 0, periodStart: start, periodEnd: end };
}
