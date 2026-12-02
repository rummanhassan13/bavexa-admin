import { redirect } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";
import { devAuth, requireMember } from "@/lib/auth";
import { supabaseAuth } from "@/lib/supabase";

async function signOut() {
  "use server";
  const supabase = await supabaseAuth();
  await supabase.auth.signOut();
  redirect("/login");
}

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  return (
    <div className="md:flex">
      <Sidebar name={member.name} role={member.role} devMode={devAuth} signOut={signOut} />
      <main className="min-w-0 flex-1 px-4 pt-6 pb-16 md:px-10 md:pt-8">
        <div className="mx-auto max-w-[1180px]">{children}</div>
      </main>
    </div>
  );
}
