"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireAdmin, requireMember } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { audit, logActivity } from "@/lib/activity";
import { onboardingTemplate } from "@/lib/catalog";
import { STAGES, TEST_SCENARIOS, stageLabel, leadStatusLabel, todayISO } from "@/lib/format";
import { sendEmail } from "@/lib/email";
import { supabaseAdmin, supabaseConfigured } from "@/lib/supabase";

const s = (max = 500) => z.string().trim().max(max);
const opt = (max = 500) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const uuid = z.string().uuid();
const optUuid = z.string().optional().transform((v) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null));
const optDate = z.string().optional().transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null));
const currency = z.enum(["USD", "CAD", "GBP", "EUR"]);
const form = (fd: FormData) => Object.fromEntries(fd.entries()) as Record<string, string>;

/* ───────────────────────── Deals ───────────────────────── */

const dealFields = z.object({
  company: s(200).min(1, "Company is required"),
  contactName: opt(200), email: opt(320), phone: opt(40),
  source: z.enum(["site_form", "calcom", "manual", "referral"]).default("manual"),
  planInterest: opt(40), currency: currency.default("USD"),
  isFounding: z.string().optional().transform((v) => v === "on"),
  ownerId: optUuid, nextAction: opt(300), nextActionDue: optDate, notes: opt(5000),
});

export async function createDeal(fd: FormData) {
  const me = await requireMember();
  const data = dealFields.parse(form(fd));
  const db = await getDb();
  const [deal] = await db.insert(schema.deals).values(data).returning();
  await logActivity(db, { subjectType: "deal", subjectId: deal.id, kind: "system", body: "Deal created", actorId: me.id });
  redirect(`/pipeline/${deal.id}`);
}

export async function updateDeal(fd: FormData) {
  const me = await requireMember();
  const id = uuid.parse(fd.get("id"));
  const data = dealFields.parse(form(fd));
  const db = await getDb();
  await db.update(schema.deals).set(data).where(eq(schema.deals.id, id));
  await audit(db, me.id, "update", "deal", id);
  revalidatePath(`/pipeline/${id}`);
}

export async function moveDeal(fd: FormData) {
  const me = await requireMember();
  const id = uuid.parse(fd.get("id"));
  const stage = z.enum(STAGES.map(([k]) => k) as [string, ...string[]]).parse(fd.get("stage"));
  if (stage === "won") redirect(`/pipeline/${id}?win=1`);
  const lostReason = stage === "lost" ? s(500).min(1, "Give a reason").parse(fd.get("lostReason") ?? "") : null;
  const db = await getDb();
  const [before] = await db.select().from(schema.deals).where(eq(schema.deals.id, id));
  if (!before || before.stage === stage) return;
  await db.update(schema.deals)
    .set({ stage: stage as typeof before.stage, lostReason, stageChangedAt: new Date() })
    .where(eq(schema.deals.id, id));
  await logActivity(db, {
    subjectType: "deal", subjectId: id, kind: "status_change", actorId: me.id,
    body: `${stageLabel(before.stage)} → ${stageLabel(stage)}${lostReason ? ` (${lostReason})` : ""}`,
  });
  revalidatePath("/pipeline");
  revalidatePath(`/pipeline/${id}`);
}

