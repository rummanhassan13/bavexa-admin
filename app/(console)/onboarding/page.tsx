import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { shortDate, todayISO } from "@/lib/format";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "Onboarding" };

export default async function OnboardingPage() {
  await requireMember();
  const db = await getDb();
  const [clients, tasks] = await Promise.all([
    db.select().from(schema.clients).where(eq(schema.clients.status, "onboarding")).orderBy(asc(schema.clients.createdAt)),
    db.select({ task: schema.onboardingTasks, owner: schema.teamMembers.name })
      .from(schema.onboardingTasks).leftJoin(schema.teamMembers, eq(schema.onboardingTasks.ownerId, schema.teamMembers.id))
      .orderBy(asc(schema.onboardingTasks.position)),
  ]);
  const today = todayISO();

  return (
    <>
      <PageHeader title="Onboarding" meta="Clients being set up. A checklist starts when a deal is won." />
      {clients.length === 0 ? <Empty>No clients are onboarding right now.</Empty> : (
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Client</th><th>Progress</th><th>Next step</th><th>Owner</th><th className="text-right">Due</th></tr></thead>
            <tbody>
              {clients.map((c) => {
                const mine = tasks.filter((t) => t.task.clientId === c.id);
                const done = mine.filter((t) => t.task.doneAt).length;
                const next = mine.find((t) => !t.task.doneAt);
                const overdue = next?.task.dueAt && next.task.dueAt < today;
                return (
                  <tr key={c.id}>
                    <td><Link className="link font-medium" href={`/onboarding/${c.id}`}>{c.name}</Link></td>
                    <td className="w-44">
                      <div className="flex items-center gap-3">
                        <div className="h-1 flex-1 rounded-full bg-line-soft"><div className="h-1 rounded-full bg-ink" style={{ width: `${mine.length ? (done / mine.length) * 100 : 0}%` }} /></div>
                        <span className="num text-[12.5px] text-muted">{done}/{mine.length}</span>
                      </div>
                    </td>
                    <td>{next?.task.title ?? "Ready to go live"}</td>
                    <td className="text-muted">{next?.owner ?? "—"}</td>
                    <td className={`num text-right ${overdue ? "text-danger" : "text-muted"}`}>{next?.task.dueAt ? shortDate(next.task.dueAt) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
