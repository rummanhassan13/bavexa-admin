import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import { supabaseAuth, supabaseConfigured } from "./supabase";

export type Member = typeof schema.teamMembers.$inferSelect;

/** Local development without Supabase signs in as the seeded dev admin. Never in production. */
export const devAuth = !supabaseConfigured && process.env.NODE_ENV !== "production";

export const getMember = cache(async (): Promise<Member | null> => {
  await connection(); // every console page is per-request, never prerendered
  const db = await getDb();
  if (devAuth) {
    const [dev] = await db.select().from(schema.teamMembers).where(eq(schema.teamMembers.email, "dev@localhost"));
    return dev ?? null;
  }
  if (!supabaseConfigured) return null;
  const supabase = await supabaseAuth();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user?.email) return null;

  const [byId] = await db.select().from(schema.teamMembers).where(eq(schema.teamMembers.userId, user.id));
  let member = byId;
  if (!member) {
    // First sign-in after an invite: link the auth user to the invited team member.
    const [byEmail] = await db.select().from(schema.teamMembers).where(sql`lower(trim(${schema.teamMembers.email})) = ${user.email.toLowerCase()}`);
    if (byEmail && !byEmail.userId) {
      [member] = await db.update(schema.teamMembers).set({ userId: user.id }).where(eq(schema.teamMembers.id, byEmail.id)).returning();
    }
  }
  return member?.active ? member : null;
});

export async function requireMember(): Promise<Member> {
  const member = await getMember();
  if (!member) {
    // Signed in to Supabase but not on the team list (or disabled): say so instead of looping back to the form.
    if (supabaseConfigured) {
      const supabase = await supabaseAuth();
      const { data } = await supabase.auth.getUser();
      if (data.user) redirect(`/login?error=access&email=${encodeURIComponent(data.user.email ?? "")}`);
    }
    redirect("/login");
  }
  return member;
}

export async function requireAdmin(): Promise<Member> {
  const member = await requireMember();
  if (member.role !== "admin") redirect("/today");
  return member;
}
