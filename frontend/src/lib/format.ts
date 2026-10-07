/**
 * Weekday names; the index matches JavaScript's Date.getDay() and the slot's dayOfWeek (0 =
 * Sunday).
 */
/**
 * lib/format.ts - small HELPER FUNCTIONS for displaying dates, times and money.
 *
 * They are kept in one file so every page formats values the same way (Indian format "en-IN",
 * Indian Rupees, 12-hour time).
 */

export const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** Short weekday names for compact tables. */
export const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Formats a number as Indian Rupees without decimals, e.g. 1500 -> "₹1,500". */
export function inr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Formats a "YYYY-MM-DD" date as e.g. "Mon, 5 Oct 2026". The time T00:00:00 is added so the
 * date is read in local time, not UTC (otherwise it could shift by one day).
 */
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

/**
 * Formats a full timestamp (ISO string) as e.g. "5 Oct, 09:30 am"; used for notifications and
 * notices.
 */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// toISOString() always returns UTC, so we first shift the time by the timezone offset to get
// the correct LOCAL date.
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

/**
 * Converts 24-hour "HH:mm" to 12-hour format, e.g. "14:30" -> "2:30 PM". `hours % 12 || 12`
 * turns 0 and 12 into 12.
 */
export function formatTime12(time?: string): string {
  if (!time) return "—";
  const [hoursText, minutes = "00"] = time.split(":");
  const hours = Number(hoursText);
  if (!Number.isFinite(hours)) return time;
  return `${hours % 12 || 12}:${minutes} ${hours >= 12 ? "PM" : "AM"}`;
}

/** Groups a time into Morning (before 12), Afternoon (12-5 PM) or Evening; used to group slots. */
export function timePeriod(time?: string): "Morning" | "Afternoon" | "Evening" {
  const hours = Number(time?.split(":")[0] ?? 0);
  if (hours < 12) return "Morning";
  if (hours < 17) return "Afternoon";
  return "Evening";
}

/** Displays a slot's time range, e.g. "9:00 AM – 9:30 AM". */
export function formatSlotTime(start?: string, end?: string): string {
  return `${formatTime12(start)} – ${formatTime12(end)}`;
}
