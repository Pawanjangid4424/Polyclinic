/**
 * validation/schemas.ts - INPUT VALIDATION RULES (Zod schemas) for every API request body.
 *
 * Used with the validateBody middleware. Validation happens on the server even though the
 * frontend also checks the forms, because a client can be bypassed (e.g. by sending requests
 * directly). Invalid data gets a 400 response with field-specific messages.
 *
 * `.strict()` rejects any field that is not listed - for example a user cannot sneak in
 * `role: "admin"` while registering. `.optional()` marks fields that may be left out.
 */

import { z } from "zod";
import { APPOINTMENT_STATUSES } from "../config/constants";

// Regular expressions: time must be HH:mm (00:00-23:59) and dates YYYY-MM-DD.
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/; // HH:mm
const dateRegex = /^\d{4}-\d{2}-\d{2}$/; // YYYY-MM-DD

/**
 * Patient registration: name (letters only), valid email, password of 6-100 characters, an
 * exactly 10-digit mobile number, age 1-120 and gender.
 */
export const registerSchema = z.object({
  // Letters in any language (\p{M} covers vowel signs such as Hindi matras) with
  // spaces, dots, apostrophes or hyphens — no digits or symbols.
  name: z
    .string()
    .trim()
    .min(2, "Name must have at least 2 letters")
    .max(80)
    .regex(/^\p{L}[\p{L}\p{M}\s.'-]*$/u, "Name can contain only letters and spaces"),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  phone: z.string().regex(/^\d{10}$/, "Enter a valid 10-digit mobile number"),
  age: z.number().int().min(1).max(120),
  gender: z.enum(["male", "female", "other"]),
}).strict();

/** Forgot password: email + registered mobile number + the new password. */
export const forgotPasswordSchema = z.object({
  email: z.string().email(),
  phone: z.string().min(10, "Enter a valid phone number").max(20),
  newPassword: z.string().min(6).max(100),
}).strict();

/** Login: email and password. */
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

/**
 * Clinic details of a doctor (all optional so older doctors without a clinic keep working).
 * The map pin is sent as latitude/longitude; the route stores it as a GeoJSON point.
 */
const clinicFields = {
  clinicName: z.string().max(120).optional(),
  clinicAddress: z.string().max(300).optional(),
  city: z.string().max(80).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
};

/** A map pin needs both numbers: latitude without longitude (or the reverse) is rejected. */
const bothOrNeither = (d: { latitude?: number; longitude?: number }) =>
  (d.latitude === undefined) === (d.longitude === undefined);
const pinMessage = { message: "Send both latitude and longitude", path: ["latitude"] };

/**
 * Admin adds a doctor: account details + professional profile. Photos and documents must be
 * base64 data URLs of an allowed type (regex check) and at most ~1.5 MB of text; verification
 * fields are optional.
 */
export const createDoctorSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  phone: z.string().min(6).max(20),
  specialty: z.string().min(2).max(80),
  consultationFee: z.number().min(0).max(100000).default(500),
  experience: z.number().int().min(0).max(70).default(0),
  qualification: z.string().min(2).max(200),
  languages: z.array(z.string().min(1).max(40)).min(1).max(10),
  bio: z.string().min(10).max(1000),
  photo: z.string().max(1_500_000).regex(/^data:image\/(jpeg|png|webp);base64,/, "Upload a valid doctor photo"),
  medicalRegistrationNumber: z.string().max(80).optional(),
  medicalCouncil: z.string().max(150).optional(),
  registrationYear: z.number().int().min(1900).max(2100).optional(),
  verificationDocument: z.string().max(1_500_000).regex(/^data:(application\/pdf|image\/(jpeg|png|webp));base64,/).optional(),
  verificationDocumentName: z.string().max(200).optional(),
  ...clinicFields,
}).refine(bothOrNeither, pinMessage);

/** Admin edits a doctor: the same fields, all optional (only sent fields are changed). */
export const updateDoctorSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  email: z.string().email().optional(),
  password: z.string().min(6).max(100).optional(),
  phone: z.string().min(6).max(20).optional(),
  specialty: z.string().min(2).max(80).optional(),
  consultationFee: z.number().min(0).max(100000).optional(),
  experience: z.number().int().min(0).max(70).optional(),
  qualification: z.string().max(200).optional(),
  languages: z.array(z.string().max(40)).max(10).optional(),
  bio: z.string().max(1000).optional(),
  photo: z.string().max(1_500_000).regex(/^data:image\/(jpeg|png|webp);base64,/).optional(),
  medicalRegistrationNumber: z.string().max(80).optional(),
  medicalCouncil: z.string().max(150).optional(),
  registrationYear: z.number().int().min(1900).max(2100).optional(),
  verificationDocument: z.string().max(1_500_000).regex(/^data:(application\/pdf|image\/(jpeg|png|webp));base64,/).optional(),
  verificationDocumentName: z.string().max(200).optional(),
  ...clinicFields,
}).refine(bothOrNeither, pinMessage);

/** Doctor's weekly slot: day 0-6, start and end time. */
export const slotSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(timeRegex, "Use HH:mm"),
  endTime: z.string().regex(timeRegex, "Use HH:mm"),
  isActive: z.boolean().optional(),
  mode: z.enum(["clinic", "video"]).optional(),
});

/** Patient books: doctor id, slot id, date and an optional reason (max 500 characters). */
export const bookAppointmentSchema = z.object({
  doctorId: z.string().min(1),
  slotId: z.string().min(1),
  date: z.string().regex(dateRegex, "Use YYYY-MM-DD"),
  reason: z.string().max(500).optional(),
});

/** New status must be one of the four appointment statuses. */
export const updateAppointmentStatusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES),
});

/** Prescription: clinical notes (required) and medicines (optional). */
export const prescriptionSchema = z.object({
  notes: z.string().min(1).max(4000),
  medicines: z.string().max(4000).optional(),
});

/** Admin notice: title and message. */
export const announcementSchema = z.object({
  title: z.string().min(2).max(120),
  message: z.string().min(2).max(2000),
});

/**
 * Patient review: whole-number rating 1-5, comment of 5-1000 characters, optional
 * treatment/department.
 */
export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(5).max(1000),
  treatmentFor: z.string().max(120).optional(),
});

/**
 * Doctor rating after a visit: the completed appointment being rated, 1-5 whole stars and an
 * optional short comment.
 */
export const doctorRatingSchema = z.object({
  appointmentId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid appointment id"),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
});
