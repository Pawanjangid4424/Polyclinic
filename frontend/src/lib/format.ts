export const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function inr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(date: string): string {
  // date is "YYYY-MM-DD"
  const d = new Date(`${date}T00:00:00`);
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Today's date as YYYY-MM-DD (local). */
export function todayISO(): string {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

/** Weekday (0-6) of a YYYY-MM-DD date string. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00`).getDay();
}

export function formatTime12(time?: string): string {
  if (!time) return "—";
  const [hoursText, minutes = "00"] = time.split(":");
  const hours = Number(hoursText);
  if (!Number.isFinite(hours)) return time;
  return `${hours % 12 || 12}:${minutes} ${hours >= 12 ? "PM" : "AM"}`;
}

export function timePeriod(time?: string): "Morning" | "Afternoon" | "Evening" {
  const hours = Number(time?.split(":")[0] ?? 0);
  if (hours < 12) return "Morning";
  if (hours < 17) return "Afternoon";
  return "Evening";
}

export function formatSlotTime(start?: string, end?: string): string {
  return `${formatTime12(start)} – ${formatTime12(end)}`;
}