/** Won: creates the client, copies the contact, and starts onboarding. */
export async function winDeal(fd: FormData) {
  const me = await requireMember();
  const v = z.object({
    id: uuid, planId: s(40).min(1), currency,
    monthlyPrice: z.coerce.number().min(0), setupFee: z.coerce.number().min(0),
    contractStart: optDate, timeZone: s(60).min(1),
  }).parse(form(fd));
  const db = await getDb();
  const [deal] = await db.select().from(schema.deals).where(eq(schema.deals.id, v.id));
  if (!deal || deal.stage === "won") redirect(`/pipeline/${v.id}`);

  const clientId = await db.transaction(async (tx) => {
    const [client] = await tx.insert(schema.clients).values({
      name: deal.company, planId: v.planId, currency: v.currency,
      monthlyPrice: String(v.monthlyPrice), setupFee: String(v.setupFee),
      isFounding: deal.isFounding, contractStart: v.contractStart ?? todayISO(), timeZone: v.timeZone, dealId: deal.id,
    }).returning();
    if (deal.contactName) {
      await tx.insert(schema.clientContacts).values({ clientId: client.id, name: deal.contactName, role: "owner", email: deal.email, phone: deal.phone });
    }
    await tx.insert(schema.onboardingTasks).values(onboardingTemplate.map(([key, title], i) => ({ clientId: client.id, key, title, position: i + 1 })));
    await tx.insert(schema.testCalls).values(TEST_SCENARIOS.map(([scenario]) => ({ clientId: client.id, scenario })));
    await tx.update(schema.deals).set({ stage: "won", clientId: client.id, stageChangedAt: new Date() }).where(eq(schema.deals.id, deal.id));
    return client.id;
  });
  await logActivity(db, { subjectType: "deal", subjectId: deal.id, kind: "status_change", body: `${stageLabel(deal.stage)} → Won`, actorId: me.id });
  await logActivity(db, { subjectType: "client", subjectId: clientId, clientId, kind: "system", body: "Client created from won deal; onboarding started", actorId: me.id });
  await audit(db, me.id, "win", "deal", deal.id, { clientId });
  redirect(`/onboarding/${clientId}`);
}

/* ───────────────────────── Timeline ───────────────────────── */

export async function addNote(fd: FormData) {
  const me = await requireMember();
  const v = z.object({ subjectType: z.enum(["deal", "client", "lead"]), subjectId: uuid, clientId: optUuid, body: s(5000).min(1), path: s(200) }).parse(form(fd));
  const db = await getDb();
  await logActivity(db, { subjectType: v.subjectType, subjectId: v.subjectId, clientId: v.clientId, kind: "note", body: v.body, actorId: me.id });
  revalidatePath(v.path);
}

export async function sendTemplateEmail(fd: FormData) {
  const me = await requireMember();
  const v = z.object({
    subjectType: z.enum(["deal", "client", "lead"]), subjectId: uuid, clientId: optUuid,
    to: z.string().trim().email(), subject: s(300).min(1), body: s(20000).min(1), path: s(200),
  }).parse(form(fd));
  const db = await getDb();
  const result = await sendEmail({ to: v.to, subject: v.subject, text: v.body, replyTo: me.email });
  await logActivity(db, {
    subjectType: v.subjectType, subjectId: v.subjectId, clientId: v.clientId, actorId: me.id,
    kind: "email", body: result.ok ? `Email to ${v.to}: “${v.subject}”` : `Email to ${v.to} failed: ${result.error}`,
  });
  revalidatePath(v.path);
}

/* ───────────────────────── Leads ───────────────────────── */

export async function updateLead(fd: FormData) {
  const me = await requireMember();
  const v = z.object({
    id: uuid,
    status: z.enum(["new", "contacted", "booked", "closed", "spam", "not_fit"]),
    assignedTo: optUuid,
  }).parse(form(fd));
  const db = await getDb();
  const [before] = await db.select().from(schema.leads).where(eq(schema.leads.id, v.id));
  if (!before) return;
  await db.update(schema.leads).set({
    status: v.status, assignedTo: v.assignedTo,
    handledAt: before.handledAt ?? (v.status !== "new" ? new Date() : null),
  }).where(eq(schema.leads.id, v.id));
  if (before.status !== v.status) {
    await logActivity(db, { subjectType: "lead", subjectId: v.id, clientId: before.clientId, kind: "status_change", actorId: me.id, body: `${leadStatusLabel(before.status)} → ${leadStatusLabel(v.status)}` });
  }
  revalidatePath(`/leads/${v.id}`);
}

