"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Briefcase, Building2, Inbox, ListChecks, Settings, Sun } from "lucide-react";

const NAV = [
  { href: "/today", label: "Today", icon: Sun },
  { href: "/leads", label: "Leads", icon: Inbox },
  { href: "/pipeline", label: "Pipeline", icon: Briefcase },
  { href: "/clients", label: "Clients", icon: Building2 },
  { href: "/onboarding", label: "Onboarding", icon: ListChecks },
  { href: "/reports", label: "Reports", icon: BarChart3 },
];

export function Sidebar({ name, role, devMode, signOut }: {
  name: string; role: string; devMode: boolean; signOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  const item = (href: string, label: string, Icon: typeof Sun) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13.5px] transition-colors ${
          active ? "bg-canvas font-medium text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-muted hover:text-ink"
        }`}
      >
        <Icon size={15} strokeWidth={active ? 2 : 1.7} aria-hidden />
        {label}
      </Link>
    );
  };

  return (
    <aside className="no-print flex flex-col border-b border-line bg-paper md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:border-r md:border-b-0">
      <div className="flex items-center justify-between px-4 pt-4 pb-3 md:px-5 md:pt-6 md:pb-6">
        <Link href="/today" className="flex items-baseline gap-2">
          <Image src="/bavexa-logo.png" alt="BAVEXA" width={92} height={11} priority />
          <span className="text-[11px] font-medium tracking-wide text-muted">OPS</span>
        </Link>
      </div>
      <nav className="flex gap-0.5 overflow-x-auto px-3 pb-3 [scrollbar-width:none] md:flex-1 md:flex-col md:overflow-visible md:pb-0" aria-label="Main">
        {NAV.map((n) => item(n.href, n.label, n.icon))}
        <div className="md:mt-auto md:pb-2">{item("/settings", "Settings", Settings)}</div>
      </nav>
      <div className="hidden border-t border-line px-5 py-4 md:block">
        <p className="truncate text-[13px] font-medium">{name}</p>
        <div className="mt-0.5 flex items-center justify-between text-[12px] text-muted">
          <span className="capitalize">{role}{devMode ? " · local" : ""}</span>
          {!devMode && (
            <form action={signOut}>
              <button className="hover:text-ink" type="submit">Sign out</button>
            </form>
          )}
        </div>
      </div>
    </aside>
  );
}
