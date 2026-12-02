import Link from "next/link";

export function PageHeader({ title, meta, actions }: { title: string; meta?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h1>
        {meta && <p className="mt-1 text-[13.5px] text-muted">{meta}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({ title, count, action, children, className = "" }: {
  title: string; count?: number; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`mb-10 ${className}`}>
      <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-line pb-2">
        <h2 className="text-[14px] font-semibold">
          {title}
          {count !== undefined && <span className="num ml-2 font-normal text-muted">{count}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const TONES = {
  neutral: "bg-[#c4c9d1]",
  blue: "bg-blue",
  green: "bg-green",
  danger: "bg-danger",
  ink: "bg-ink",
} as const;
export type Tone = keyof typeof TONES;

/** Status as a small dot + text. Colour carries meaning only; the label always says it. */
export function Status({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px]">
      <span className={`size-1.5 rounded-full ${TONES[tone]}`} aria-hidden />
      {children}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-5 text-[13.5px] text-muted">{children}</p>;
}

export function Field({ label, children, hint, className = "" }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-muted">{hint}</span>}
    </label>
  );
}

/** Definition list for record details. */
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(110px,max-content)_1fr] gap-x-6 gap-y-2.5 text-[13.5px]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tabs({ items, current }: { items: { href: string; label: string; count?: number }[]; current: string }) {
  return (
    <div className="no-print mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none]">
      {items.map((t) => {
        const active = t.href === current;
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined}
            className={`-mb-px shrink-0 border-b-2 px-2.5 pb-2 text-[13.5px] ${active ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {t.label}
            {t.count !== undefined && <span className="num ml-1.5 text-muted">{t.count}</span>}
          </Link>
        );
      })}
    </div>
  );
}

/** Usage meter: thin bar, number first. Turns danger at 100 %. */
export function Meter({ used, included, unit }: { used: number; included: number; unit: string }) {
  const pct = included > 0 ? Math.round((used / included) * 100) : 0;
  const tone = pct >= 100 ? "bg-danger" : pct >= 70 ? "bg-ink" : "bg-blue";
  return (
    <div className="min-w-[140px]">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="num">{used.toLocaleString()} <span className="text-muted">/ {included.toLocaleString()} {unit}</span></span>
        <span className={`num text-[12px] ${pct >= 100 ? "text-danger" : "text-muted"}`}>{pct}%</span>
      </div>
      <div className="mt-1.5 h-1 rounded-full bg-line-soft">
        <div className={`h-1 rounded-full ${tone}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
    </div>
  );
}
