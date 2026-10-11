/**
 * components/video/callWindow.ts - WHEN a video consultation can be joined.
 *
 * Same rule as the backend (routes/video.routes.ts): the call opens 10 minutes before the slot
 * starts and stays open until 30 minutes after it ends. The backend checks again, so changing
 * this in the browser cannot open a call early.
 */

export const OPEN_BEFORE_MINUTES = 10;
export const CLOSE_AFTER_MINUTES = 30;

/** Start and end of the joining window for an appointment date + slot times. */
export function callWindow(date: string, startTime: string, endTime: string) {
  const start = new Date(`${date}T${startTime}:00`).getTime();
  const end = new Date(`${date}T${endTime}:00`).getTime();
  return {
    opensAt: new Date(start - OPEN_BEFORE_MINUTES * 60000),
    closesAt: new Date(end + CLOSE_AFTER_MINUTES * 60000),
  };
}

/** "before" = not open yet, "open" = can join now, "over" = window has passed. */
export function callPhase(date: string, startTime: string, endTime: string, now = Date.now()) {
  const { opensAt, closesAt } = callWindow(date, startTime, endTime);
  if (now < opensAt.getTime()) return "before" as const;
  if (now > closesAt.getTime()) return "over" as const;
  return "open" as const;
}

/** e.g. "9:50 AM" */
export function clock(d: Date): string {
  return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}
