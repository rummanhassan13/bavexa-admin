import { z } from "zod";
import { getDb } from "@/lib/db";
import { handleEvent } from "@/lib/events";
import { ingestToolEvent } from "@/lib/ingest";
import { json, readRawBody, verifySharedSecret } from "@/lib/webhooks";

const schema = z.object({
  event_id: z.string().min(1).max(200),
  conversation_id: z.string().max(200).optional(),
  agent_id: z.string().max(200).optional(),
  step: z.enum(["booking", "crm_write", "sheet_write", "sms", "transfer", "other"]),
  success: z.boolean(),
  error: z.string().max(2000).optional(),
  external_ref: z.string().max(300).optional(),
  occurred_at: z.string().max(40).optional(),
  appointment: z.object({ starts_at: z.string().max(40), calendar_ref: z.string().max(300).optional() }).optional(),
});

/** Called by n8n after each booking / CRM / sheet / SMS step. Header: X-Bavexa-Webhook-Secret. */
export async function POST(request: Request) {
  if (!verifySharedSecret(request, process.env.TOOL_EVENTS_SECRET)) return json({ error: "unauthorized" }, 401);
  const raw = await readRawBody(request, 64_000);
  if (raw === null) return json({ error: "too large" }, 413);
  let parsed;
  try {
    parsed = schema.safeParse(JSON.parse(raw));
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  if (!parsed.success) return json({ error: "invalid payload", issues: parsed.error.issues.map((i) => i.path.join(".")) }, 400);
  const p = parsed.data;
  const db = await getDb();
  const result = await handleEvent(db, "n8n", p.event_id, p, () => ingestToolEvent(db, p));
  return json({ ok: true, ...result });
}
