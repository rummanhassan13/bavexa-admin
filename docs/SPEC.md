# BAVEXA Ops Console — v1 Spec

Status: draft for team review · Stack: Next.js 16 + Supabase + Vercel · Last edited: 2026-12-02

## 1. What we're building, and why

BAVEXA is sold as a **managed service**: our team sets up and runs every roofer's AI agent. So the first dashboard is an **internal ops console for the BAVEXA team**, not a SaaS app for roofers.

Roofers already work their leads somewhere else (their CRM, or the Google Sheet on the Capture plan). The console does not compete with that. It is where BAVEXA:

- **watches** every client's agent and catches failures before the roofer does,
- **runs** the sales pipeline and onboarding,
- **reports** results to each client every month.

### Two kinds of "lead" — never mixed

| Term in the app | Who it is | Where it comes from | Table |
|---|---|---|---|
| **Deal** (sales lead) | A roofing company asking for a demo or a founding slot | bavexa.tech contact form, Cal.com bookings, manual entry | `deals` |
| **Lead** (homeowner lead) | A homeowner captured by a client's agent | ElevenLabs post-call webhook, SMS/web chat | `leads` |

Using two different words in the UI ("Deals" vs "Leads") prevents the two from being confused in screens, reports and conversation.

## 2. Decisions for v1

These answer the open questions in the original draft. Items marked **(assumed)** need a confirm from the team before build starts — see §9.

1. **Users:** BAVEXA team only. No roofer logins in v1. **(assumed)**
2. **Leads:** both kinds, kept separate as above.
3. **Email:** log emails/SMS/notes on a timeline and send templated emails via Resend. Not a two-way Gmail-synced inbox.
4. **Where it lives:** a separate Next.js app and Vercel project (e.g. `ops.bavexa.tech`), not routes inside the marketing site. Keeps admin auth, service-role secrets and deploys away from the public site, and avoids the site's locale proxy.
5. **Billing:** stays in Stripe's dashboard. The console stores plan, price and currency for reporting, nothing more.
6. **Prompts and agent config:** stay in ElevenLabs. The console stores the agent ID and links out.

### Out of v1

Self-serve sign-up · billing/invoicing · prompt editing · custom report builder · roofer logins · two-way inbox · CRM status sync-back.

### Later

- **v2 — Client portal:** read-only roofer login showing their leads, bookings and monthly report. Candidate for the $199/mo "Enhanced dashboard" add-on.
- **v3:** CRM status sync-back; branch-level reports for Multi-Location.

## 3. Screens (v1)

### 3.1 Today
The team's morning view. Each item links to the record it's about.
- Urgent homeowner leads not yet handled (urgency = high, status = new, older than X minutes)
- Failed booking or CRM writes, not yet resolved
- Clients at 70 / 90 / 100 % of included **voice minutes** or **SMS segments** this billing period
- New deals (demo requests) in the last 7 days
- Founding slots used, out of 10
- Overdue next actions on deals and onboarding tasks

### 3.2 Pipeline (Deals)
Stages: **Demo requested → Demo held → Fit check → Agreement sent → Won / Lost** (Lost requires a reason).
- Board and list views
- Each deal: company, contact, plan of interest, currency, source, notes, one **next action with a due date**, owner, and its timeline (emails, notes, stage changes)
- Moving a deal to **Won** creates the client record and starts onboarding (§3.4)
- Won deals flagged "founding" feed the public **founding-slot counter** on bavexa.tech (read-only endpoint, cached)

### 3.3 Clients
One page per roofer:
- Plan, currency, monthly price, setup fee, founding price (if any), add-ons, billing-period start day
- Contacts with roles (owner, office, escalation) and escalation phone numbers
- Business hours (with time zone) and service area
- Agents (ElevenLabs agent ID) and phone lines
- Integrations (calendar, CRM, Sheet, SMS…), each with **status** and **date it last passed an end-to-end test**
- Usage this period vs. included (minutes, SMS segments)
- Timeline

### 3.4 Onboarding
A checklist created from a template when a deal is won. Each task has an owner, due date and done date.
1. Agreement signed
2. Setup fee paid
3. Intake form sent → completed (roofer fills in a tokenised link, no login)
4. Knowledge base built
5. Agent configured, phone line assigned
6. Integrations connected and tested
7. Five test calls, each recorded pass/fail with the conversation ID: **leak, storm, pricing, out of area, wants a human**
8. Go live; founder line opened
9. Landing page live (if included / purchased) — 60-day claim window starts
10. Feedback calls at month 1, 2 and 3
11. Case study at 60–90 days

