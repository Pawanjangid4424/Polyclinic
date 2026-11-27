/** The three user roles. The role decides which portal and pages a user can open. */
/**
 * api/types.ts - TypeScript TYPES for the data that comes from the backend.
 *
 * These interfaces describe the shape of the JSON objects returned by the REST API (users,
 * doctors, appointments, bills...). They do not run any code. TypeScript uses them to catch
 * mistakes while we write the code - for example, using `appointment.staus` (typo) or treating
 * a number as text is reported as an error before the app ever runs.
 *
 * Note: MongoDB documents use `_id` as their unique identifier, so every type has `_id:
 * string`.
 */

export type Role = "admin" | "doctor" | "patient";

/**
 * Appointment lifecycle: Requested (patient booked) -> Confirmed (doctor accepted) -> Completed
 * (visit done, bill created). Cancelled can happen before completion.
 */
export type AppointmentStatus =
  | "Requested"
  | "Confirmed"
  | "Completed"
  | "Cancelled";

/** A user account (admin, doctor or patient). The password is never sent to the frontend. */
export interface User {
  _id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  age?: number;
  gender?: "male" | "female" | "other";
  createdAt?: string;
}

/** Kinds of notification; used to pick the icon/colour in the notification bell. */
export type NotificationType =
  | "request"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "reminder";

/**
 * One notification. `reminder` items are not stored in the database - the server generates them
 * for appointments due today or tomorrow.
 */
export interface AppNotification {
  _id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  reminder?: boolean;
  createdAt: string;
}

/**
 * A doctor profile. `user` holds the doctor's account details (name, email, phone); the rest
 * are professional details managed by the admin.
 */
export interface Doctor {
  _id: string;
  user: User;
  specialty: string;
  consultationFee: number;
  experience: number;
  qualification?: string;
  languages?: string[];
  bio?: string;
  photo?: string;
  medicalRegistrationNumber?: string;
  medicalCouncil?: string;
  registrationYear?: number;
  verificationDocument?: string;
  verificationDocumentName?: string;
  clinicName?: string;
  clinicAddress?: string;
  city?: string;
  /** Clinic map pin in GeoJSON order: coordinates = [longitude, latitude]. */
  location?: { type: "Point"; coordinates: [number, number] };
}

/** How the doctor directory can be sorted (backend utils/doctorDirectory.ts). */
export type DirectorySort = "nearest" | "rating" | "experience" | "fee";

/**
 * A doctor from the doctor directory (/directory/doctors) or the Symptom Checker: the profile
 * plus facts that help a patient choose - distance, rating, patients treated and next free slot.
 */
export interface DirectoryDoctor extends Omit<Doctor, "user"> {
  user: { _id?: string; name: string };
  /** Kilometres from the patient; null when the patient's or the clinic's location is unknown. */
  distanceKm: number | null;
  rating: { average: number | null; count: number };
  /** Number of different patients with a completed visit. */
  patientsTreated: number;
  /** Next free clinic-visit slot. */
  nextAvailable: { date: string; startTime: string; endTime: string } | null;
  /** Next free video-consultation slot. */
  nextVideo: { date: string; startTime: string; endTime: string } | null;
}

/** Details of one video consultation (GET /video/:appointmentId). */
export interface VideoSession {
  appointmentId: string;
  role: "doctor" | "patient";
  status: AppointmentStatus;
  date: string;
  startTime: string;
  endTime: string;
  opensAt: string;
  closesAt: string;
  /** True when the appointment is Confirmed and the current time is inside the call window. */
  canJoin: boolean;
  doctor: { id: string; name: string; specialty: string; photo?: string };
  patient: { name: string };
  reason?: string;
  iceServers: RTCIceServer[];
}

/** A video-call message forwarded by the server from the other participant. */
export interface CallSignal {
  appointmentId: string;
  from: "doctor" | "patient";
  fromName: string;
  type: "hello" | "ready" | "offer" | "answer" | "ice" | "media" | "leave" | "chat";
  data: unknown;
}

/** One rating the logged-in patient has given (GET /ratings/mine). */
export interface MyDoctorRating {
  _id: string;
  appointment: string;
  doctor: string;
  rating: number;
  comment?: string;
}

/**
 * A weekly availability slot published by a doctor, e.g. every Monday 09:00-09:30. dayOfWeek: 0
 * = Sunday ... 6 = Saturday.
 */
export interface Slot {
  _id: string;
  doctor: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
  /** "clinic" visit or "video" consultation; older slots have no mode = clinic. */
  mode?: ConsultMode;
}