export async function resolveToolEvent(fd: FormData) {
  const me = await requireMember();
  const id = uuid.parse(fd.get("id"));
  const path = s(200).parse(fd.get("path") ?? "/today");
  const db = await getDb();
  const [ev] = await db.update(schema.toolEvents).set({ resolvedAt: new Date(), resolvedBy: me.id }).where(eq(schema.toolEvents.id, id)).returning();
  if (ev?.leadId) await logActivity(db, { subjectType: "lead", subjectId: ev.leadId, clientId: ev.clientId, kind: "system", actorId: me.id, body: `Marked failed ${ev.step.replace("_", " ")} as resolved` });
  revalidatePath(path);
}

/* ───────────────────────── Clients ───────────────────────── */

const clientFields = z.object({
  name: s(200).min(1), planId: s(40).min(1), currency,
  monthlyPrice: z.coerce.number().min(0), setupFee: z.coerce.number().min(0),
  status: z.enum(["onboarding", "live", "paused", "churned"]).default("onboarding"),
  isFounding: z.string().optional().transform((v) => v === "on"),
  timeZone: s(60).min(1), businessHours: opt(1000), serviceArea: opt(2000), website: opt(300),
  contractStart: optDate, notes: opt(5000),
});

export async function createClient(fd: FormData) {
  const me = await requireMember();
  const v = clientFields.parse(form(fd));
  const db = await getDb();
  const [client] = await db.insert(schema.clients).values({
    ...v, monthlyPrice: String(v.monthlyPrice), setupFee: String(v.setupFee), contractStart: v.contractStart ?? todayISO(),
  }).returning();
  await db.insert(schema.onboardingTasks).values(onboardingTemplate.map(([key, title], i) => ({ clientId: client.id, key, title, position: i + 1 })));
  await db.insert(schema.testCalls).values(TEST_SCENARIOS.map(([scenario]) => ({ clientId: client.id, scenario })));
  await logActivity(db, { subjectType: "client", subjectId: client.id, clientId: client.id, kind: "system", body: "Client created", actorId: me.id });
  redirect(`/clients/${client.id}`);
}

export async function updateClient(fd: FormData) {
  const me = await requireMember();
  const id = uuid.parse(fd.get("id"));
  const v = clientFields.parse(form(fd));
  const db = await getDb();
  const [before] = await db.select().from(schema.clients).where(eq(schema.clients.id, id));
  if (!before) return;
  await db.update(schema.clients).set({
    ...v, monthlyPrice: String(v.monthlyPrice), setupFee: String(v.setupFee), contractStart: v.contractStart ?? before.contractStart,
    wentLiveAt: v.status === "live" && !before.wentLiveAt ? new Date() : before.wentLiveAt,
  }).where(eq(schema.clients.id, id));
  if (before.status !== v.status) {
    await logActivity(db, { subjectType: "client", subjectId: id, clientId: id, kind: "status_change", actorId: me.id, body: `Status: ${before.status} → ${v.status}` });
  }
  await audit(db, me.id, "update", "client", id);
  revalidatePath(`/clients/${id}`);
}

export async function addContact(fd: FormData) {
  await requireMember();
  const v = z.object({
    clientId: uuid, name: s(200).min(1), role: z.enum(["owner", "office", "escalation", "other"]),
    phone: opt(40), email: opt(320), escalationOrder: z.string().optional().transform((x) => (x ? Number(x) : null)),
  }).parse(form(fd));
  const db = await getDb();
  await db.insert(schema.clientContacts).values(v);
  revalidatePath(`/clients/${v.clientId}`);
}

export async function removeContact(fd: FormData) {
  await requireMember();
  const id = uuid.parse(fd.get("id"));
  const clientId = uuid.parse(fd.get("clientId"));
  const db = await getDb();
  await db.delete(schema.clientContacts).where(and(eq(schema.clientContacts.id, id), eq(schema.clientContacts.clientId, clientId)));
  revalidatePath(`/clients/${clientId}`);
}

