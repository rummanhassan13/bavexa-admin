import type { Deal, TeamMember } from "@/lib/db/schema";
import { CURRENCIES } from "@/lib/format";
import { Field } from "./ui";

export function DealFields({ deal, plans, team }: { deal?: Deal; plans: { id: string; name: string }[]; team: TeamMember[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Company" className="sm:col-span-2"><input className="input" name="company" defaultValue={deal?.company} required /></Field>
      <Field label="Contact name"><input className="input" name="contactName" defaultValue={deal?.contactName ?? ""} /></Field>
      <Field label="Email"><input className="input" type="email" name="email" defaultValue={deal?.email ?? ""} /></Field>
      <Field label="Phone"><input className="input" name="phone" defaultValue={deal?.phone ?? ""} /></Field>
      <Field label="Source">
        <select className="select" name="source" defaultValue={deal?.source ?? "manual"}>
          <option value="site_form">Website form</option><option value="calcom">Cal.com booking</option>
          <option value="referral">Referral</option><option value="manual">Manual</option>
        </select>
      </Field>
      <Field label="Plan of interest">
        <select className="select" name="planInterest" defaultValue={deal?.planInterest ?? ""}>
          <option value="">Not sure yet</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Currency">
        <select className="select" name="currency" defaultValue={deal?.currency ?? "USD"}>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Owner">
        <select className="select" name="ownerId" defaultValue={deal?.ownerId ?? ""}>
          <option value="">Unassigned</option>
          {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-[13.5px]">
        <input type="checkbox" name="isFounding" defaultChecked={deal?.isFounding} className="size-4 accent-[var(--color-ink)]" />
        Founding client offer
      </label>
      <Field label="Next action"><input className="input" name="nextAction" defaultValue={deal?.nextAction ?? ""} placeholder="e.g. Send agreement" /></Field>
      <Field label="Due"><input className="input" type="date" name="nextActionDue" defaultValue={deal?.nextActionDue ?? ""} /></Field>
      <Field label="Notes" className="sm:col-span-2"><textarea className="textarea" name="notes" defaultValue={deal?.notes ?? ""} /></Field>
    </div>
  );
}
