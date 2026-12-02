import Link from "next/link";
import { desc, inArray } from "drizzle-orm";
import { Plus } from "lucide-react";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { STAGES, ago, shortDate, todayISO } from "@/lib/format";
import { Empty, PageHeader, Tabs } from "@/components/ui";

export const metadata = { title: "Pipeline" };

const OPEN = STAGES.slice(0, 4);

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireMember();
  const { view = "open" } = await searchParams;
  const db = await getDb();
  const closed = view === "won" || view === "lost";
  const deals = await db.select().from(schema.deals)
    .where(inArray(schema.deals.stage, closed ? [view] : OPEN.map(([k]) => k)))
    .orderBy(desc(schema.deals.updatedAt));
  const today = todayISO();

  return (
    <>
      <PageHeader
        title="Pipeline"
        meta="Roofing companies we’re selling to."
        actions={<Link className="btn btn-primary" href="/pipeline/new"><Plus size={15} aria-hidden /> New deal</Link>}
      />
      <Tabs current={`/pipeline?view=${view}`} items={[
        { href: "/pipeline?view=open", label: "Open" },
        { href: "/pipeline?view=won", label: "Won" },
        { href: "/pipeline?view=lost", label: "Lost" },
      ]} />

      {closed ? (
        deals.length === 0 ? <Empty>No {view} deals yet.</Empty> : (
          <table className="table">
            <thead><tr><th>Company</th><th>Contact</th><th>{view === "lost" ? "Reason" : "Founding"}</th><th className="text-right">Closed</th></tr></thead>
            <tbody>
              {deals.map((d) => (
                <tr key={d.id}>
                  <td><Link className="link" href={`/pipeline/${d.id}`}>{d.company}</Link></td>
                  <td className="text-muted">{d.contactName ?? "—"}</td>
                  <td className="text-muted">{view === "lost" ? (d.lostReason ?? "—") : d.isFounding ? "Yes" : "No"}</td>
                  <td className="num text-right text-muted">{shortDate(d.stageChangedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {OPEN.map(([stage, label]) => {
            const column = deals.filter((d) => d.stage === stage);
            return (
              <section key={stage} className="min-w-0">
                <h2 className="mb-2 flex items-baseline justify-between border-b border-line pb-2 text-[13px] font-semibold">
                  {label}<span className="num font-normal text-muted">{column.length}</span>
                </h2>
                <ul className="space-y-2">
                  {column.map((d) => {
                    const overdue = d.nextActionDue && d.nextActionDue < today;
                    return (
                      <li key={d.id}>
                        <Link href={`/pipeline/${d.id}`} className="block rounded-md border border-line bg-white px-3 py-2.5 transition-colors hover:border-[#c4c9d1]">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-[13.5px] font-medium">{d.company}</span>
                            {d.isFounding && <span className="shrink-0 text-[11px] font-medium text-blue-dark">Founding</span>}
                          </span>
                          <span className="mt-1 block truncate text-[12.5px] text-muted">{d.nextAction ?? "No next action"}</span>
                          <span className={`num mt-1 block text-[12px] ${overdue ? "text-danger" : "text-muted"}`}>
                            {d.nextActionDue ? `${overdue ? "Overdue · " : "Due "}${shortDate(d.nextActionDue)}` : `In stage ${ago(d.stageChangedAt).replace(" ago", "")}`}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                  {column.length === 0 && <li className="py-3 text-[13px] text-muted">—</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