export async function addAgent(fd: FormData) {
  await requireMember();
  const v = z.object({ clientId: uuid, elevenlabsAgentId: s(120).min(1), name: s(120).min(1), branch: opt(120), phone: opt(20) }).parse(form(fd));
  const db = await getDb();
  const [agent] = await db.insert(schema.agents).values({ clientId: v.clientId, elevenlabsAgentId: v.elevenlabsAgentId, name: v.name, branch: v.branch }).returning();
  if (v.phone) await db.insert(schema.phoneLines).values({ clientId: v.clientId, agentId: agent.id, e164: v.phone }).onConflictDoNothing();
  revalidatePath(`/clients/${v.clientId}`);
}

export async function addIntegration(fd: FormData) {
  await requireMember();
  const v = z.object({
    clientId: uuid, type: z.enum(["google_calendar", "google_sheets", "crm", "sms", "website_widget", "other"]), provider: opt(120),
  }).parse(form(fd));
  const db = await getDb();
  await db.insert(schema.integrations).values(v);
  revalidatePath(`/clients/${v.clientId}`);
}

export async function updateIntegration(fd: FormData) {
  const me = await requireMember();
  const v = z.object({
    id: uuid, clientId: uuid, status: z.enum(["not_started", "connected", "failing", "disabled"]),
    tested: z.string().optional().transform((x) => x === "1"),
  }).parse(form(fd));
  const db = await getDb();
  await db.update(schema.integrations)
    .set({ status: v.tested ? "connected" : v.status, ...(v.tested ? { lastE2ePassAt: new Date() } : {}) })
    .where(and(eq(schema.integrations.id, v.id), eq(schema.integrations.clientId, v.clientId)));
  if (v.tested) await logActivity(db, { subjectType: "client", subjectId: v.clientId, clientId: v.clientId, kind: "system", actorId: me.id, body: "Integration passed an end-to-end test" });
  revalidatePath(`/clients/${v.clientId}`);
}

export async function toggleAddOn(fd: FormData) {
  await requireMember();
  const v = z.object({ clientId: uuid, addOnId: uuid }).parse(form(fd));
  const db = await getDb();
  const removed = await db.delete(schema.clientAddOns)
    .where(and(eq(schema.clientAddOns.clientId, v.clientId), eq(schema.clientAddOns.addOnId, v.addOnId))).returning();
  if (!removed.length) await db.insert(schema.clientAddOns).values(v);
  revalidatePath(`/clients/${v.clientId}`);
}

/* ───────────────────────── Onboarding ───────────────────────── */

export async function updateTask(fd: FormData) {
  const me = await requireMember();
  const v = z.object({ id: uuid, clientId: uuid, done: z.string().optional(), dueAt: optDate, ownerId: optUuid }).parse(form(fd));
  const db = await getDb();
  const [before] = await db.select().from(schema.onboardingTasks).where(eq(schema.onboardingTasks.id, v.id));
  if (!before || before.clientId !== v.clientId) return;
  const doneAt = v.done === undefined ? before.doneAt : v.done === "1" ? (before.doneAt ?? new Date()) : null;
  await db.update(schema.onboardingTasks).set({ doneAt, dueAt: v.dueAt, ownerId: v.ownerId }).where(eq(schema.onboardingTasks.id, v.id));
  if (Boolean(before.doneAt) !== Boolean(doneAt)) {
    await logActivity(db, { subjectType: "client", subjectId: v.clientId, clientId: v.clientId, kind: "system", actorId: me.id, body: `${doneAt ? "Done" : "Reopened"}: ${before.title}` });
  }
  revalidatePath(`/onboarding/${v.clientId}`);
  revalidatePath("/onboarding");
}

export async function recordTestCall(fd: FormData) {
  await requireMember();
  const v = z.object({
    id: uuid, clientId: uuid, result: z.enum(["pass", "fail", "reset"]), conversationRef: opt(120), notes: opt(1000),
  }).parse(form(fd));
  const db = await getDb();
  await db.update(schema.testCalls).set({
    passed: v.result === "reset" ? null : v.result === "pass",
    testedAt: v.result === "reset" ? null : new Date(),
    conversationRef: v.conversationRef, notes: v.notes,
  }).where(and(eq(schema.testCalls.id, v.id), eq(schema.testCalls.clientId, v.clientId)));
  revalidatePath(`/onboarding/${v.clientId}`);
}

