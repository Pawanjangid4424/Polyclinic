/**
 * utils/localTime.ts - today's date and the current time in the CLINIC's local time.
 *
 * Appointment dates ("2026-10-08") and slot times ("09:30") are local clinic times, so they
 * must be compared with the local date/time - not UTC. (In India, UTC is 5:30 hours behind:
 * between midnight and 5:30 AM the UTC date would still be "yesterday".)
 */

/** Local calendar date as YYYY-MM-DD. */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local time as HH:mm. "HH:mm" strings compare correctly as text ("09:30" < "10:00"). */
export function localTime(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
