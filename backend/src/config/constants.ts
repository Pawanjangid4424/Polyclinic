/** The three user roles. */
/**
 * config/constants.ts - fixed lists of allowed values used across the backend.
 *
 * `as const` makes TypeScript treat the arrays as exact values, so types like Role can be
 * derived from them ("admin" | "doctor" | "patient"). The models use these lists as allowed
 * values (enum) so invalid data cannot be saved.
 */

export const ROLES = ["admin", "doctor", "patient"] as const;
export type Role = (typeof ROLES)[number];

/** Appointment lifecycle: Requested -> Confirmed -> Completed, or Cancelled. */
export const APPOINTMENT_STATUSES = [
  "Requested",
  "Confirmed",
  "Completed",
  "Cancelled",
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** A bill is either unpaid or paid. */
export const BILL_STATUSES = ["unpaid", "paid"] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

/** Weekday names; the index matches JavaScript's Date.getDay() (0 = Sunday). */
export const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
