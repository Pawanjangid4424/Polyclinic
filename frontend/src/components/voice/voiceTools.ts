/**
 * components/voice/voiceTools.ts - the ACTIONS the voice assistant can take.
 *
 * When Gemini decides it needs data or wants to book, it sends a "tool call" (a function name
 * + arguments). This file runs that function in the browser through our normal REST API, with
 * the patient's own login, and returns a short result for the model to speak about. Because the
 * real backend does the work, all server rules still apply (only your own appointments, no
 * double booking, no slots in the past).
 *
 * Every result is also returned as a `card` so the screen can show what the assistant found
 * (doctor list, free times, booking confirmation).
 */

import { api, apiError, getStoredToken } from "../../api/client";
import type { Appointment, DirectoryDoctor, Slot } from "../../api/types";
import { formatSlotTime, formatTime12 } from "../../lib/format";
import { getMyLocation } from "../../lib/geo";

/** What the panel shows for a tool result. */
export type VoiceCard =
  | { kind: "doctors"; doctors: DirectoryDoctor[] }
  | { kind: "slots"; doctor: string; slots: { day: string; time: string }[] }
  | { kind: "booked"; doctor: string; when: string; mode: "clinic" | "video" }
  | { kind: "appointments"; items: { doctor: string; when: string; status: string; mode: string }[] }
  | { kind: "cancelled"; doctor: string; when: string }
  | { kind: "error"; message: string }
  /** The visitor must log in first: the panel shows a login / sign-up form. */
  | { kind: "login" };

export interface ToolOutcome {
  /** Sent back to Gemini (short, plain facts - no IDs are read aloud, but IDs are needed for the next call). */
  response: Record<string, unknown>;
  card?: VoiceCard;
}

type Args = Record<string, unknown>;

/** Local YYYY-MM-DD. */
function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** "Friday, 9 October" - easy for the model to say aloud. */
function spokenDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
}
function nowHHmm() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Remembers the doctors found, so later steps can name them without another request. */
const doctorNames = new Map<string, string>();

/**
 * Booking, free times and the patient's own appointments need a login. For a visitor the
 * panel then shows a login / sign-up form (card "login") WITHOUT ending the call; when they
 * have logged in, the assistant is told and simply continues.
 */
function needLogin(): ToolOutcome | null {
  return getStoredToken()
    ? null
    : {
        response: {
          error:
            "The visitor is not logged in. A login and sign-up form is now shown in the assistant panel. Ask them to log in (or create a free account) there, then wait - you will be told as soon as they are logged in. Keep the doctor and time they chose in mind.",
        },
        card: { kind: "login" },
      };
}

async function findDoctors(args: Args): Promise<ToolOutcome> {
  const mode = args.mode === "video" ? "video" : "clinic";
  let coords: { lat: number; lng: number } | null = null;
  let locationNote: string | undefined;
  if (args.near_me) {
    try {
      coords = await getMyLocation();
    } catch {
      locationNote = "Location permission was not given, so distances are unknown. Doctors are sorted by rating.";
    }
  }
  const res = await api.get<DirectoryDoctor[]>("/directory/doctors", {
    params: { specialty: args.specialty || undefined, lat: coords?.lat, lng: coords?.lng, sort: coords ? "nearest" : "rating" },
  });
  // For video, keep doctors who have video slots; for clinic, doctors with clinic slots first.
  const list = res.data
    .filter((d) => (mode === "video" ? d.nextVideo : d.nextAvailable))
    .slice(0, 4);
  list.forEach((d) => doctorNames.set(d._id, d.user.name));
  if (!list.length) {
    return { response: { doctors: [], note: `No ${mode === "video" ? "video consultation" : "clinic"} slots found for this speciality in the next 2 weeks.` } };
  }
  return {
    response: {
      doctors: list.map((d) => {
        const next = mode === "video" ? d.nextVideo : d.nextAvailable;
        return {
          doctor_id: d._id,
          name: d.user.name,
          specialty: d.specialty,
          clinic: d.clinicName,
          area: d.clinicAddress,
          distance_km: d.distanceKm,
          rating: d.rating.average,
          ratings_count: d.rating.count,
          patients_treated: d.patientsTreated,
          fee_rupees: d.consultationFee,
          experience_years: d.experience,
          next_free: next ? `${spokenDate(next.date)} at ${formatTime12(next.startTime)}` : null,
        };
      }),
      note: locationNote,
    },
    card: { kind: "doctors", doctors: list },
  };
}

