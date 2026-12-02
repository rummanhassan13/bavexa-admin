import { seedAddOns, seedEmailTemplates, seedPlans } from "../catalog";
import { addOns, emailTemplates, planPrices, plans, teamMembers } from "./schema";
import type { Db } from "./index";

/** Idempotent: inserts the catalog only where rows are missing. */
export async function seed(db: Db) {
  for (const plan of seedPlans) {
    const { prices, ...row } = plan;
    await db.insert(plans).values(row).onConflictDoNothing();
    for (const [currency, [monthly, setup]] of Object.entries(prices)) {
      await db.insert(planPrices)
        .values({ planId: plan.id, currency: currency as "USD", monthly: String(monthly), setup: String(setup) })
        .onConflictDoNothing();
    }
  }
  for (const [name, priceLabel, description] of seedAddOns) {
    await db.insert(addOns).values({ name, priceLabel, description }).onConflictDoNothing();
  }
  for (const template of seedEmailTemplates) {
    await db.insert(emailTemplates).values(template).onConflictDoNothing();
  }
  // The first admin. In production this is set by BOOTSTRAP_ADMIN_EMAIL; locally a dev user.
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL ?? (process.env.NODE_ENV !== "production" ? "dev@localhost" : undefined);
  if (adminEmail) {
    await db.insert(teamMembers)
      .values({ name: adminEmail === "dev@localhost" ? "Local developer" : adminEmail.split("@")[0], email: adminEmail.toLowerCase(), role: "admin" })
      .onConflictDoNothing();
  }
}
