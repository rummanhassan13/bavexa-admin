import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { Plus } from "lucide-react";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { clientUsage } from "@/lib/usage";
import { money, shortDate } from "@/lib/format";
import { Empty, Meter, PageHeader, Status, type Tone } from "@/components/ui";

export const metadata = { title: "Clients" };

const tone: Record<string, Tone> = { live: "green", onboarding: "blue", paused: "neutral", churned: "neutral" };

export default async function ClientsPage() {
  await requireMember();
  const db = await getDb();
  const rows = await db.select({ client: schema.clients, plan: schema.plans.name })
    .from(schema.clients).innerJoin(schema.plans, eq(schema.clients.planId, schema.plans.id))
    .orderBy(asc(schema.clients.name));
  const usage = await Promise.all(rows.map((r) => (r.client.status === "live" ? clientUsage(db, r.client) : null)));

  return (
    <>
      <PageHeader
        title="Clients"
        meta="Roofing companies we run agents for."
        actions={<Link className="btn btn-primary" href="/clients/new"><Plus size={15} aria-hidden /> New client</Link>}
      />
      {rows.length === 0 ? (
        <Empty>No clients yet. Clients are created when a deal is marked won, or you can add one directly.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Client</th><th>Plan</th><th>Status</th><th>Monthly</th><th>Renews</th><th>Minutes this period</th></tr></thead>
            <tbody>
              {rows.map(({ client, plan }, i) => (
                <tr key={client.id}>
                  <td>
                    <Link className="link font-medium" href={`/clients/${client.id}`}>{client.name}</Link>
                    {client.isFounding && <span className="ml-2 text-[11px] font-medium text-blue-dark">Founding</span>}
                  </td>
                  <td>{plan}</td>
                  <td><Status tone={tone[client.status]}>{client.status[0].toUpperCase() + client.status.slice(1)}</Status></td>
                  <td className="num">{money(client.monthlyPrice, client.currency)}</td>
                  <td className="num text-muted">{usage[i] ? shortDate(usage[i]!.periodEnd) : "—"}</td>
                  <td className="w-60">{usage[i] ? <Meter used={usage[i]!.minutes} included={usage[i]!.includedMinutes} unit="min" /> : <span className="text-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
