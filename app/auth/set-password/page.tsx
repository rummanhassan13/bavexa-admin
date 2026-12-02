import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { supabaseAuth } from "@/lib/supabase";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Set password" };

async function setPassword(formData: FormData) {
  "use server";
  const password = String(formData.get("password") ?? "");
  if (password.length < 12) redirect("/auth/set-password?error=short");
  const supabase = await supabaseAuth();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/auth/set-password?error=failed");
  redirect("/today");
}

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const member = await getMember();
  if (!member) redirect("/login?error=access");
  const { error } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-4">
      <div className="w-full max-w-[360px] rounded-lg border border-line bg-canvas p-6">
        <h1 className="text-[17px] font-semibold">Welcome, {member.name}</h1>
        <p className="mt-1 mb-5 text-[13px] text-muted">Choose a password for {member.email}.</p>
        {error && (
          <p role="alert" className="mb-4 rounded-md bg-danger-pale px-3 py-2 text-[13px] text-danger">
            {error === "short" ? "Use at least 12 characters." : "Couldn’t save that password. Try again."}
          </p>
        )}
        <form action={setPassword} className="space-y-3.5">
          <label className="block">
            <span className="label">New password</span>
            <input className="input" type="password" name="password" minLength={12} autoComplete="new-password" required />
          </label>
          <SubmitButton pending="Saving…">Save and continue</SubmitButton>
        </form>
      </div>
    </main>
  );
}