/** How a consultation happens: at the clinic or as an online video call. */
export type ConsultMode = "clinic" | "video";

/** A consultation bill, created automatically when the doctor marks an appointment Completed. */
export interface Bill {
  _id: string;
  appointment: string | Appointment;
  amount: number;
  status: "unpaid" | "paid";
  invoiceNo: string;
  paidAt?: string | null;
  createdAt: string;
}

/** A digital prescription written by the treating doctor for one appointment. */
export interface Prescription {
  _id: string;
  appointment: string;
  notes: string;
  medicines: string;
  createdAt: string;
}

/**
 * An appointment between a patient and a doctor for a slot on a specific date (YYYY-MM-DD). The
 * server attaches the related bill and prescription when they exist.
 */
export interface Appointment {
  _id: string;
  patient: User;
  doctor: Doctor;
  slot: Slot;
  date: string;
  status: AppointmentStatus;
  reason?: string;
  active: boolean;
  /** Copied from the booked slot; missing on older appointments (= clinic). */
  mode?: ConsultMode;
  createdAt: string;
  bill?: Bill | null;
  prescription?: Prescription | null;
}

/** A patient review/testimonial shown in Patient Corner and on the landing page. */
export interface Review {
  _id: string;
  patient?: string | null;
  name: string;
  rating: number;
  comment: string;
  treatmentFor?: string;
  createdAt: string;
}

/**
 * A doctor suggested by the AI Symptom Checker - the same shape as a directory doctor (clinic,
 * rating, patients treated, next free slot).
 */
export type RecommendedDoctor = DirectoryDoctor;

/**
 * Result of the AI Symptom Checker: suggested speciality, possible conditions, urgency, advice,
 * a safety disclaimer and matching doctors.
 */
export interface SymptomResult {
  specialty: string;
  possibleConditions: string[];
  urgency: "low" | "medium" | "high";
  advice: string;
  disclaimer: string;
  doctors: RecommendedDoctor[];
}

/**
 * One rule-based health tip on the patient home page (e.g. 'Time for a regular check-up').
 * `action` decides which button is shown.
 */
export interface HealthRecommendation {
  type: "checkup" | "screening" | "payment" | "upcoming" | "wellness" | "first";
  title: string;
  message: string;
  action?: "book" | "bills";
}

/** Data for the patient home page: personal stats plus the recommendations above. */
export interface PatientOverview {
  name: string;
  age: number | null;
  gender: string | null;
  stats: {
    totalVisits: number;
    totalAppointments: number;
    dues: number;
    lastVisit: { date: string; doctor: string | null } | null;
    nextAppointment: { date: string; doctor: string | null; status: string } | null;
  };
  recommendations: HealthRecommendation[];
}

/**
 * One row of the admin Patients page. followUp: 'new' = no completed visit yet, 'due' = last
 * visit more than 90 days ago, 'active' = otherwise.
 */
export interface AdminPatient {
  _id: string;
  name: string;
  email: string;
  phone: string | null;
  age: number | null;
  gender: string | null;
  totalAppointments: number;
  totalVisits: number;
  lastVisit: string | null;
  upcoming: string | null;
  dues: number;
  followUp: "new" | "due" | "active";
}

/** Response of the admin Patients API: summary counts + the list of patient records. */
export interface AdminPatientsResponse {
  summary: { total: number; due: number; newPatients: number; active: number };
  records: AdminPatient[];
}

/** AI-written summary and recommendations shown on the admin dashboard. */
export interface DashboardInsights {
  summary: string;
  recommendations: string[];
  generatedAt: string;
}

/** Headline numbers shown on the public landing page (no login needed). */
export interface PublicStats {
  doctors: number;
  patients: number;
  specialties: number;
  reviews: number;
}

/** A clinic notice posted by the admin and shown to every logged-in user. */
export interface Announcement {
  _id: string;
  title: string;
  message: string;
  postedBy: { _id: string; name: string; role: Role };
  createdAt: string;
}

/**
 * Everything the admin dashboard needs: totals, status counts for the pie chart, top
 * specialities for the bar chart and recent appointments.
 */
export interface DashboardData {
  totals: {
    patients: number;
    doctors: number;
    appointments: number;
    appointmentsToday: number;
    revenue: number;
    pendingRevenue: number;
  };
  statusBreakdown: Record<AppointmentStatus, number>;
  topSpecialties: { specialty: string; count: number }[];
  recentAppointments: Appointment[];
}
