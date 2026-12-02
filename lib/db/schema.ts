import { sql } from "drizzle-orm";
import {
  boolean, date, integer, jsonb, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex, index, uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

/* ───────── enums ───────── */
export const roleEnum = pgEnum("team_role", ["admin", "operator"]);
export const currencyEnum = pgEnum("currency", ["USD", "CAD", "GBP", "EUR"]);
export const dealStageEnum = pgEnum("deal_stage", ["demo_requested", "demo_held", "fit_check", "agreement_sent", "won", "lost"]);
export const dealSourceEnum = pgEnum("deal_source", ["site_form", "calcom", "manual", "referral"]);
export const clientStatusEnum = pgEnum("client_status", ["onboarding", "live", "paused", "churned"]);
export const contactRoleEnum = pgEnum("contact_role", ["owner", "office", "escalation", "other"]);
export const integrationTypeEnum = pgEnum("integration_type", ["google_calendar", "google_sheets", "crm", "sms", "website_widget", "other"]);
export const integrationStatusEnum = pgEnum("integration_status", ["not_started", "connected", "failing", "disabled"]);
export const urgencyEnum = pgEnum("urgency", ["low", "normal", "high", "emergency"]);
export const leadStatusEnum = pgEnum("lead_status", ["new", "contacted", "booked", "closed", "spam", "not_fit"]);
export const leadSourceEnum = pgEnum("lead_source", ["call", "sms", "chat", "web_form", "missed_call_textback"]);
export const toolStepEnum = pgEnum("tool_step", ["booking", "crm_write", "sheet_write", "sms", "transfer", "other"]);
export const activitySubjectEnum = pgEnum("activity_subject", ["deal", "client", "lead"]);
export const activityKindEnum = pgEnum("activity_kind", ["email", "sms", "note", "status_change", "system"]);
export const testScenarioEnum = pgEnum("test_scenario", ["leak", "storm", "pricing", "out_of_area", "wants_human"]);
export const alertChannelEnum = pgEnum("alert_channel", ["slack", "email"]);
export const webhookStatusEnum = pgEnum("webhook_status", ["received", "processed", "failed", "ignored"]);

/* ───────── people ───────── */
export const teamMembers = pgTable("team_members", {
  id: id(),
  userId: uuid("user_id").unique(), // auth.users.id once the invite is accepted
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: roleEnum("role").notNull().default("operator"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ───────── catalog ───────── */
export const plans = pgTable("plans", {
  id: text("id").primaryKey(), // "capture" | "convert" | "multi-location"
  name: text("name").notNull(),
  voiceMinutes: integer("voice_minutes").notNull(),
  smsSegments: integer("sms_segments").notNull(),
  phoneLines: integer("phone_lines").notNull(),
  position: integer("position").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const planPrices = pgTable("plan_prices", {
  id: id(),
  planId: text("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
  currency: currencyEnum("currency").notNull(),
  monthly: numeric("monthly", { precision: 10, scale: 2 }).notNull(),
  setup: numeric("setup", { precision: 10, scale: 2 }).notNull(),
  overagePerMinute: numeric("overage_per_minute", { precision: 10, scale: 4 }),
  overagePerSms: numeric("overage_per_sms", { precision: 10, scale: 4 }),
}, (t) => [uniqueIndex("plan_prices_plan_currency").on(t.planId, t.currency)]);

export const addOns = pgTable("add_ons", {
  id: id(),
  name: text("name").notNull().unique(),
  priceLabel: text("price_label").notNull(),
  description: text("description").notNull(),
  active: boolean("active").notNull().default(true),
});

/* ───────── sales ───────── */
export const deals = pgTable("deals", {
  id: id(),
  company: text("company").notNull(),
  contactName: text("contact_name"),
  email: text("email"),
  phone: text("phone"),
  source: dealSourceEnum("source").notNull().default("manual"),
  stage: dealStageEnum("stage").notNull().default("demo_requested"),
  lostReason: text("lost_reason"),
  planInterest: text("plan_interest").references(() => plans.id),
  currency: currencyEnum("currency").notNull().default("USD"),
  isFounding: boolean("is_founding").notNull().default(false),
  ownerId: uuid("owner_id").references(() => teamMembers.id, { onDelete: "set null" }),
  nextAction: text("next_action"),
  nextActionDue: date("next_action_due"),
  notes: text("notes"),
  clientId: uuid("client_id"),
  stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("deals_stage").on(t.stage)]);

/* ───────── clients ───────── */
export const clients = pgTable("clients", {
  id: id(),
  name: text("name").notNull(),
  planId: text("plan_id").notNull().references(() => plans.id),
  currency: currencyEnum("currency").notNull().default("USD"),
  monthlyPrice: numeric("monthly_price", { precision: 10, scale: 2 }).notNull(),
  setupFee: numeric("setup_fee", { precision: 10, scale: 2 }).notNull(),
  isFounding: boolean("is_founding").notNull().default(false),
  status: clientStatusEnum("status").notNull().default("onboarding"),
  timeZone: text("time_zone").notNull().default("America/New_York"),
  businessHours: text("business_hours"),
  serviceArea: text("service_area"),
  website: text("website"),
  contractStart: date("contract_start").notNull().default(sql`current_date`), // billing anniversary
  wentLiveAt: timestamp("went_live_at", { withTimezone: true }),
  dealId: uuid("deal_id").references(() => deals.id, { onDelete: "set null" }),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const clientContacts = pgTable("client_contacts", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: contactRoleEnum("role").notNull().default("other"),
  phone: text("phone"),
  email: text("email"),
  escalationOrder: integer("escalation_order"),
  createdAt: createdAt(),
});

export const clientAddOns = pgTable("client_add_ons", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  addOnId: uuid("add_on_id").notNull().references(() => addOns.id),
  startedAt: date("started_at").notNull().default(sql`current_date`),
}, (t) => [uniqueIndex("client_add_ons_unique").on(t.clientId, t.addOnId)]);

export const agents = pgTable("agents", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  elevenlabsAgentId: text("elevenlabs_agent_id").notNull().unique(),
  name: text("name").notNull(),
  branch: text("branch"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const phoneLines = pgTable("phone_lines", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id").references(() => agents.id, { onDelete: "set null" }),
  e164: text("e164").notNull().unique(),
  provider: text("provider"),
  purpose: text("purpose").notNull().default("main"),
  createdAt: createdAt(),
});

export const integrations = pgTable("integrations", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  type: integrationTypeEnum("type").notNull(),
  provider: text("provider"),
  status: integrationStatusEnum("status").notNull().default("not_started"),
  lastE2ePassAt: timestamp("last_e2e_pass_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ───────── homeowner side ───────── */
export const leads = pgTable("leads", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  name: text("name"),
  phone: text("phone"),
  email: text("email"),
  address: text("address"),
  issue: text("issue"),
  urgency: urgencyEnum("urgency").notNull().default("normal"),
  status: leadStatusEnum("status").notNull().default("new"),
  outcome: text("outcome"),
  source: leadSourceEnum("source").notNull().default("call"),
  qualified: boolean("qualified"),
  assignedTo: uuid("assigned_to").references(() => teamMembers.id, { onDelete: "set null" }),
  firstContactAt: timestamp("first_contact_at", { withTimezone: true }).notNull().defaultNow(),
  firstReplyAt: timestamp("first_reply_at", { withTimezone: true }),
  handledAt: timestamp("handled_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("leads_client_contact").on(t.clientId, t.firstContactAt), index("leads_status").on(t.status)]);

export const conversations = pgTable("conversations", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
  agentId: uuid("agent_id").references(() => agents.id, { onDelete: "set null" }),
  elevenlabsConversationId: text("elevenlabs_conversation_id").notNull().unique(),
  channel: text("channel").notNull().default("phone"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  durationSecs: integer("duration_secs").notNull().default(0),
  callerNumber: text("caller_number"),
  summary: text("summary"),
  transcript: jsonb("transcript").$type<{ role: string; message: string; time?: number }[]>(),
  callSuccessful: text("call_successful"),
  analysis: jsonb("analysis"),
  createdAt: createdAt(),
});

export const toolEvents = pgTable("tool_events", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
  conversationId: uuid("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
  step: toolStepEnum("step").notNull(),
  success: boolean("success").notNull(),
  error: text("error"),
  externalRef: text("external_ref"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  resolvedBy: uuid("resolved_by").references(() => teamMembers.id, { onDelete: "set null" }),
}, (t) => [index("tool_events_unresolved").on(t.success, t.resolvedAt)]);

export const appointments = pgTable("appointments", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  calendarRef: text("calendar_ref"),
  status: text("status").notNull().default("scheduled"),
  createdAt: createdAt(),
});

/* ───────── work ───────── */
export const activities = pgTable("activities", {
  id: id(),
  subjectType: activitySubjectEnum("subject_type").notNull(),
  subjectId: uuid("subject_id").notNull(),
  clientId: uuid("client_id").references(() => clients.id, { onDelete: "cascade" }),
  kind: activityKindEnum("kind").notNull(),
  body: text("body").notNull(),
  actorId: uuid("actor_id").references(() => teamMembers.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("activities_subject").on(t.subjectType, t.subjectId, t.createdAt)]);

export const onboardingTasks = pgTable("onboarding_tasks", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  title: text("title").notNull(),
  position: integer("position").notNull(),
  ownerId: uuid("owner_id").references(() => teamMembers.id, { onDelete: "set null" }),
  dueAt: date("due_at"),
  doneAt: timestamp("done_at", { withTimezone: true }),
}, (t) => [uniqueIndex("onboarding_client_key").on(t.clientId, t.key)]);

export const testCalls = pgTable("test_calls", {
  id: id(),
  clientId: uuid("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  scenario: testScenarioEnum("scenario").notNull(),
  passed: boolean("passed"),
  conversationRef: text("conversation_ref"),
  notes: text("notes"),
  testedAt: timestamp("tested_at", { withTimezone: true }),
}, (t) => [uniqueIndex("test_calls_client_scenario").on(t.clientId, t.scenario)]);

export const emailTemplates = pgTable("email_templates", {
  id: id(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  updatedAt: updatedAt(),
});

export const alertRules = pgTable("alert_rules", {
  id: id(),
  event: text("event").notNull(),
  channel: alertChannelEnum("channel").notNull(),
  destination: text("destination").notNull(),
  enabled: boolean("enabled").notNull().default(true),
});

/* ───────── system ───────── */
export const webhookEvents = pgTable("webhook_events", {
  id: id(),
  source: text("source").notNull(),
  externalId: text("external_id").notNull(),
  payload: jsonb("payload").notNull(),
  status: webhookStatusEnum("status").notNull().default("received"),
  error: text("error"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
}, (t) => [uniqueIndex("webhook_events_source_external").on(t.source, t.externalId)]);

export const auditLog = pgTable("audit_log", {
  id: id(),
  actorId: uuid("actor_id"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: uuid("entity_id"),
  detail: jsonb("detail"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

export type Deal = typeof deals.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type TeamMember = typeof teamMembers.$inferSelect;
