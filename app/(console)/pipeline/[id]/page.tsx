import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { CURRENCIES, STAGES, money, shortDate, stageLabel, todayISO } from "@/lib/format";
import { DealFields } from "@/components/DealForm";
import { Timeline } from "@/components/Timeline";
import { Field, PageHeader, Section, Status } from "@/components/ui";
import { moveDeal, updateDeal, winDeal } from "../../actions";

export default async function DealPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ win?: string }> }) {
  const me = await requireMember();
  const { id } = await params;
  const { win } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [deal] = await db.select().from(schema.deals).where(eq(schema.deals.id, id));
  if (!deal) notFound();
  const [plans, prices, team] = await Promise.all([
    db.select().from(schema.plans).orderBy(asc(schema.plans.position)),
    db.select().from(schema.planPrices),
    db.select().from(schema.teamMembers).where(eq(schema.teamMembers.active, true)),
  ]);
  const closed = deal.stage === "won" || deal.stage === "lost";
  const defaultPlan = deal.planInterest ?? plans[0]?.id;
  const defaultPrice = prices.find((p) => p.planId === defaultPlan && p.currency === deal.currency);

  return (
    <>
      <PageHeader
        title={deal.company}
        meta={<><Link className="link" href="/pipeline">Pipeline</Link> · <Status tone={deal.stage === "won" ? "green" : deal.stage === "lost" ? "neutral" : "blue"}>{stageLabel(deal.stage)}</Status> · created {shortDate(deal.createdAt)}</>}
        actions={deal.clientId ? <Link className="btn" href={`/clients/${deal.clientId}`}>Open client</Link> : undefined}
      />

      {!closed && (
        <div className="no-print mb-8 flex flex-wrap items-center gap-1.5">
          {STAGES.filter(([k]) => k !== "lost").map(([key, label]) => (
            <form key={key} action={moveDeal}>
              <input type="hidden" name="id" value={deal.id} />
              <input type="hidden" name="stage" value={key} />
              <button type="submit" disabled={deal.stage === key}
                className={`btn btn-sm ${deal.stage === key ? "border-ink bg-ink text-white disabled:opacity-100" : ""}`}>
                {label}
              </button>
            </form>
          ))}
          <details className="relative ml-1">
            <summary className="btn btn-sm btn-ghost list-none">Mark lost…</summary>
            <form action={moveDeal} className="absolute z-10 mt-1 w-72 rounded-md border border-line bg-canvas p-3 shadow-[0_8px_30px_rgba(13,17,23,.08)]">
              <input type="hidden" name="id" value={deal.id} />
              <input type="hidden" name="stage" value="lost" />
              <Field label="Reason"><input className="input" name="lostReason" required placeholder="e.g. Price, timing, went with competitor" /></Field>
              <button className="btn btn-sm mt-2" type="submit">Mark lost</button>
            </form>
          </details>
        </div>
      )}

      {win === "1" && !closed && (
        <Section title="Mark as won" className="rounded-lg border border-line bg-paper p-5">
          <p className="mb-4 text-[13.5px] text-muted">This creates the client, copies the contact and starts the onboarding checklist.</p>
          <form action={winDeal} className="grid gap-4 sm:grid-cols-3">
            <input type="hidden" name="id" value={deal.id} />
            <Field label="Plan">
              <select className="select" name="planId" defaultValue={defaultPlan}>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Currency">
              <select className="select" name="currency" defaultValue={deal.currency}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
            </Field>
            <Field label="Contract start" hint="Usage resets on this day each month.">
              <input className="input" type="date" name="contractStart" defaultValue={todayISO()} required />
            </Field>
            <Field label="Monthly price" hint={deal.isFounding ? "Founding price, if different." : undefined}>
              <input className="input num" type="number" step="1" min="0" name="monthlyPrice" defaultValue={defaultPrice?.monthly ? Number(defaultPrice.monthly) : ""} required />
            </Field>
            <Field label="Setup fee"><input className="input num" type="number" step="1" min="0" name="setupFee" defaultValue={defaultPrice?.setup ? Number(defaultPrice.setup) : ""} required /></Field>
            <Field label="Client time zone">
              <select className="select" name="timeZone" defaultValue="America/New_York">
                {["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "America/Toronto", "America/Winnipeg", "America/Edmonton", "America/Vancouver", "America/Halifax", "America/St_Johns", "Europe/London"].map((z) => <option key={z}>{z}</option>)}
              </select>
            </Field>
            <div className="flex gap-2 sm:col-span-3">
              <button className="btn btn-primary" type="submit">Create client and start onboarding</button>
              <Link className="btn btn-ghost" href={`/pipeline/${deal.id}`}>Cancel</Link>
            </div>
          </form>
        </Section>
      )}

      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Section title="Details">
          {deal.stage === "lost" && <p className="mb-4 text-[13.5px]"><span className="text-muted">Lost because:</span> {deal.lostReason}</p>}
          {defaultPrice && !closed && (
            <p className="mb-4 text-[13px] text-muted">
              List price for {plans.find((p) => p.id === defaultPlan)?.name}: <span className="num text-ink">{money(defaultPrice.monthly, deal.currency)}/mo</span> + <span className="num text-ink">{money(defaultPrice.setup, deal.currency)}</span> setup
            </p>
          )}
          <form key={deal.updatedAt.toISOString()} action={updateDeal} className="mt-3">
            <input type="hidden" name="id" value={deal.id} />
            <DealFields deal={deal} plans={plans} team={team} />
            <button className="btn mt-4" type="submit">Save changes</button>
          </form>
        </Section>
        <Timeline
          subjectType="deal" subjectId={deal.id} path={`/pipeline/${deal.id}`} email={deal.email}
          vars={{ first_name: deal.contactName?.split(" ")[0] ?? "there", company: deal.company, sender_name: me.name }}
        />
      </div>
    </>
  );
}
