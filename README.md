# BAVEXA Ops

The internal console where the BAVEXA team runs sales, onboarding, client agents and monthly reports.
Spec: [docs/SPEC.md](docs/SPEC.md).

Next.js 16 · Supabase (Postgres + Auth) · Drizzle ORM · Tailwind 4 · deployed on Vercel as its own project.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:3100
```

With no `.env.local`, the app uses an embedded Postgres in `.pglite/` (created and seeded on first request) and signs you in as a local admin. Delete `.pglite/` to start fresh. This mode is impossible in production: without `DATABASE_URL` the app refuses to start.

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## How data access works

- All reads and writes go through the server (`lib/db`, Drizzle) over a direct Postgres connection. Nothing in the browser talks to Supabase's data API.
- Migration `0001_rls.sql` turns on Row Level Security with no policies on every table, so Supabase's public API exposes nothing even if the anon key leaks.
- Supabase is used for **Auth only**. Who may do what is checked in `lib/auth.ts` (`requireMember`, `requireAdmin`) on every page and server action; `proxy.ts` only redirects signed-out visitors.
- Every client-owned row has `client_id`, so a roofer portal later needs access rules, not a migration.

## Set up Supabase (once)

1. Create a Supabase project (US region).
2. **Database:** open **SQL Editor**, paste all of [`supabase/setup.sql`](supabase/setup.sql) and run it. It creates the tables, turns on RLS, records the migrations and seeds plans, add-ons and email templates. Then run the commented `INSERT INTO team_members …` line at the bottom with your name and email.
   (Alternative from a terminal, with the *session* connection string: `npm run db:migrate` then `npm run db:seed`.)
   For Vercel's `DATABASE_URL`, use the *transaction pooler* string (port 6543).
   After adding a migration later, regenerate the file with `npx tsx scripts/setup-sql.ts`, but apply it with `npm run db:migrate`.
3. **Auth → Providers:** keep Email on. **Auth → Sign In / Up:** turn **off** "Allow new users to sign up" (accounts are invite-only).
4. **Auth → URL configuration:** Site URL = `https://ops.bavexa.tech`; add it to Redirect URLs.
5. **Auth → Email templates:** change the links so they land on the console:
   - Invite user: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/auth/set-password`
   - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/auth/set-password`
6. Invite the first admin from **Auth → Users → Invite** (same email as `BOOTSTRAP_ADMIN_EMAIL`). Everyone after that is invited from **Settings → Team** in the console.
7. Set up custom SMTP (e.g. Resend) under **Auth → SMTP** so invite emails don't hit Supabase's low default limit.

## Deploy on Vercel

Import this repo as a new Vercel project (framework: Next.js, root directory: the repo root). Add every variable from `.env.example` before the first deploy — without `DATABASE_URL` the app will not start. Domain: `ops.bavexa.tech`.

## Connecting the data sources

| Source | Endpoint | Auth |
|---|---|---|
| ElevenLabs post-call webhook (transcription) | `POST /api/webhooks/elevenlabs` | HMAC, `ELEVENLABS_WEBHOOK_SECRET` |
| n8n (after each booking / CRM / sheet / SMS step) | `POST /api/webhooks/tool-events` | header `X-Bavexa-Webhook-Secret: TOOL_EVENTS_SECRET` |
| bavexa.tech contact form | `POST /api/webhooks/site-contact` | header `X-Bavexa-Webhook-Secret` (site's `LEAD_WEBHOOK_SECRET`) |
| bavexa.tech founding counter | `GET /api/public/founding-slots` | public, count only |

**Point the website at it:** on the marketing site's Vercel project set `LEAD_WEBHOOK_URL=https://ops.bavexa.tech/api/webhooks/site-contact` and `LEAD_WEBHOOK_SECRET` = the console's `SITE_CONTACT_SECRET`.

**ElevenLabs agents:** link each agent to its client on the client page (agent ID). In each agent's *Analysis → Data collection*, use exactly these field names: `name`, `phone`, `email`, `address`, `issue`, `urgency` (low / normal / high / emergency), `outcome`, `qualified` (boolean). Unknown agents are logged as failed webhook events and alerted.

**n8n tool-event body:**
```json
{
  "event_id": "{{$execution.id}}-crm",
  "conversation_id": "<ElevenLabs conversation_id>",
  "step": "booking | crm_write | sheet_write | sms | transfer | other",
  "success": false,
  "error": "JobNimbus API 401: token expired",
  "external_ref": "optional id in the other system",
  "appointment": { "starts_at": "2026-12-04T15:00:00Z", "calendar_ref": "optional" }
}
```
`event_id` must be unique per step; repeats are ignored. Send `agent_id` instead of `conversation_id` if the step isn't tied to a call.

Every webhook stores the raw payload in `webhook_events` before processing, so nothing is lost if processing fails.

## Not built yet

- SMS usage (no provider chosen yet); Cal.com webhook; scheduled usage-threshold alerts (usage shows live on Today and Clients); intake form link; data retention job.
