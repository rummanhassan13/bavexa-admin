import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "./db";
import { schema } from "./db";
import { sendEmail } from "./email";

export type AlertEvent = "tool_failure" | "urgent_lead" | "usage_threshold" | "new_deal" | "webhook_failure";

/** Fan out an alert to every enabled rule for the event. Never throws: alerts must not break ingestion. */
export async function alert(db: Db, event: AlertEvent, text: string, link?: string) {
  const rules = await db.select().from(schema.alertRules).where(and(eq(schema.alertRules.event, event), eq(schema.alertRules.enabled, true)));
  const url = link && process.env.SITE_URL ? `${process.env.SITE_URL}${link}` : undefined;
  await Promise.allSettled(rules.map((rule) => {
    if (rule.channel === "slack") {
      return fetch(rule.destination, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: url ? `${text}\n<${url}|Open in BAVEXA Ops>` : text }),
        signal: AbortSignal.timeout(5_000),
      });
    }
    return sendEmail({ to: rule.destination, subject: `[BAVEXA Ops] ${text.slice(0, 80)}`, text: url ? `${text}\n\n${url}` : text });
  }));
}
