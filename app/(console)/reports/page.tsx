import Link from "next/link";
import { and, asc, eq, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { currentPeriod, shortDate } from "@/lib/format";
import { PrintButton } from "@/components/PrintButton";
import { Empty, Meter, PageHeader, Section } from "@/components/ui";

export const metadata = { title: "Reports" };

function periods(contractStart: string, n = 6) {
  const list: { start: Date; end: Date }[] = [];
  let at = new Date();
  for (let i = 0; i < n; i++) {
    const p = currentPeriod(contractStart, at);
    if (p.end <= new Date(`${contractStart}T00:00:00Z`)) break;
    list.push(p);
    at = new Date(p.start.getTime() - 86400_000);
  }
  return list;
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const mins = (secs: number | null) => (secs === null ? "—" : secs < 60 ? `${Math.round(secs)}s` : `${Math.round(secs / 60)}m`);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ client?: string; period?: string }> }) {
  await requireMember();
  const p = await searchParams;
  const db = await getDb();
  const clients = await db.select().from(schema.clients).where(inArray(schema.clients.status, ["live", "onboarding", "paused"])).orderBy(asc(schema.clients.name));
  const client = clients.find((c) => c.id === p.client) ?? clients[0];

  if (!client) {
    return (<><PageHeader title="Reports" /><Empty>No clients to report on yet.</Empty></>);
  }

  const options = periods(client.contractStart);
  const idx = Math.min(Math.max(Number(p.period) || 0, 0), Math.max(options.length - 1, 0));
  const period = options[idx] ?? currentPeriod(client.contractStart);
  const inPeriod = (col: AnyPgColumn) => and(gte(col, period.start), lt(col, period.end));
  const [plan] = await db.select().from(schema.plans).where(eq(schema.plans.id, client.planId));

  const [leadStats] = await db.select({
    inquiries: sql<number>`count(*)::int`,
    qualified: sql<number>`count(*) filter (where ${schema.leads.qualified})::int`,
    recovered: sql<number>`count(*) filter (where ${schema.leads.source} = 'missed_call_textback' and ${schema.leads.status} not in ('new','spam'))::int`,
    medianReply: sql<number | null>`percentile_cont(0.5) within group (order by extract(epoch from (${schema.leads.firstReplyAt} - ${schema.leads.firstContactAt})))`,
  }).from(schema.leads).where(and(eq(schema.leads.clientId, client.id), inPeriod(schema.leads.firstContactAt)));

  const [booked] = await db.select({ n: sql<number>`count(distinct ${schema.appointments.leadId})::int` })
    .from(schema.appointments).where(and(eq(schema.appointments.clientId, client.id), isNotNull(schema.appointments.leadId), inPeriod(schema.appointments.createdAt)));

  const [steps] = await db.select({
    transfers: sql<number>`count(*) filter (where ${schema.toolEvents.step} = 'transfer' and ${schema.toolEvents.success})::int`,
    failures: sql<number>`count(*) filter (where not ${schema.toolEvents.success})::int`,
    total: sql<number>`count(*)::int`,
  }).from(schema.toolEvents).where(and(eq(schema.toolEvents.clientId, client.id), inPeriod(schema.toolEvents.occurredAt)));

  const [voice] = await db.select({ secs: sql<number>`coalesce(sum(${schema.conversations.durationSecs}),0)::int`, calls: sql<number>`count(*)::int` })
    .from(schema.conversations).where(and(eq(schema.conversations.clientId, client.id), inPeriod(schema.conversations.startedAt)));

  const inquiries = leadStats?.inquiries ?? 0;
  const label = (x: { start: Date; end: Date }) => `${shortDate(x.start)} – ${shortDate(new Date(x.end.getTime() - 86400_000))}`;

  const rows: [string, string, string][] = [
    ["Inquiries", String(inquiries), "Homeowner leads first contacted in the period (calls, SMS, chat)"],
    ["Calls handled", String(voice?.calls ?? 0), "Agent conversations in the period"],
    ["Median time to first reply", mins(leadStats?.medianReply ?? null), "From first contact to first reply; calls answered live count as 0"],
    ["Qualified", `${leadStats?.qualified ?? 0} · ${pct(leadStats?.qualified ?? 0, inquiries)}`, "Leads the agent marked as qualified"],
    ["Booked", `${booked?.n ?? 0} · ${pct(booked?.n ?? 0, inquiries)}`, "Leads with an inspection booked in the period"],
    ["Urgent escalations", String(steps?.transfers ?? 0), "Successful live transfers to the roofer"],
    ["Missed calls recovered", String(leadStats?.recovered ?? 0), "Missed-call text-backs that turned into a conversation"],
    ["Tool-step failures", `${steps?.failures ?? 0} of ${steps?.total ?? 0}`, "Booking, CRM, sheet or SMS steps that failed"],
  ];

  return (
    <>
      <PageHeader
        title={`Monthly review · ${client.name}`}
        meta={<span className="num">{label(period)}</span>}
        actions={<PrintButton />}
      />
      <form className="no-print mb-8 flex flex-wrap items-end gap-2">
        <label><span className="sr-only">Client</span>
          <select className="select w-auto" name="client" defaultValue={client.id}>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label><span className="sr-only">Period</span>
          <select className="select w-auto" name="period" defaultValue={String(idx)}>
            {options.map((o, i) => <option key={i} value={i}>{i === 0 ? `Current · ${label(o)}` : label(o)}</option>)}
          </select>
        </label>
        <button className="btn" type="submit">Show</button>
      </form>

      <Section title="Results">
        <table className="table">
          <tbody>
            {rows.map(([k, v, d]) => (
              <tr key={k}>
                <td className="w-56 font-medium">{k}</td>
                <td className="num w-40 text-[15px]">{v}</td>
                <td className="text-[12.5px] text-muted">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Usage">
        <div className="mt-3 grid gap-8 sm:grid-cols-2">
          <Meter used={Math.ceil((voice?.secs ?? 0) / 60)} included={plan?.voiceMinutes ?? 0} unit="voice min" />
          <p className="text-[13px] text-muted">SMS segments: not tracked yet (no SMS provider connected).</p>
        </div>
      </Section>

      <p className="no-print text-[12.5px] text-muted">
        “Save as PDF” opens the print dialog; choose “Save as PDF”. <Link className="link" href={`/clients/${client.id}`}>Client page</Link>
      </p>
    </>
  );
}
