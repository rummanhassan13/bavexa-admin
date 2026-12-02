import { PageHeader, Tabs } from "@/components/ui";

export function SettingsHeader({ current, error }: { current: string; error?: string }) {
  return (
    <>
      <PageHeader title="Settings" />
      <Tabs current={current} items={[
        { href: "/settings", label: "Team" },
        { href: "/settings/plans", label: "Plans and prices" },
        { href: "/settings/alerts", label: "Alerts" },
        { href: "/settings/templates", label: "Email templates" },
      ]} />
      {error && <p role="alert" className="mb-5 rounded-md bg-danger-pale px-3 py-2 text-[13px] text-danger">{error}</p>}
    </>
  );
}

export function AdminOnly() {
  return <p className="mb-5 rounded-md bg-paper px-3 py-2 text-[13px] text-muted">Only admins can change these settings.</p>;
}
