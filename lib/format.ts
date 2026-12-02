export const STAGES = [
  ["demo_requested", "Demo requested"],
  ["demo_held", "Demo held"],
  ["fit_check", "Fit check"],
  ["agreement_sent", "Agreement sent"],
  ["won", "Won"],
  ["lost", "Lost"],
] as const;
export type Stage = (typeof STAGES)[number][0];
export const stageLabel = (s: string) => STAGES.find(([k]) => k === s)?.[1] ?? s;

export const LEAD_STATUSES = [
  ["new", "New"], ["contacted", "Contacted"], ["booked", "Booked"], ["closed", "Closed"], ["spam", "Spam"], ["not_fit", "Not a fit"],
] as const;
export const leadStatusLabel = (s: string) => LEAD_STATUSES.find(([k]) => k === s)?.[1] ?? s;

export const URGENCIES = [["emergency", "Emergency"], ["high", "High"], ["normal", "Normal"], ["low", "Low"]] as const;
export const urgencyLabel = (s: string) => URGENCIES.find(([k]) => k === s)?.[1] ?? s;

export const CLIENT_STATUSES = [["onboarding", "Onboarding"], ["live", "Live"], ["paused", "Paused"], ["churned", "Churned"]] as const;
export const INTEGRATION_TYPES = [
  ["google_calendar", "Google Calendar"], ["google_sheets", "Google Sheets"], ["crm", "CRM"], ["sms", "SMS"], ["website_widget", "Website widget"], ["other", "Other"],
] as const;
export const integrationLabel = (s: string) => INTEGRATION_TYPES.find(([k]) => k === s)?.[1] ?? s;
export const STEP_LABELS: Record<string, string> = {
  booking: "Booking", crm_write: "CRM write", sheet_write: "Sheet write", sms: "SMS", transfer: "Transfer", other: "Other",
};
export const TEST_SCENARIOS = [
  ["leak", "Active leak"], ["storm", "Storm damage"], ["pricing", "Asks for pricing"], ["out_of_area", "Out of service area"], ["wants_human", "Wants a human"],
] as const;
export const CURRENCIES = ["USD", "CAD", "GBP", "EUR"] as const;

export function money(value: string | number | null | undefined, currency = "USD") {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value));
}

export function shortDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00` : d) : d;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

export function dateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return `${shortDate(date)}, ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}

export function ago(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  const mins = Math.round((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 14) return `${days}d ago`;
  return shortDate(date);
}

export function duration(secs: number) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** The moment `n` days before now. */
export const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);

/** Today's date as YYYY-MM-DD in UTC. */
export const todayISO = () => new Date().toISOString().slice(0, 10);

/**
 * Current usage period for a contract that started on `contractStart` (YYYY-MM-DD).
 * Periods run from the anniversary day each month; short months clamp to their last day.
 */
export function currentPeriod(contractStart: string, now = new Date()) {
  const anchor = Number(contractStart.slice(8, 10));
  const at = (y: number, m: number) => {
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(anchor, last)));
  };
  let start = at(now.getUTCFullYear(), now.getUTCMonth());
  if (start > now) start = at(now.getUTCFullYear(), now.getUTCMonth() - 1);
  const end = at(start.getUTCFullYear(), start.getUTCMonth() + 1);
  return { start, end };
}
