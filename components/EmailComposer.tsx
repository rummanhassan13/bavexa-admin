"use client";

import { useRef, useState } from "react";
import { Mail } from "lucide-react";

type Template = { id: string; name: string; subject: string; body: string };

const fill = (text: string, vars: Record<string, string>) =>
  text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => vars[key] ?? match);

export function EmailComposer({ to, templates, vars, configured, action, hidden }: {
  to: string; templates: Template[]; vars: Record<string, string>; configured: boolean;
  action: (fd: FormData) => Promise<void>; hidden: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const pick = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setSubject(fill(t.subject, vars));
    setBody(fill(t.body, vars));
  };

  return (
    <>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => dialog.current?.showModal()}>
        <Mail size={14} aria-hidden /> Email
      </button>
      <dialog ref={dialog} className="m-auto w-[min(560px,calc(100%-32px))] rounded-lg border border-line bg-canvas p-0 text-ink backdrop:bg-ink/30">
        <form action={async (fd) => { await action(fd); dialog.current?.close(); setSubject(""); setBody(""); }} className="p-5">
          {hidden}
          <input type="hidden" name="to" value={to} />
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold">Email {to}</h2>
            <button type="button" className="text-[13px] text-muted hover:text-ink" onClick={() => dialog.current?.close()}>Close</button>
          </div>
          {!configured && <p className="mb-3 rounded-md bg-paper px-3 py-2 text-[13px] text-muted">Email isn’t set up yet (RESEND_API_KEY and EMAIL_FROM). Sending will be logged as failed.</p>}
          <label className="mb-3 block">
            <span className="label">Template</span>
            <select className="select" defaultValue="" onChange={(e) => pick(e.target.value)}>
              <option value="" disabled>Choose a template…</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="mb-3 block">
            <span className="label">Subject</span>
            <input className="input" name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
          </label>
          <label className="block">
            <span className="label">Message</span>
            <textarea className="textarea min-h-[180px]" name="body" value={body} onChange={(e) => setBody(e.target.value)} required />
          </label>
          {/\{\{\s*\w+\s*\}\}/.test(subject + body) && <p className="mt-2 text-[12.5px] text-danger">Replace the remaining {"{{placeholders}}"} before sending.</p>}
          <div className="mt-4 flex justify-end">
            <button className="btn btn-primary" type="submit" disabled={/\{\{\s*\w+\s*\}\}/.test(subject + body)}>Send</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