/* ───────────────────────── Settings (admin) ───────────────────────── */

export async function inviteMember(fd: FormData) {
  const me = await requireAdmin();
  const v = z.object({ name: s(120).min(1), email: z.string().trim().toLowerCase().email(), role: z.enum(["admin", "operator"]) }).parse(form(fd));
  const db = await getDb();
  await db.insert(schema.teamMembers).values(v).onConflictDoUpdate({ target: schema.teamMembers.email, set: { name: v.name, role: v.role, active: true } });
  if (supabaseConfigured) {
    const origin = process.env.SITE_URL ?? "";
    const { error } = await supabaseAdmin().auth.admin.inviteUserByEmail(v.email, { redirectTo: `${origin}/auth/set-password` });
    if (error && !/already been registered/i.test(error.message)) redirect(`/settings?error=${encodeURIComponent(error.message)}`);
  }
  await audit(db, me.id, "invite", "team_member", undefined, { email: v.email, role: v.role });
  revalidatePath("/settings");
}

export async function updateMember(fd: FormData) {
  const me = await requireAdmin();
  const v = z.object({ id: uuid, role: z.enum(["admin", "operator"]), active: z.string().optional().transform((x) => x === "on") }).parse(form(fd));
  if (v.id === me.id && (!v.active || v.role !== "admin")) redirect("/settings?error=You+can%E2%80%99t+remove+your+own+admin+access.");
  const db = await getDb();
  await db.update(schema.teamMembers).set({ role: v.role, active: v.active }).where(eq(schema.teamMembers.id, v.id));
  await audit(db, me.id, "update", "team_member", v.id, { role: v.role, active: v.active });
  revalidatePath("/settings");
}

export async function updatePlanPrice(fd: FormData) {
  const me = await requireAdmin();
  const v = z.object({
    id: uuid, monthly: z.coerce.number().min(0), setup: z.coerce.number().min(0),
    overagePerMinute: z.string().optional().transform((x) => (x ? String(Number(x)) : null)),
    overagePerSms: z.string().optional().transform((x) => (x ? String(Number(x)) : null)),
  }).parse(form(fd));
  const db = await getDb();
  await db.update(schema.planPrices).set({ monthly: String(v.monthly), setup: String(v.setup), overagePerMinute: v.overagePerMinute, overagePerSms: v.overagePerSms }).where(eq(schema.planPrices.id, v.id));
  await audit(db, me.id, "update", "plan_price", v.id, v);
  revalidatePath("/settings/plans");
}

export async function addAlertRule(fd: FormData) {
  await requireAdmin();
  const v = z.object({
    event: z.enum(["tool_failure", "urgent_lead", "usage_threshold", "new_deal", "webhook_failure"]),
    channel: z.enum(["slack", "email"]), destination: s(500).min(1),
  }).parse(form(fd));
  if (v.channel === "slack" && !v.destination.startsWith("https://hooks.slack.com/")) redirect("/settings/alerts?error=slack");
  if (v.channel === "email" && !z.string().email().safeParse(v.destination).success) redirect("/settings/alerts?error=email");
  const db = await getDb();
  await db.insert(schema.alertRules).values(v);
  revalidatePath("/settings/alerts");
}

export async function removeAlertRule(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(schema.alertRules).where(eq(schema.alertRules.id, uuid.parse(fd.get("id"))));
  revalidatePath("/settings/alerts");
}

export async function updateTemplate(fd: FormData) {
  await requireAdmin();
  const v = z.object({ id: uuid, subject: s(300).min(1), body: s(20000).min(1) }).parse(form(fd));
  const db = await getDb();
  await db.update(schema.emailTemplates).set({ subject: v.subject, body: v.body }).where(eq(schema.emailTemplates.id, v.id));
  revalidatePath("/settings/templates");
}
