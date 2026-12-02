import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { TEST_SCENARIOS, dateTime, shortDate, todayISO } from "@/lib/format";
import { PageHeader, Section, Status } from "@/components/ui";
import { recordTestCall, updateTask } from "../../actions";

export default async function ClientOnboardingPage({ params }: { params: Promise<{ clientId: string }> }) {
  await requireMember();
  const { clientId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) notFound();
  const db = await getDb();
  const [client] = await db.select().from(schema.clients).where(eq(schema.clients.id, clientId));
  if (!client) notFound();
  const [tasks, tests, team] = await Promise.all([
    db.select().from(schema.onboardingTasks).where(eq(schema.onboardingTasks.clientId, clientId)).orderBy(asc(schema.onboardingTasks.position)),
    db.select().from(schema.testCalls).where(eq(schema.testCalls.clientId, clientId)),
    db.select().from(schema.teamMembers).where(eq(schema.teamMembers.active, true)),
  ]);
  const done = tasks.filter((t) => t.doneAt).length;
  const passed = tests.filter((t) => t.passed).length;
  const today = todayISO();

  return (
    <>
      <PageHeader
        title={`Onboarding · ${client.name}`}
        meta={<><Link className="link" href="/onboarding">Onboarding</Link> · <Link className="link" href={`/clients/${clientId}`}>Client page</Link> · <span className="num">{done} of {tasks.length}</span> done</>}
      />

      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Section title="Checklist">
          <ol>
            {tasks.map((t) => {
              const overdue = !t.doneAt && t.dueAt && t.dueAt < today;
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-soft py-2.5">
                  <form action={updateTask} className="flex min-w-0 flex-1 items-center gap-3">
                    <input type="hidden" name="id" value={t.id} /><input type="hidden" name="clientId" value={clientId} />
                    <input type="hidden" name="done" value={t.doneAt ? "0" : "1"} />
                    <input type="hidden" name="dueAt" value={t.dueAt ?? ""} /><input type="hidden" name="ownerId" value={t.ownerId ?? ""} />
                    <button type="submit" aria-label={t.doneAt ? `Reopen: ${t.title}` : `Mark done: ${t.title}`}
                      className={`grid size-[18px] shrink-0 place-items-center rounded-[4px] border transition-colors ${t.doneAt ? "border-green bg-green" : "border-[#c4c9d1] hover:border-ink"}`}>
                      {t.doneAt && <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M1.5 5.2 4 7.5l4.5-5" stroke="white" strokeWidth="1.6" fill="none" /></svg>}
                    </button>
                    <span className={`text-[13.5px] ${t.doneAt ? "text-muted line-through decoration-line" : ""}`}>{t.title}</span>
                  </form>
                  {t.doneAt ? (
                    <span className="num text-[12px] text-muted">done {shortDate(t.doneAt)}</span>
                  ) : (
                    <form key={`${t.ownerId}-${t.dueAt}`} action={updateTask} className="flex items-center gap-1.5">
                      <input type="hidden" name="id" value={t.id} /><input type="hidden" name="clientId" value={clientId} />
                      <label><span className="sr-only">Owner for {t.title}</span>
                        <select className="select h-7 w-32 py-0 text-[12.5px]" name="ownerId" defaultValue={t.ownerId ?? ""}>
                          <option value="">No owner</option>
                          {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                        </select>
                      </label>
                      <label><span className="sr-only">Due date for {t.title}</span>
                        <input className={`input num h-7 w-[132px] py-0 text-[12.5px] ${overdue ? "!border-danger text-danger" : ""}`} type="date" name="dueAt" defaultValue={t.dueAt ?? ""} />
                      </label>
                      <button className="btn btn-sm btn-ghost" type="submit">Save</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ol>
        </Section>

        <Section title="Test calls" count={passed} action={<span className="text-[12.5px] text-muted">of 5 passed</span>}>
          <p className="mt-2 mb-3 text-[12.5px] text-muted">Call the agent once per scenario. Paste the ElevenLabs conversation ID so the result can be checked later.</p>
          <ul>
            {TEST_SCENARIOS.map(([key, label]) => {
              const t = tests.find((x) => x.scenario === key);
              if (!t) return null;
              return (
                <li key={key} className="border-b border-line-soft py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[13.5px] font-medium">{label}</span>
                    {t.passed === null ? <Status>Not tested</Status> : t.passed ? <Status tone="green">Passed</Status> : <Status tone="danger">Failed</Status>}
                  </div>
                  {t.testedAt && <p className="num mt-0.5 text-[12px] text-muted">{dateTime(t.testedAt)}{t.conversationRef ? ` · ${t.conversationRef}` : ""}{t.notes ? ` · ${t.notes}` : ""}</p>}
                  <form key={`${t.conversationRef}-${t.notes}-${t.testedAt?.toISOString()}`} action={recordTestCall} className="no-print mt-2 flex flex-wrap gap-1.5">
                    <input type="hidden" name="id" value={t.id} /><input type="hidden" name="clientId" value={clientId} />
                    <label className="min-w-0 flex-1"><span className="sr-only">Conversation ID</span>
                      <input className="input num h-7 py-0 text-[12.5px]" name="conversationRef" defaultValue={t.conversationRef ?? ""} placeholder="Conversation ID" />
                    </label>
                    <label className="min-w-0 flex-1"><span className="sr-only">Notes</span>
                      <input className="input h-7 py-0 text-[12.5px]" name="notes" defaultValue={t.notes ?? ""} placeholder="Notes" />
                    </label>
                    <button className="btn btn-sm" name="result" value="pass" type="submit">Pass</button>
                    <button className="btn btn-sm" name="result" value="fail" type="submit">Fail</button>
                  </form>
                </li>
              );
            })}
          </ul>
        </Section>
      </div>
    </>
  );
}
