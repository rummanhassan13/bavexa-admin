import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { LEAD_STATUSES, STEP_LABELS, dateTime, duration, urgencyLabel } from "@/lib/format";
import { Timeline } from "@/components/Timeline";
import { Empty, Facts, Field, PageHeader, Section, Status } from "@/components/ui";
import { resolveToolEvent, updateLead } from "../../actions";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requireMember();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [row] = await db.select({ lead: schema.leads, client: schema.clients })
    .from(schema.leads).innerJoin(schema.clients, eq(schema.leads.clientId, schema.clients.id))
    .where(eq(schema.leads.id, id));
  if (!row) notFound();
  const { lead, client } = row;
  const [convos, steps, appts, team] = await Promise.all([
    db.select().from(schema.conversations).where(eq(schema.conversations.leadId, id)).orderBy(desc(schema.conversations.startedAt)),
    db.select().from(schema.toolEvents).where(eq(schema.toolEvents.leadId, id)).orderBy(asc(schema.toolEvents.occurredAt)),
    db.select().from(schema.appointments).where(eq(schema.appointments.leadId, id)).orderBy(asc(schema.appointments.startsAt)),
    db.select().from(schema.teamMembers).where(eq(schema.teamMembers.active, true)),
  ]);
  const latest = convos[0];

  return (
    <>
      <PageHeader
        title={lead.name ?? "Unknown caller"}
        meta={<><Link className="link" href="/leads">Leads</Link> · <Link className="link" href={`/clients/${client.id}`}>{client.name}</Link> · {dateTime(lead.firstContactAt)}</>}
      />

      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Section title="Summary">
            <p className="mt-3 mb-5 text-[14px] leading-relaxed">{latest?.summary ?? lead.issue ?? "No summary."}</p>
            <Facts items={[
              ["Phone", lead.phone && <span className="num">{lead.phone}</span>],
              ["Email", lead.email],
              ["Address", lead.address],
              ["Issue", lead.issue],
              ["Urgency", <Status key="u" tone={lead.urgency === "emergency" ? "danger" : lead.urgency === "high" ? "ink" : "neutral"}>{urgencyLabel(lead.urgency)}</Status>],
              ["Outcome", lead.outcome],
              ["Qualified", lead.qualified === null ? "—" : lead.qualified ? "Yes" : "No"],
              ["Appointment", appts.length ? appts.map((a) => dateTime(a.startsAt)).join(", ") : "None booked"],
            ]} />
          </Section>

          <Section title="Tool steps" count={steps.length}>
            {steps.length === 0 ? <Empty>No booking, CRM or SMS steps reported for this lead.</Empty> : (
              <table className="table">
                <tbody>
                  {steps.map((s) => (
                    <tr key={s.id}>
                      <td className="w-36"><Status tone={s.success ? "green" : s.resolvedAt ? "neutral" : "danger"}>{STEP_LABELS[s.step]}</Status></td>
                      <td className="text-muted">{s.success ? "Succeeded" : s.error ?? "Failed"}{!s.success && s.resolvedAt ? " · resolved" : ""}</td>
                      <td className="num whitespace-nowrap text-right text-muted">{dateTime(s.occurredAt)}</td>
                      <td className="w-20 text-right">
                        {!s.success && !s.resolvedAt && (
                          <form action={resolveToolEvent}>
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="path" value={`/leads/${id}`} />
                            <button className="btn btn-sm" type="submit">Resolve</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section title="Transcript" count={convos.length > 1 ? convos.length : undefined}>
            {convos.length === 0 ? <Empty>No conversation recorded.</Empty> : convos.map((c) => (
              <div key={c.id} className="mb-6">
                <p className="mt-3 mb-3 text-[12.5px] text-muted">
                  <span className="num">{dateTime(c.startedAt)} · {duration(c.durationSecs)}</span> · {c.channel}
                  {c.callerNumber && <> · <span className="num">{c.callerNumber}</span></>}
                  <span className="mx-1.5">·</span>
                  ElevenLabs ID <span className="num select-all text-ink">{c.elevenlabsConversationId}</span>
                </p>
                <ol className="space-y-2.5">
                  {(c.transcript ?? []).map((t, i) => (
                    <li key={i} className="grid grid-cols-[56px_1fr] gap-3 text-[13.5px]">
                      <span className={`pt-px text-[12px] ${t.role === "agent" ? "text-blue-dark" : "text-muted"}`}>{t.role === "agent" ? "Agent" : "Caller"}</span>
                      <p className="leading-relaxed">{t.message}</p>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </Section>
        </div>

        <div className="min-w-0">
          <Section title="Handling">
            <form key={lead.updatedAt.toISOString()} action={updateLead} className="mt-3 grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={lead.id} />
              <Field label="Status">
                <select className="select" name="status" defaultValue={lead.status}>
                  {LEAD_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="Assigned to">
                <select className="select" name="assignedTo" defaultValue={lead.assignedTo ?? ""}>
                  <option value="">Nobody</option>
                  {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </Field>
              <div><button className="btn" type="submit">Save</button></div>
            </form>
          </Section>
          <Timeline subjectType="lead" subjectId={lead.id} clientId={client.id} path={`/leads/${lead.id}`} />
        </div>
      </div>
    </>
  );
}
