/** Shown instantly while a console page loads, so navigation never looks frozen. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="mb-7">
        <div className="h-6 w-40 animate-pulse rounded bg-line-soft" />
        <div className="mt-2 h-4 w-72 animate-pulse rounded bg-line-soft" />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="mb-10">
          <div className="mb-3 h-4 w-48 animate-pulse rounded bg-line-soft" />
          <div className="space-y-2.5">
            <div className="h-9 animate-pulse rounded bg-line-soft/70" />
            <div className="h-9 animate-pulse rounded bg-line-soft/70" />
          </div>
        </div>
      ))}
    </div>
  );
}
