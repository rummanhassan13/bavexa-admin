import { asc } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { CURRENCIES } from "@/lib/format";
import { Section } from "@/components/ui";
import { updatePlanPrice } from "../../actions";
import { AdminOnly, SettingsHeader } from "../nav";

export const metadata = { title: "Plans and prices" };

export default async function PlanSettings() {
  const me = await requireMember();
  const db = await getDb();
  const [plans, prices, addOns] = await Promise.all([
    db.select().from(schema.plans).orderBy(asc(schema.plans.position)),
    db.select().from(schema.planPrices),
    db.select().from(schema.addOns).orderBy(asc(schema.addOns.name)),
  ]);
  const admin = me.role === "admin";

  return (
    <>
      <SettingsHeader current="/settings/plans" />
      {!admin && <AdminOnly />}
      {plans.map((plan) => (
        <Section key={plan.id} title={plan.name} action={<span className="num text-[12.5px] text-muted">{plan.voiceMinutes.toLocaleString()} min · {plan.smsSegments.toLocaleString()} SMS · {plan.phoneLines} line{plan.phoneLines > 1 ? "s" : ""}</span>}>
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Currency</th><th>Monthly</th><th>Setup</th><th>Overage / min</th><th>Overage / SMS</th>{admin && <th />}</tr></thead>
              <tbody>
                {CURRENCIES.map((cur) => {
                  const price = prices.find((p) => p.planId === plan.id && p.currency === cur);
                  if (!price) return null;
                  const formId = `price-${price.id}`;
                  const cell = (name: "monthly" | "setup" | "overagePerMinute" | "overagePerSms", step: string) => (
                    <td>
                      <label><span className="sr-only">{`${plan.name} ${cur} ${name}`}</span>
                        <input form={formId} className="input num h-8 w-28 py-0" type="number" min="0" step={step} name={name}
                          defaultValue={price[name] === null ? "" : Number(price[name])} disabled={!admin} placeholder="—" />
                      </label>
                    </td>
                  );
                  return (
                    <tr key={`${cur}-${price.monthly}-${price.setup}-${price.overagePerMinute}-${price.overagePerSms}`}>
                      <td className="num font-medium">{cur}</td>
                      {cell("monthly", "1")}{cell("setup", "1")}{cell("overagePerMinute", "0.01")}{cell("overagePerSms", "0.01")}
                      {admin && (
                        <td className="text-right">
                          <form id={formId} action={updatePlanPrice}><input type="hidden" name="id" value={price.id} />
                            <button className="btn btn-sm" type="submit">Save</button>
                          </form>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Section>
      ))}
      <Section title="Add-ons" count={addOns.length}>
        <table className="table">
          <tbody>
            {addOns.map((a) => (
              <tr key={a.id}><td className="w-56 font-medium">{a.name}</td><td className="num">{a.priceLabel}</td><td className="text-muted">{a.description}</td></tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  );
}
