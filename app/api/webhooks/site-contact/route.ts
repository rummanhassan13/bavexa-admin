import { createHash } from "node:crypto";
import { z } from "zod";
import { getDb, schema as db_ } from "@/lib/db";
import { alert } from "@/lib/alerts";
import { logActivity } from "@/lib/activity";
import { handleEvent } from "@/lib/events";
import { json, readRawBody, verifySharedSecret } from "@/lib/webhooks";

// Matches the payload bavexa.tech/api/contact forwards to LEAD_WEBHOOK_URL.
const schema = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(254),
  company: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(80).optional().default(""),
  message: z.string().trim().max(4000).optional().default(""),
  submittedAt: z.string().max(40).optional(),
});

/** bavexa.tech contact form → new deal. Header: X-Bavexa-Webhook-Secret (= the site's LEAD_WEBHOOK_SECRET). */
export async function POST(request: Request) {
  if (!verifySharedSecret(request, process.env.SITE_CONTACT_SECRET)) return json({ error: "unauthorized" }, 401);
  const raw = await readRawBody(request, 32_000);
  if (raw === null) return json({ error: "too large" }, 413);
  let parsed;
  try {
    parsed = schema.safeParse(JSON.parse(raw));
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  if (!parsed.success) return json({ error: "invalid payload" }, 400);
  const v = parsed.data;
  const db = await getDb();
  const id = createHash("sha256").update(`${v.email}|${v.submittedAt ?? raw}`).digest("hex");

  const result = await handleEvent(db, "site_contact", id, v, async () => {
    const [deal] = await db.insert(db_.deals).values({
      company: v.company, contactName: v.fullName, email: v.email.toLowerCase(), phone: v.phone || null,
      source: "site_form", nextAction: "Reply and book a demo", nextActionDue: new Date().toISOString().slice(0, 10),
      notes: v.message || null,
    }).returning();
    await logActivity(db, { subjectType: "deal", subjectId: deal.id, kind: "system", body: "Demo request from bavexa.tech contact form" });
    await alert(db, "new_deal", `New demo request: ${v.company} (${v.fullName})`, `/pipeline/${deal.id}`);
  });
  return json({ ok: true, ...result });
}
