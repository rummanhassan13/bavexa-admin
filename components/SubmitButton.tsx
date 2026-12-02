"use client";

import { useFormStatus } from "react-dom";

/** Submit button that disables itself and shows progress while its form's action runs. */
export function SubmitButton({ children, pending, className = "btn btn-primary w-full" }: {
  children: React.ReactNode; pending: string; className?: string;
}) {
  const { pending: busy } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={busy} aria-busy={busy}>
      {busy ? pending : children}
    </button>
  );
}
