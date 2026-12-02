import "server-only";
import { and, desc, eq, gte } from "drizzle-orm";
import type { Db } from "./db";
import { schema } from "./db";
import { alert } from "./alerts";
import { logActivity } from "./activity";

/* ───────────────────── ElevenLabs post-call ───────────────────── */

type DataField = { value?: unknown } | undefined;
export type ElevenLabsPostCall = {
  type: string;
  data: {
    agent_id: string;
    conversation_id: string;
    transcript?: { role: string; message: string | null; time_in_call_secs?: number }[];
    metadata?: { start_time_unix_secs?: number; call_duration_secs?: number; phone_call?: { external_number?: string; type?: string } | null };
    analysis?: { call_successful?: string; transcript_summary?: string; data_collection_results?: Record<string, DataField> };
  };
};

const str = (f: DataField) => (typeof f?.value === "string" && f.value.trim() ? f.value.trim().slice(0, 2000) : null);
const URGENCY = ["low", "normal", "high", "emergency"] as const;
const normUrgency = (v: string | null) => {
  const u = v?.toLowerCase() ?? "";
  return (URGENCY as readonly string[]).includes(u) ? (u as (typeof URGENCY)[number]) : u.includes("emerg") || u.includes("active leak") ? "emergency" : u.includes("urgent") || u.includes("high") ? "high" : "normal";
};
const normBool = (f: DataField) => (typeof f?.value === "boolean" ? f.value : typeof f?.value === "string" ? /^(true|yes)$/i.test(f.value) : null);

/**
 * Creates or updates the conversation and its lead. The agent's Data Collection fields must be named:
 * name, phone, email, address, issue, urgency, outcome, qualified.
 */
export async function ingestElevenLabs(db: Db, payload: ElevenLabsPostCall): Promise<{ status: "processed" | "ignored"; note?: string }> {
  if (payload.type !== "post_call_transcription") return { status: "ignored", note: `type ${payload.type}` };
  const d = payload.data;
  const [agent] = await db.select().from(schema.agents).where(eq(schema.agents.elevenlabsAgentId, d.agent_id));
  if (!agent) throw new Error(`No client is linked to ElevenLabs agent ${d.agent_id}`);

  const fields = d.analysis?.data_collection_results ?? {};
  const phone = str(fields.phone) ?? d.metadata?.phone_call?.external_number ?? null;
  const startedAt = d.metadata?.start_time_unix_secs ? new Date(d.metadata.start_time_unix_secs * 1000) : new Date();
  const urgency = normUrgency(str(fields.urgency));
  const leadValues = {
    name: str(fields.name), phone, email: str(fields.email), address: str(fields.address),
    issue: str(fields.issue), urgency, outcome: str(fields.outcome), qualified: normBool(fields.qualified),
  };

  const result = await db.transaction(async (tx) => {
    // Same caller to the same client within 30 days is the same lead.
    let lead = phone
      ? (await tx.select().from(schema.leads)
          .where(and(eq(schema.leads.clientId, agent.clientId), eq(schema.leads.phone, phone), gte(schema.leads.firstContactAt, new Date(startedAt.getTime() - 30 * 86400_000))))
          .orderBy(desc(schema.leads.firstContactAt)).limit(1))[0]
      : undefined;
    const isNew = !lead;
    if (lead) {
      const merged = Object.fromEntries(Object.entries(leadValues).filter(([, v]) => v !== null));
      [lead] = await tx.update(schema.leads).set(merged).where(eq(schema.leads.id, lead.id)).returning();
    } else {
      [lead] = await tx.insert(schema.leads).values({
        clientId: agent.clientId, ...leadValues, source: d.metadata?.phone_call ? "call" : "chat",
        firstContactAt: startedAt, firstReplyAt: startedAt, // a live agent answers immediately
      }).returning();
    }

    await tx.insert(schema.conversations).values({
      clientId: agent.clientId, leadId: lead.id, agentId: agent.id, elevenlabsConversationId: d.conversation_id,
      channel: d.metadata?.phone_call ? "phone" : "web", startedAt, durationSecs: Math.round(d.metadata?.call_duration_secs ?? 0),
      callerNumber: d.metadata?.phone_call?.external_number ?? null, summary: d.analysis?.transcript_summary ?? null,
      transcript: (d.transcript ?? []).filter((t) => t.message).map((t) => ({ role: t.role, message: t.message as string, time: t.time_in_call_secs })),
      callSuccessful: d.analysis?.call_successful ?? null, analysis: d.analysis ?? null,
    }).onConflictDoNothing();

    await logActivity(tx as unknown as Db, {
      subjectType: "lead", subjectId: lead.id, clientId: agent.clientId, kind: "system",
      body: isNew ? "Lead captured from call" : "Caller contacted again",
    });
    return { lead, isNew };
  });

  const { lead, isNew } = result;
  if (isNew && (urgency === "high" || urgency === "emergency")) {
    await alert(db, "urgent_lead", `${urgency === "emergency" ? "Emergency" : "Urgent"} lead: ${lead.name ?? "Unknown caller"} — ${lead.issue ?? "no issue captured"}`, `/leads/${lead.id}`);
  }
  return { status: "processed" };
}

/* ───────────────────── Tool events from n8n ───────────────────── */

export type ToolEventPayload = {
  event_id: string;
  conversation_id?: string;
  agent_id?: string;
  step: "booking" | "crm_write" | "sheet_write" | "sms" | "transfer" | "other";
  success: boolean;
  error?: string;
  external_ref?: string;
  occurred_at?: string;
  appointment?: { starts_at: string; calendar_ref?: string };
};

export async function ingestToolEvent(db: Db, p: ToolEventPayload) {
  let clientId: string | undefined;
  let leadId: string | null = null;
  let conversationId: string | null = null;
  if (p.conversation_id) {
    const [c] = await db.select().from(schema.conversations).where(eq(schema.conversations.elevenlabsConversationId, p.conversation_id));
    if (c) ({ clientId, leadId, id: conversationId } = c);
  }
  if (!clientId && p.agent_id) {
    const [a] = await db.select().from(schema.agents).where(eq(schema.agents.elevenlabsAgentId, p.agent_id));
    clientId = a?.clientId;
  }
  if (!clientId) throw new Error("Tool event could not be matched to a client (send conversation_id or agent_id)");

  const occurredAt = p.occurred_at && !Number.isNaN(Date.parse(p.occurred_at)) ? new Date(p.occurred_at) : new Date();
  await db.insert(schema.toolEvents).values({
    clientId, leadId, conversationId, step: p.step, success: p.success,
    error: p.error?.slice(0, 2000) ?? null, externalRef: p.external_ref?.slice(0, 300) ?? null, occurredAt,
  });
  if (p.success && p.step === "booking" && p.appointment && !Number.isNaN(Date.parse(p.appointment.starts_at))) {
    await db.insert(schema.appointments).values({ clientId, leadId, startsAt: new Date(p.appointment.starts_at), calendarRef: p.appointment.calendar_ref ?? null });
    if (leadId) await db.update(schema.leads).set({ status: "booked" }).where(and(eq(schema.leads.id, leadId), eq(schema.leads.status, "new")));
  }
  if (!p.success) {
    const [client] = await db.select({ name: schema.clients.name }).from(schema.clients).where(eq(schema.clients.id, clientId));
    await alert(db, "tool_failure", `${p.step.replace("_", " ")} failed for ${client?.name}: ${p.error ?? "no error message"}`, leadId ? `/leads/${leadId}` : "/today");
  }
}
