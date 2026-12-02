import type { Client } from "@/lib/db/schema";
import { CLIENT_STATUSES, CURRENCIES } from "@/lib/format";
import { Field } from "./ui";

const ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "America/Toronto", "America/Winnipeg", "America/Regina", "America/Edmonton", "America/Vancouver", "America/Halifax", "America/St_Johns", "Europe/London"];

export function ClientFields({ client, plans }: { client?: Client; plans: { id: string; name: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Company name" className="sm:col-span-2"><input className="input" name="name" defaultValue={client?.name} required /></Field>
      <Field label="Plan">
        <select className="select" name="planId" defaultValue={client?.planId ?? plans[0]?.id}>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Status">
        <select className="select" name="status" defaultValue={client?.status ?? "onboarding"}>
          {CLIENT_STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      <Field label="Currency">
        <select className="select" name="currency" defaultValue={client?.currency ?? "USD"}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
      </Field>
      <Field label="Contract start" hint="Usage resets on this day each month.">
        <input className="input" type="date" name="contractStart" defaultValue={client?.contractStart ?? ""} />
      </Field>
      <Field label="Monthly price"><input className="input num" type="number" min="0" step="1" name="monthlyPrice" defaultValue={client ? Number(client.monthlyPrice) : ""} required /></Field>
      <Field label="Setup fee"><input className="input num" type="number" min="0" step="1" name="setupFee" defaultValue={client ? Number(client.setupFee) : ""} required /></Field>
      <Field label="Time zone">
        <select className="select" name="timeZone" defaultValue={client?.timeZone ?? "America/New_York"}>{ZONES.map((z) => <option key={z}>{z}</option>)}</select>
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-[13.5px]">
        <input type="checkbox" name="isFounding" defaultChecked={client?.isFounding} className="size-4 accent-[var(--color-ink)]" />
        Founding client
      </label>
      <Field label="Website"><input className="input" name="website" defaultValue={client?.website ?? ""} placeholder="example.com" /></Field>
      <Field label="Business hours"><input className="input" name="businessHours" defaultValue={client?.businessHours ?? ""} placeholder="Mon–Fri 7–6, Sat 8–12" /></Field>
      <Field label="Service area" className="sm:col-span-2"><textarea className="textarea min-h-[64px]" name="serviceArea" defaultValue={client?.serviceArea ?? ""} placeholder="Counties, cities or ZIP codes" /></Field>
      <Field label="Notes" className="sm:col-span-2"><textarea className="textarea min-h-[64px]" name="notes" defaultValue={client?.notes ?? ""} /></Field>
    </div>
  );
}
