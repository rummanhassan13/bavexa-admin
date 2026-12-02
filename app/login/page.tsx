import Image from "next/image";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { devAuth, getMember } from "@/lib/auth";
import { supabaseAuth } from "@/lib/supabase";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Sign in" };

async function signIn(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const supabase = await supabaseAuth();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "invalid_credentials") redirect("/login?error=credentials");
    redirect(`/login?error=auth&detail=${encodeURIComponent(error.code === "email_not_confirmed" ? "This email isn’t confirmed yet. In Supabase → Authentication → Users, confirm it or re-create the user with “Auto Confirm User” ticked." : error.message.slice(0, 200))}`);
  }
  redirect("/today");
}

async function resetPassword(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const supabase = await supabaseAuth();
  // Always report success so the form does not reveal which emails exist.
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/confirm?next=/auth/set-password` });
  redirect("/login?sent=1");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (devAuth || (await getMember())) redirect("/today");
  const params = await searchParams;
  const forgot = params.forgot === "1";

  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-4">
      <div className="w-full max-w-[360px]">
        <div className="mb-8 flex items-baseline gap-2">
          <Image src="/bavexa-logo.png" alt="BAVEXA" width={110} height={13} priority />
          <span className="text-[11px] font-medium tracking-wide text-muted">OPS</span>
        </div>
        <div className="rounded-lg border border-line bg-canvas p-6">
          <h1 className="text-[17px] font-semibold tracking-[-0.01em]">{forgot ? "Reset your password" : "Sign in"}</h1>
          <p className="mt-1 mb-5 text-[13px] text-muted">
            {forgot ? "We’ll email you a link to set a new password." : "For the BAVEXA team. Accounts are by invite."}
          </p>
          {params.error === "credentials" && <p role="alert" className="mb-4 rounded-md bg-danger-pale px-3 py-2 text-[13px] text-danger">That email and password don’t match.</p>}
          {params.error === "auth" && <p role="alert" className="mb-4 rounded-md bg-danger-pale px-3 py-2 text-[13px] text-danger">Sign-in failed: {params.detail ?? "unknown error"}</p>}
          {params.error === "link" && <p role="alert" className="mb-4 rounded-md bg-danger-pale px-3 py-2 text-[13px] text-danger">That link has expired. Ask an admin for a new invite, or reset your password.</p>}
          {params.error === "access" && (
            <p role="alert" className="mb-4 rounded-md bg-danger-pale px-3 py-2 text-[13px] text-danger">
              Your password is correct, but {params.email ? <strong>{params.email}</strong> : "this account"} isn’t on the team list. An admin must add this exact email in Settings → Team (or in the <code>team_members</code> table).
            </p>
          )}
          {params.sent === "1" && <p role="status" className="mb-4 rounded-md bg-green-pale px-3 py-2 text-[13px] text-green">If that email has an account, a reset link is on its way.</p>}
          <form action={forgot ? resetPassword : signIn} className="space-y-3.5">
            <label className="block">
              <span className="label">Email</span>
              <input className="input" type="email" name="email" autoComplete="email" required />
            </label>
            {!forgot && (
              <label className="block">
                <span className="label">Password</span>
                <input className="input" type="password" name="password" autoComplete="current-password" required />
              </label>
            )}
            <SubmitButton pending={forgot ? "Sending…" : "Signing in…"}>{forgot ? "Send reset link" : "Sign in"}</SubmitButton>
          </form>
        </div>
        <p className="mt-4 text-center text-[13px] text-muted">
          {forgot ? <a className="link" href="/login">Back to sign in</a> : <a className="link" href="/login?forgot=1">Forgot your password?</a>}
        </p>
      </div>
    </main>
  );
}
