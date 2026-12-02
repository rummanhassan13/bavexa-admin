import Link from "next/link";
import { and, asc, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { LEAD_STATUSES, URGENCIES, ago, leadStatusLabel, urgencyLabel } from "@/lib/format";
import { Empty, PageHeader, Status, type Tone } from "@/components/ui";

export const metadata = { title: "Leads" };

const PAGE = 50;
const statusTone = (s: string): Tone => (s === "new" ? "blue" : s === "booked" ? "green" : s === "contacted" ? "ink" : "neutral");
const urgencyTone = (u: string): Tone => (u === "emergency" ? "danger" : u === "high" ? "ink" : "neutral");

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireMember();
  const p = await searchParams;
  const db = await getDb();
  const page = Math.max(1, Number(p.page) || 1);

  const where: SQL[] = [];
  if (p.client && /^[0-9a-f-]{36}$/i.test(p.client)) where.push(eq(schema.leads.clientId, p.client));
  if (p.status && LEAD_STATUSES.some(([k]) => k === p.status)) where.push(eq(schema.leads.status, p.status as "new"));
  if (p.urgency && URGENCIES.some(([k]) => k === p.urgency)) where.push(eq(schema.leads.urgency, p.urgency as "high"));
  const q = p.q?.trim().slice(0, 80);
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    where.push(or(ilike(schema.leads.name, like), ilike(schema.leads.phone, like), ilike(schema.leads.address, like))!);
  }

  const [rows, clients] = await Promise.all([
    db.select({
      id: schema.leads.id, name: schema.leads.name, phone: schema.leads.phone, issue: schema.leads.issue,
      urgency: schema.leads.urgency, status: schema.leads.status, at: schema.leads.firstContactAt, client: schema.clients.name,
    })
      .from(schema.leads).innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id))
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(schema.leads.firstContactAt))
      .limit(PAGE + 1).offset((page - 1) * PAGE),
    db.select({ id: schema.clients.id, name: schema.clients.name }).from(schema.clients).orderBy(asc(schema.clients.name)),
  ]);
  const hasMore = rows.length > PAGE;
  const filtered = Boolean(where.length);
  const qs = (extra: Record<string, string | number>) => {
    const u = new URLSearchParams(Object.entries({ ...p, ...extra }).filter(([, v]) => v !== undefined && v !== "") as [string, string][]);
    return `/leads?${u}`;
  };

  return (
    <>
      <PageHeader title="Leads" meta="Homeowners captured by every client’s agent." />

      <form className="no-print mb-5 flex flex-wrap items-end gap-2" role="search">
        <label className="w-full sm:w-60">
          <span className="sr-only">Search</span>
          <input className="input" name="q" defaultValue={q} placeholder="Search name, phone, address" />
        </label>
        <label>
          <span className="sr-only">Client</span>
          <select className="select w-auto" name="client" defaultValue={p.client ?? ""}>
            <option value="">All clients</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Status</span>
          <select className="select w-auto" name="status" defaultValue={p.status ?? ""}>
            <option value="">Any status</option>
            {LEAD_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Urgency</span>
          <select className="select w-auto" name="urgency" defaultValue={p.urgency ?? ""}>
            <option value="">Any urgency</option>
            {URGENCIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <button className="btn" type="submit">Filter</button>
        {filtered && <Link className="btn btn-ghost" href="/leads">Clear</Link>}
      </form>

      {rows.length === 0 ? (
        <Empty>{filtered ? "No leads match these filters." : "No leads yet. They appear here as soon as a client’s agent finishes a call."}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Homeowner</th><th>Client</th><th>Issue</th><th>Urgency</th><th>Status</th><th className="text-right">Received</th></tr></thead>
            <tbody>
              {rows.slice(0, PAGE).map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link className="link font-medium" href={`/leads/${l.id}`}>{l.name ?? "Unknown caller"}</Link>
                    {l.phone && <span className="num block text-[12px] text-muted">{l.phone}</span>}
                  </td>
                  <td className="whitespace-nowrap">{l.client}</td>
                  <td className="max-w-[320px] text-muted"><span className="line-clamp-2">{l.issue ?? "—"}</span></td>
                  <td><Status tone={urgencyTone(l.urgency)}>{urgencyLabel(l.urgency)}</Status></td>
                  <td><Status tone={statusTone(l.status)}>{leadStatusLabel(l.status)}</Status></td>
                  <td className="num whitespace-nowrap text-right text-muted">{ago(l.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(page > 1 || hasMore) && (
        <nav className="no-print mt-5 flex justify-between text-[13.5px]" aria-label="Pagination">
          {page > 1 ? <Link className="link" href={qs({ page: page - 1 })}>← Newer</Link> : <span />}
          {hasMore && <Link className="link" href={qs({ page: page + 1 })}>Older →</Link>}
        </nav>
      )}
    </>
  );
}
