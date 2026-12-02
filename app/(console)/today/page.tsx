import Link from "next/link";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, notInArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { clientUsage } from "@/lib/usage";
import { STEP_LABELS, ago, daysAgo, shortDate, stageLabel, todayISO, urgencyLabel } from "@/lib/format";
import { Empty, Meter, PageHeader, Section, Status } from "@/components/ui";
import { resolveToolEvent } from "../actions";

export const metadata = { title: "Today" };

const FOUNDING_SLOTS = 10;

export default async function TodayPage() {
  const me = await requireMember();
  const db = await getDb();
  const today = todayISO();
  const weekAgo = daysAgo(7);

  const [urgent, failures, newDeals, overdueDeals, overdueTasks, founding, liveClients] = await Promise.all([
    db.select({ id: schema.leads.id, name: schema.leads.name, issue: schema.leads.issue, urgency: schema.leads.urgency, at: schema.leads.firstContactAt, client: schema.clients.name })
      .from(schema.leads).innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id))
      .where(and(eq(schema.leads.status, "new"), inArray(schema.leads.urgency, ["high", "emergency"])))
      .orderBy(asc(schema.leads.firstContactAt)).limit(25),
    db.select({ id: schema.toolEvents.id, step: schema.toolEvents.step, error: schema.toolEvents.error, at: schema.toolEvents.occurredAt, leadId: schema.toolEvents.leadId, client: schema.clients.name })
      .from(schema.toolEvents).innerJoin(schema.clients, eq(schema.toolEvents.clientId, schema.clients.id))
      .where(and(eq(schema.toolEvents.success, false), isNull(schema.toolEvents.resolvedAt)))
      .orderBy(desc(schema.toolEvents.occurredAt)).limit(25),
    db.select().from(schema.deals).where(gte(schema.deals.createdAt, weekAgo)).orderBy(desc(schema.deals.createdAt)).limit(10),
    db.select().from(schema.deals)
      .where(and(isNotNull(schema.deals.nextActionDue), lt(schema.deals.nextActionDue, today), notInArray(schema.deals.stage, ["won", "lost"])))
      .orderBy(asc(schema.deals.nextActionDue)),
    db.select({ id: schema.onboardingTasks.id, title: schema.onboardingTasks.title, dueAt: schema.onboardingTasks.dueAt, clientId: schema.clients.id, client: schema.clients.name })
      .from(schema.onboardingTasks).innerJoin(schema.clients, eq(schema.onboardingTasks.clientId, schema.clients.id))
      .where(and(isNull(schema.onboardingTasks.doneAt), isNotNull(schema.onboardingTasks.dueAt), lt(schema.onboardingTasks.dueAt, today)))
      .orderBy(asc(schema.onboardingTasks.dueAt)),
    db.select({ id: schema.clients.id }).from(schema.clients).where(and(eq(schema.clients.isFounding, true), ne(schema.clients.status, "churned"))),
    db.select().from(schema.clients).where(eq(schema.clients.status, "live")),
  ]);

  const usage = (await Promise.all(liveClients.map(async (c) => ({ client: c, usage: await clientUsage(db, c) }))))
    .filter((u) => u.usage.pct >= 70)
    .sort((a, b) => b.usage.pct - a.usage.pct);

  const overdue = overdueDeals.length + overdueTasks.length;
  const attention = urgent.length + failures.length + usage.length + overdue;
  const greeting = new Date().getHours() < 12 ? "Good morning" : "Hello";

  return (
    <>
      <PageHeader
        title="Today"
        meta={
          <>
            {greeting}, {me.name.split(" ")[0]}. {attention === 0 ? "Nothing needs attention right now." : `${attention} ${attention === 1 ? "thing needs" : "things need"} attention.`}
            <span className="mx-2 text-line">|</span>
            Founding slots <span className="num text-ink">{founding.length}/{FOUNDING_SLOTS}</span> used
          </>
        }
      />

      <Section title="Urgent leads not handled" count={urgent.length}>
        {urgent.length === 0 ? <Empty>No urgent homeowner leads waiting.</Empty> : (
          <table className="table">
            <thead><tr><th>Homeowner</th><th>Client</th><th>Issue</th><th>Urgency</th><th className="text-right">Waiting</th></tr></thead>
            <tbody>
              {urgent.map((l) => (
                <tr key={l.id}>
                  <td><Link className="link" href={`/leads/${l.id}`}>{l.name ?? "Unknown caller"}</Link></td>
                  <td>{l.client}</td>
                  <td className="max-w-[340px] truncate text-muted">{l.issue ?? "—"}</td>
                  <td><Status tone={l.urgency === "emergency" ? "danger" : "ink"}>{urgencyLabel(l.urgency)}</Status></td>
                  <td className="num text-right text-muted">{ago(l.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Failed bookings and CRM writes" count={failures.length}>
        {failures.length === 0 ? <Empty>Every booking, CRM and sheet write succeeded.</Empty> : (
          <table className="table">
            <thead><tr><th>Step</th><th>Client</th><th>Error</th><th>When</th><th /></tr></thead>
            <tbody>
              {failures.map((f) => (
                <tr key={f.id}>
                  <td><Status tone="danger">{STEP_LABELS[f.step]}</Status></td>
                  <td>{f.client}</td>
                  <td className="max-w-[360px] text-muted">
                    {f.leadId ? <Link className="link" href={`/leads/${f.leadId}`}>{f.error ?? "No error message"}</Link> : (f.error ?? "No error message")}
                  </td>
                  <td className="num whitespace-nowrap text-muted">{ago(f.at)}</td>
                  <td className="text-right">
                    <form action={resolveToolEvent}>
                      <input type="hidden" name="id" value={f.id} />
                      <input type="hidden" name="path" value="/today" />
                      <button className="btn btn-sm" type="submit">Resolve</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section title="Clients near their minutes" count={usage.length}>
          {usage.length === 0 ? <Empty>All live clients are under 70% of their included minutes.</Empty> : (
            <ul className="divide-y divide-line-soft">
              {usage.map(({ client, usage: u }) => (
                <li key={client.id} className="flex items-center justify-between gap-6 py-3">
                  <Link className="link" href={`/clients/${client.id}`}>{client.name}</Link>
                  <div className="w-56"><Meter used={u.minutes} included={u.includedMinutes} unit="min" /></div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="New demo requests" count={newDeals.length} action={<Link className="link text-[13px]" href="/pipeline">Pipeline</Link>}>
          {newDeals.length === 0 ? <Empty>No new deals this week.</Empty> : (
            <ul className="divide-y divide-line-soft">
              {newDeals.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-4 py-2.5">
                  <Link className="link" href={`/pipeline/${d.id}`}>{d.company}</Link>
                  <span className="text-[13px] text-muted">{stageLabel(d.stage)} · <span className="num">{ago(d.createdAt)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Section title="Overdue" count={overdue}>
        {overdue === 0 ? <Empty>Nothing overdue.</Empty> : (
          <ul className="divide-y divide-line-soft">
            {overdueDeals.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-4 py-2.5">
                <span><Link className="link" href={`/pipeline/${d.id}`}>{d.company}</Link> <span className="text-muted">— {d.nextAction ?? "Next action"}</span></span>
                <span className="num text-[13px] text-danger">due {shortDate(d.nextActionDue)}</span>
              </li>
            ))}
            {overdueTasks.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-4 py-2.5">
                <span><Link className="link" href={`/onboarding/${t.clientId}`}>{t.client}</Link> <span className="text-muted">— {t.title}</span></span>
                <span className="num text-[13px] text-danger">due {shortDate(t.dueAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