async function getFreeSlots(args: Args): Promise<ToolOutcome> {
  // Exact free times are shown to logged-in patients (guests already hear the next free time).
  const login = needLogin();
  if (login) return login;
  const doctorId = String(args.doctor_id ?? "");
  const mode = args.mode === "video" ? "video" : "clinic";
  const start = new Date();
  const days = args.date ? [String(args.date)] : Array.from({ length: 7 }, (_, i) => iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
  const today = iso(start);
  const [slots, booked] = await Promise.all([
    api.get<Slot[]>(`/slots/doctor/${doctorId}`),
    api.get<{ slot: string; date: string }[]>(`/slots/doctor/${doctorId}/booked`, { params: { from: days[0], to: days[days.length - 1] } }),
  ]);
  const taken = new Set(booked.data.map((b) => `${b.slot}|${b.date}`));
  const free: { slot_id: string; date: string; day: string; time: string }[] = [];
  for (const day of days) {
    const weekday = new Date(`${day}T00:00:00`).getDay();
    slots.data
      .filter((s) => (s.mode ?? "clinic") === mode && s.dayOfWeek === weekday)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .forEach((s) => {
        if (taken.has(`${s._id}|${day}`) || (day === today && s.startTime <= nowHHmm())) return;
        free.push({ slot_id: s._id, date: day, day: spokenDate(day), time: formatSlotTime(s.startTime, s.endTime) });
      });
  }
  const shown = free.slice(0, 8);
  const doctor = doctorNames.get(doctorId) ?? "the doctor";
  if (!shown.length) return { response: { free_slots: [], note: "No free times in this period. Offer another doctor or date." } };
  return {
    response: { doctor, mode, free_slots: shown },
    card: { kind: "slots", doctor, slots: shown.map((s) => ({ day: s.day, time: s.time })) },
  };
}

async function bookAppointment(args: Args): Promise<ToolOutcome> {
  const login = needLogin();
  if (login) return login;
  if (args.patient_confirmed !== true) {
    return { response: { error: "Not booked. Read back the details and get a clear yes from the patient first." } };
  }
  const res = await api.post<Appointment>("/appointments", {
    doctorId: args.doctor_id,
    slotId: args.slot_id,
    date: args.date,
    reason: typeof args.reason === "string" && args.reason.trim() ? args.reason.trim().slice(0, 300) : undefined,
  });
  const a = res.data;
  const when = `${spokenDate(a.date)}, ${formatSlotTime(a.slot?.startTime, a.slot?.endTime)}`;
  const mode = a.mode === "video" ? "video" : "clinic";
  return {
    response: { booked: true, doctor: a.doctor?.user?.name, when, type: mode === "video" ? "video consultation" : "clinic visit", status: "Requested - the doctor will confirm" },
    card: { kind: "booked", doctor: a.doctor?.user?.name ?? "Doctor", when, mode },
  };
}

async function listMyAppointments(): Promise<ToolOutcome> {
  const login = needLogin();
  if (login) return login;
  const res = await api.get<Appointment[]>("/appointments/mine");
  const today = iso(new Date());
  const upcoming = res.data
    .filter((a) => (a.status === "Requested" || a.status === "Confirmed") && a.date >= today)
    .sort((a, b) => (a.date + (a.slot?.startTime ?? "")).localeCompare(b.date + (b.slot?.startTime ?? "")))
    .slice(0, 6);
  const items = upcoming.map((a) => ({
    appointment_id: a._id,
    doctor: a.doctor?.user?.name ?? "Doctor",
    when: `${spokenDate(a.date)}, ${formatTime12(a.slot?.startTime)}`,
    type: a.mode === "video" ? "video consultation" : "clinic visit",
    status: a.status,
  }));
  return {
    response: { appointments: items, note: items.length ? undefined : "No upcoming appointments." },
    card: { kind: "appointments", items: items.map((i) => ({ doctor: i.doctor, when: i.when, status: i.status, mode: i.type })) },
  };
}

async function cancelAppointment(args: Args): Promise<ToolOutcome> {
  const login = needLogin();
  if (login) return login;
  if (args.patient_confirmed !== true) {
    return { response: { error: "Not cancelled. Confirm with the patient first." } };
  }
  const res = await api.patch<Appointment>(`/appointments/${args.appointment_id}/status`, { status: "Cancelled" });
  const a = res.data;
  const when = `${spokenDate(a.date)}, ${formatTime12(a.slot?.startTime)}`;
  return {
    response: { cancelled: true, doctor: a.doctor?.user?.name, when },
    card: { kind: "cancelled", doctor: a.doctor?.user?.name ?? "Doctor", when },
  };
}

const HANDLERS: Record<string, (args: Args) => Promise<ToolOutcome>> = {
  find_doctors: findDoctors,
  get_free_slots: getFreeSlots,
  book_appointment: bookAppointment,
  list_my_appointments: listMyAppointments,
  cancel_appointment: cancelAppointment,
};

/** Runs one tool call; any server error becomes a short message the assistant can explain. */
export async function runVoiceTool(name: string, args: Args): Promise<ToolOutcome> {
  const handler = HANDLERS[name];
  if (!handler) return { response: { error: `Unknown action ${name}` } };
  try {
    return await handler(args ?? {});
  } catch (err) {
    const message = apiError(err);
    return { response: { error: message }, card: { kind: "error", message } };
  }
}