### 3.5 Leads (homeowner)
Every homeowner lead across all clients. Filter by client, status, urgency, date, source; search by name/phone.
Each lead shows: summary, contact details, address, issue, urgency, outcome, transcript, recording link, booking result, and **each tool step with success/failure** (booking, CRM write, SMS, transfer).
Actions: change status, assign to a team member, add a note, mark a failed step as resolved.
Statuses: **new → contacted → booked → closed**, plus **spam / not a fit**.

### 3.6 Reports (per client, per month)
Each metric has a written definition (see `IMPLEMENTATION_PLAN.md` §5) so numbers are reproducible.
- Inquiries (calls + SMS + chat)
- Median time to first reply
- % qualified, % booked
- Urgent escalations (transfers)
- Missed calls recovered (text-back that led to a conversation)
- Tool-step failures
- Voice minutes and SMS segments used vs. included
- **Export** as the monthly review (PDF)

### 3.7 Settings
- Team members and roles (**admin**, **operator**)
- Alert destinations (Slack webhook and/or email) and which events alert
- Plan catalog: plans × currencies, included minutes / SMS / lines, overage rates, add-ons — seeded from `content/pricing.ts` and `content/add-ons.ts`
- Email templates

## 4. Timeline

Every deal and every client has one timeline: emails sent, SMS, notes, stage/status changes, onboarding events, failures. Templated emails are sent from the timeline via Resend and logged there. It is not an inbox.

## 5. How data gets in

| Source | Path | Result |
|---|---|---|
| ElevenLabs post-call webhook | `POST /api/webhooks/elevenlabs` (HMAC-verified) | Upserts conversation; creates/updates lead from the agent's data-collection fields; adds usage |
| Tool steps (booking, CRM, SMS) | `POST /api/webhooks/tool-events` from the automation layer (shared secret) | Saves success/failure per step on the lead; failures alert |
| bavexa.tech contact form | Site's existing `LEAD_WEBHOOK_URL` → `POST /api/webhooks/site-contact` | Creates a deal |
| Cal.com bookings | `POST /api/webhooks/calcom` | Creates/advances a deal to "Demo requested/held" |
| Intake form | Public tokenised page in the console | Fills client profile; ticks onboarding task |

The client is identified on inbound events by **ElevenLabs agent ID** or **phone number**, both stored on the client.

## 6. Data model (summary)

Every row that belongs to a client carries `client_id` from day one, so the v2 portal only needs new access rules, not a migration.

Core: `team_members`, `clients`, `client_contacts`, `deals`, `deal_contacts`
Agent & delivery: `agents`, `phone_lines`, `integrations`
Homeowner side: `leads`, `conversations`, `tool_events`, `appointments`
Work: `activities` (timeline), `onboarding_tasks`, `test_calls`
Usage: `usage_periods`
Config: `plans`, `plan_prices`, `add_ons`, `client_add_ons`, `email_templates`, `alert_rules`
System: `webhook_events` (raw inbound log, idempotency), `audit_log`

Full columns in `IMPLEMENTATION_PLAN.md` §3.

## 7. Security and privacy

- Invite-only login: admins invite team members by email; they sign in with email and password (Supabase Auth). Public sign-up disabled.
- All data access goes through the console's server over a direct Postgres connection. Row Level Security is on for every table with no policies, so Supabase's public API exposes nothing. The service-role key is used only to send invites, never in the browser.
- Every webhook verifies a signature or secret, rejects stale timestamps, and is idempotent on the provider's event/conversation ID.
- Transcripts, phone numbers and addresses are personal data. Store recording **links**, not audio. Set a retention period (proposed: transcripts 24 months) and a delete-on-request path.
- `audit_log` records who changed what.

## 8. Success criteria for v1

- A failed booking or CRM write appears on **Today** and in Slack within 2 minutes of the call ending.
- No homeowner lead is lost: every post-call webhook is stored raw before processing, and can be reprocessed.
- A monthly review for any client can be exported in under a minute.
- Onboarding for a new client is tracked end-to-end without a spreadsheet.

## 9. Answers to the open questions (2026-12-02)

1. **Automation layer:** n8n. Booking, CRM and Sheet workflows will be built in n8n, and each workflow posts its step result to `POST /api/webhooks/tool-events`.
2. **Live clients:** none yet. No backfill needed.
3. **SMS provider:** undecided (likely Twilio). SMS usage is stored as segments and can be wired up later.
4. **Billing period:** each client's contract anniversary. Usage periods start on the contract start day each month.
5. **Login:** no Google Workspace. Admins invite team members by email; they sign in with email and password.
6. **Recording consent:** regions undecided; clients may be anywhere in the US and Canada. Treat every call as two-party consent: agents disclose recording, and the console stores recording links only.
