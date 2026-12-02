import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "./db";
import { schema } from "./db";
import { alert } from "./alerts";

/**
 * Stores the raw event first (so nothing is lost), skips duplicates, then processes it.
 * Processing errors are recorded and alerted but still acknowledged, so the sender
 * doesn't retry forever; failed events can be reprocessed from the database.
 */
export async function handleEvent(
  db: Db, source: string, externalId: string, payload: unknown,
  process: () => Promise<{ status: "processed" | "ignored"; note?: string } | void>,
) {
  const [event] = await db.insert(schema.webhookEvents)
    .values({ source, externalId: externalId.slice(0, 200), payload: payload as object })
    .onConflictDoNothing().returning();
  if (!event) return { duplicate: true as const };

  try {
    const result = (await process()) ?? { status: "processed" as const };
    await db.update(schema.webhookEvents)
      .set({ status: result.status, error: result.note ?? null, processedAt: new Date() })
      .where(eq(schema.webhookEvents.id, event.id));
    return { duplicate: false as const, status: result.status };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 1000) : "Unknown error";
    await db.update(schema.webhookEvents).set({ status: "failed", error: message, processedAt: new Date() }).where(eq(schema.webhookEvents.id, event.id));
    await alert(db, "webhook_failure", `${source} webhook failed: ${message}`);
    return { duplicate: false as const, status: "failed" as const, error: message };
  }
}
