import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, count, eq, gte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { clientUsage } from "@/lib/usage";
import { INTEGRATION_TYPES, daysAgo, integrationLabel, money, shortDate } from "@/lib/format";
import { ClientFields } from "@/components/ClientForm";
import { Timeline } from "@/components/Timeline";
import { Empty, Facts, Field, Meter, PageHeader, Section, Status, type Tone } from "@/components/ui";
import { addAgent, addContact, addIntegration, removeContact, toggleAddOn, updateClient, updateIntegration } from "../../actions";

const integrationTone: Record<string, Tone> = { connected: "green", failing: "danger", not_started: "neutral", disabled: "neutral" };

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const me = await requireMember();
  const { id } = await params;
  const { edit } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [client] = await db.select().from(schema.clients).where(eq(schema.clients.id, id));
  if (!client) notFound();

  const [plans, contacts, agentRows, lines, integ, addOns, chosen, tasks, usage, leads30] = await Promise.all([
    db.select().from(schema.plans).orderBy(asc(schema.plans.position)),
    db.select().from(schema.clientContacts).where(eq(schema.clientContacts.clientId, id)).orderBy(asc(schema.clientContacts.escalationOrder), asc(schema.clientContacts.createdAt)),
    db.select().from(schema.agents).where(eq(schema.agents.clientId, id)),
    db.select().from(schema.phoneLines).where(eq(schema.phoneLines.clientId, id)),
    db.select().from(schema.integrations).where(eq(schema.integrations.clientId, id)).orderBy(asc(schema.integrations.createdAt)),
    db.select().from(schema.addOns).where(eq(schema.addOns.active, true)).orderBy(asc(schema.addOns.name)),
    db.select().from(schema.clientAddOns).where(eq(schema.clientAddOns.clientId, id)),
    db.select().from(schema.onboardingTasks).where(eq(schema.onboardingTasks.clientId, id)),
    clientUsage(db, client),
    db.select({ n: count() }).from(schema.leads).where(and(eq(schema.leads.clientId, id), gte(schema.leads.firstContactAt, daysAgo(30)))),
  ]);
  const plan = plans.find((p) => p.id === client.planId);
  const chosenIds = new Set(chosen.map((c) => c.addOnId));
  const done = tasks.filter((t) => t.doneAt).length;
  const owner = contacts.find((c) => c.role === "owner") ?? contacts[0];

  return (
    <>
      <PageHeader
        title={client.name}
        meta={<>
          <Link className="link" href="/clients">Clients</Link> · {plan?.name} · <span className="num">{money(client.monthlyPrice, client.currency)}/mo</span>
          {client.isFounding && " · Founding"} · <Status tone={client.status === "live" ? "green" : client.status === "onboarding" ? "blue" : "neutral"}>{client.status[0].toUpperCase() + client.status.slice(1)}</Status>
        </>}
        actions={<>
          <Link className="btn" href={`/leads?client=${id}`}>Leads <span className="num text-muted">{leads30[0]?.n ?? 0}</span></Link>
          <Link className="btn" href={`/reports?client=${id}`}>Report</Link>
          <Link className="btn" href={`/onboarding/${id}`}>Onboarding <span className="num text-muted">{done}/{tasks.length}</span></Link>
        </>}
      />

      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Section title="Account" action={<Link className="link text-[13px]" href={edit ? `/clients/${id}` : `/clients/${id}?edit=1`}>{edit ? "Done" : "Edit"}</Link>}>
            {edit ? (
              <form key={client.updatedAt.toISOString()} action={updateClient} className="mt-3">
                <input type="hidden" name="id" value={id} />
                <ClientFields client={client} plans={plans} />
                <button className="btn btn-primary mt-4" type="submit">Save</button>
              </form>
            ) : (
              <div className="mt-3">
                <Facts items={[
                  ["Plan", `${plan?.name} — ${plan?.voiceMinutes.toLocaleString()} min, ${plan?.smsSegments.toLocaleString()} SMS, ${plan?.phoneLines} line${plan?.phoneLines === 1 ? "" : "s"}`],
                  ["Price", <span key="p" className="num">{money(client.monthlyPrice, client.currency)}/mo · {money(client.setupFee, client.currency)} setup</span>],
                  ["Contract start", <span key="c" className="num">{shortDate(client.contractStart)} (renews on day {Number(client.contractStart.slice(8))})</span>],
                  ["Live since", client.wentLiveAt ? shortDate(client.wentLiveAt) : "Not live"],
                  ["Hours", client.businessHours ? `${client.businessHours} (${client.timeZone})` : client.timeZone],
                  ["Service area", client.serviceArea],
                  ["Website", client.website],
                  ["Notes", client.notes && <span className="whitespace-pre-wrap">{client.notes}</span>],
                ]} />
              </div>
            )}
          </Section>

          <Section title="Usage this period">
            <p className="mt-2 mb-3 text-[12.5px] text-muted">
              <span className="num">{shortDate(usage.periodStart)} – {shortDate(new Date(usage.periodEnd.getTime() - 86400_000))}</span>
            </p>
            <div className="grid gap-6 sm:grid-cols-2">
              <Meter used={usage.minutes} included={usage.includedMinutes} unit="min" />
              <div className="text-[13px] text-muted">SMS segments — tracked once an SMS provider is connected.</div>
            </div>
          </Section>

          <Section title="Contacts" count={contacts.length}>
            {contacts.length > 0 && (
              <table className="table">
                <tbody>
                  {contacts.map((c) => (
                    <tr key={c.id}>
                      <td className="font-medium">{c.name}</td>
                      <td className="capitalize text-muted">{c.role}{c.escalationOrder ? ` #${c.escalationOrder}` : ""}</td>
                      <td className="num">{c.phone ?? "—"}</td>
                      <td className="text-muted">{c.email ?? "—"}</td>
                      <td className="text-right">
                        <form action={removeContact}>
                          <input type="hidden" name="id" value={c.id} /><input type="hidden" name="clientId" value={id} />
                          <button className="text-[12px] text-muted hover:text-danger" type="submit" aria-label={`Remove ${c.name}`}>Remove</button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <details className="no-print mt-3">
              <summary className="link cursor-pointer text-[13px]">Add contact</summary>
              <form action={addContact} className="mt-3 grid gap-3 sm:grid-cols-3">
                <input type="hidden" name="clientId" value={id} />
                <Field label="Name"><input className="input" name="name" required /></Field>
                <Field label="Role">
                  <select className="select" name="role" defaultValue="office">
                    <option value="owner">Owner</option><option value="office">Office</option><option value="escalation">Escalation</option><option value="other">Other</option>
                  </select>
                </Field>
                <Field label="Escalation order"><input className="input num" type="number" min="1" max="9" name="escalationOrder" /></Field>
                <Field label="Phone"><input className="input" name="phone" /></Field>
                <Field label="Email"><input className="input" type="email" name="email" /></Field>
                <div className="self-end"><button className="btn" type="submit">Add</button></div>
              </form>
            </details>
          </Section>

          <Section title="Agents and phone lines" count={agentRows.length}>
            {agentRows.length === 0 ? <Empty>No agent linked. Leads can’t be matched to this client until one is.</Empty> : (
              <table className="table">
                <tbody>
                  {agentRows.map((a) => (
                    <tr key={a.id}>
                      <td className="font-medium">{a.name}{a.branch ? <span className="text-muted"> · {a.branch}</span> : null}</td>
                      <td className="num text-[12.5px] text-muted">{a.elevenlabsAgentId}</td>
                      <td className="num">{lines.filter((l) => l.agentId === a.id).map((l) => l.e164).join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <details className="no-print mt-3">
              <summary className="link cursor-pointer text-[13px]">Link an agent</summary>
              <form action={addAgent} className="mt-3 grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="clientId" value={id} />
                <Field label="ElevenLabs agent ID"><input className="input num" name="elevenlabsAgentId" required /></Field>
                <Field label="Name"><input className="input" name="name" defaultValue="Main line" required /></Field>
                <Field label="Phone number (E.164)"><input className="input num" name="phone" placeholder="+15125550123" pattern="\+[1-9]\d{6,14}" /></Field>
                <Field label="Branch"><input className="input" name="branch" /></Field>
                <div><button className="btn" type="submit">Link agent</button></div>
              </form>
            </details>
          </Section>
        </div>

        <div className="min-w-0">
          <Section title="Integrations" count={integ.length}>
            {integ.length === 0 ? <Empty>None added.</Empty> : (
              <ul className="divide-y divide-line-soft">
                {integ.map((i) => (
                  <li key={i.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-medium">{integrationLabel(i.type)}{i.provider ? <span className="font-normal text-muted"> · {i.provider}</span> : null}</span>
                      <Status tone={integrationTone[i.status]}>{i.status.replace("_", " ")}</Status>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {i.lastE2ePassAt ? <>Last passed end-to-end <span className="num">{shortDate(i.lastE2ePassAt)}</span></> : "Never tested end-to-end"}
                    </p>
                    <div className="no-print mt-2 flex flex-wrap gap-1.5">
                      <form action={updateIntegration}>
                        <input type="hidden" name="id" value={i.id} /><input type="hidden" name="clientId" value={id} />
                        <input type="hidden" name="status" value="connected" /><input type="hidden" name="tested" value="1" />
                        <button className="btn btn-sm" type="submit">Passed test today</button>
                      </form>
                      {(["failing", "disabled"] as const).filter((s) => s !== i.status).map((s) => (
                        <form key={s} action={updateIntegration}>
                          <input type="hidden" name="id" value={i.id} /><input type="hidden" name="clientId" value={id} />
                          <input type="hidden" name="status" value={s} />
                          <button className="btn btn-sm btn-ghost" type="submit">Mark {s}</button>
                        </form>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <form action={addIntegration} className="no-print mt-3 flex flex-wrap items-end gap-2">
              <input type="hidden" name="clientId" value={id} />
              <label><span className="sr-only">Type</span>
                <select className="select w-auto" name="type">{INTEGRATION_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </label>
              <label className="min-w-0 flex-1"><span className="sr-only">Provider</span><input className="input" name="provider" placeholder="Provider (e.g. JobNimbus)" /></label>
              <button className="btn" type="submit">Add</button>
            </form>
          </Section>

          <Section title="Add-ons" count={chosen.length}>
            <ul className="mt-2 grid gap-x-4 sm:grid-cols-2">
              {addOns.map((a) => (
                <li key={a.id}>
                  <form action={toggleAddOn}>
                    <input type="hidden" name="clientId" value={id} /><input type="hidden" name="addOnId" value={a.id} />
                    <button type="submit" className={`flex w-full items-center gap-2 py-1 text-left text-[13px] ${chosenIds.has(a.id) ? "text-ink" : "text-muted hover:text-ink"}`} title={a.priceLabel} aria-pressed={chosenIds.has(a.id)}>
                      <span className={`grid size-3.5 shrink-0 place-items-center rounded-[3px] border ${chosenIds.has(a.id) ? "border-ink bg-ink" : "border-[#c4c9d1]"}`}>
                        {chosenIds.has(a.id) && <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden><path d="M1 4.2 3 6l4-4.4" stroke="white" strokeWidth="1.4" fill="none" /></svg>}
                      </span>
                      {a.name}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </Section>

          <Timeline
            subjectType="client" subjectId={id} clientId={id} path={`/clients/${id}`} email={owner?.email}
            vars={{ first_name: owner?.name.split(" ")[0] ?? "there", company: client.name, sender_name: me.name }}
          />
        </div>
      </div>
    </>
  );
}
