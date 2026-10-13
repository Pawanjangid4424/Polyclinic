/**
 * pages/patient/BookAppointment.tsx - FIND A DOCTOR & BOOK AN APPOINTMENT (patient portal).
 *
 * Flow:
 * 1. The page lists all doctors as cards. The patient can search by name/speciality and filter
 *    by speciality.
 * 2. "View Profile" opens a pop-up (Modal) with the doctor's full profile (DoctorProfile).
 * 3. Inside the profile is the booking form (BookingForm): choose a date (only the doctor's
 *    working days), then a free time; booked slots and times already passed today are crossed
 *    out. Add an optional reason and confirm.
 * 4. The server checks everything again and rejects double bookings (HTTP 409) and times that
 *    have already passed (HTTP 400), so two patients can never get the same doctor, slot and
 *    date.
 * Two ways to book: "View Profile" (clinic visit) or "Video Consult" (online video call). Both
 * open the same profile; the booking form shows the doctor's clinic slots or video slots.
 * Doctors come from the doctor directory (useDirectory): each card shows the clinic, distance
 * (after "Use my location"), star rating, patients treated, next free slot, and Directions /
 * Share buttons. The list can be sorted nearest / top rated / most experienced / lowest fee.
 *
 * This file contains three components: BookAppointment (the page), DoctorProfile and
 * BookingForm.
 */

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Search,
  Stethoscope,
  IndianRupee,
  CalendarPlus,
  UserX,
  Award,
  GraduationCap,
  Languages,
  BadgeCheck,
  Clock,
  MapPinned,
  Video,
} from "lucide-react";
import { api, apiError } from "../../api/client";
import type { ConsultMode, DirectoryDoctor, Slot } from "../../api/types";
import { SkeletonCards } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/EmptyState";
import { Modal } from "../../components/ui/Modal";
import { DAYS_SHORT, formatDate, formatSlotTime, timePeriod } from "../../lib/format";
import { doctorPhotoByName } from "../../lib/landingImages";
import { useLive } from "../../context/RealtimeContext";
import { useDirectory } from "../../components/doctors/useDirectory";
import { LocationBar } from "../../components/doctors/LocationBar";
import { DoctorFacts, ClinicActions } from "../../components/doctors/DoctorFacts";
import { ClinicMap } from "../../components/map/ClinicMap";
import { clinicLatLng, type LatLng } from "../../lib/geo";

/**
 * The doctor list page. `specialty` and `search` are the filter values; `profile` is the doctor
 * whose profile pop-up is open (null = closed).
 */
export default function BookAppointment() {
  // Doctors (with distance, rating, patients treated, next slot) + location/city/sort options.
  const dir = useDirectory();
  const { doctors, loading } = dir;
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [specialty, setSpecialty] = useState("");
  const [search, setSearch] = useState("");
  // profile = view full profile + book ; quickBook = jump straight to booking
  const [profile, setProfile] = useState<DirectoryDoctor | null>(null);
  // Which booking tab the profile opens with: clinic visit or video consultation.
  const [bookMode, setBookMode] = useState<ConsultMode>("clinic");

  /** Opens a doctor's profile with the clinic or the video booking tab selected. */
  function openProfile(doctor: DirectoryDoctor, mode: ConsultMode = "clinic") {
    setBookMode(mode);
    setProfile(doctor);
  }

  // Load the speciality list for the filter dropdown.
  useEffect(() => {
    api
      .get<string[]>("/doctors/specialties")
      .then((s) => setSpecialties(s.data))
      .catch((err) => toast.error(apiError(err)));
  }, []);

  // If the visitor picked a doctor on the public site (or in the Symptom Checker) before
  // coming here, open that doctor's full profile automatically once the list has loaded.
  useEffect(() => {
    if (loading) return;
    const pendingId = sessionStorage.getItem("pendingDoctorId");
    if (pendingId) {
      const match = doctors.find((doc) => doc._id === pendingId);
      if (match) {
        // "Video consult" chosen in the Symptom Checker opens the video tab.
        openProfile(match, sessionStorage.getItem("pendingBookingMode") === "video" ? "video" : "clinic");
        toast.success(`Continue booking with ${match.user.name}`);
      }
      sessionStorage.removeItem("pendingDoctorId");
      sessionStorage.removeItem("pendingBookingMode");
    }
  }, [loading]);

  // Specialities added or removed by the admin appear without a refresh (the doctor list itself
  // is refreshed live by useDirectory).
  useLive(["doctors"], () =>
    api.get<string[]>("/doctors/specialties").then((s) => setSpecialties(s.data)).catch(() => {})
  );

  // Filtering happens in the browser: keep doctors matching the chosen speciality AND whose
  // name or speciality contains the search text (case-insensitive). useMemo recalculates only
  // when the list or a filter changes.
  const filtered = useMemo(() => {
    return doctors.filter((d) => {
      if (specialty && d.specialty !== specialty) return false;
      if (search) {
        const t = search.toLowerCase();
        return (
          d.user.name.toLowerCase().includes(t) ||
          d.specialty.toLowerCase().includes(t)
        );
      }
      return true;
    });
  }, [doctors, specialty, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Find a Doctor</h1>
        <p className="text-sm text-slate-500">
          Browse profiles, check experience, and book an appointment.
        </p>
      </div>

      {/* Search box and speciality dropdown (stacked on phones, side by side from sm:). */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-10"
            placeholder="Search doctor or specialty…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="select sm:max-w-xs"
          value={specialty}
          onChange={(e) => setSpecialty(e.target.value)}
        >
          <option value="">All specialties</option>
          {specialties.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Use my location / city / sort order. */}
      <LocationBar dir={dir} />

      {/*
        Loading skeletons -> "No doctors found" -> grid of doctor cards (1, 2 or 3 columns
        by screen width).
      */}
      {loading ? (
        <SkeletonCards count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={UserX}
          title="No doctors found"
          message="Try a different specialty or search term."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((d, i) => (
            // The whole card opens the doctor's profile (mouse, touch, or Enter/Space on the
            // keyboard). The buttons inside keep their own action.
            <div
              key={d._id}
              role="button"
              tabIndex={0}
              aria-label={`View profile of ${d.user.name}`}
              onClick={() => openProfile(d)}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  openProfile(d);
                }
              }}
              className="card card-hover flex cursor-pointer flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              style={{ animation: "var(--animate-slide-up)", animationDelay: `${i * 40}ms` }}
            >
              <div className="flex items-center gap-3">
                <img
                  src={doctorPhotoByName(d.user.name, d._id, d.photo)}
                  alt={d.user.name}
                  className="h-14 w-14 shrink-0 rounded-2xl object-cover object-top"
                />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800">{d.user.name}</p>
                  <p className="flex items-center gap-1 text-sm text-brand-600">
                    <Stethoscope size={13} /> {d.specialty}
                  </p>
                  {d.qualification && (
                    <p className="truncate text-xs text-slate-400">{d.qualification}</p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <span className="badge bg-violet-50 text-violet-700 ring-1 ring-violet-100">
                  <Award size={12} /> {d.experience}+ yrs exp
                </span>
                <span className="badge bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                  <IndianRupee size={11} /> {d.consultationFee}
                </span>
              </div>

              {/* Clinic, distance, rating, patients treated and next free slot. */}
              <div className="mt-3">
                <DoctorFacts doctor={d} compact />
              </div>

              {/* line-clamp-2 shows at most two lines of the bio and ends with "…". */}
              {d.bio && <p className="mt-3 line-clamp-2 text-sm text-slate-500">{d.bio}</p>}

              {/* mt-auto pushes the buttons to the bottom so cards in a row line up. */}
              {/* stopPropagation: these buttons do their own job instead of also opening the card. */}
              <div className="mt-auto space-y-2 pt-4" onClick={(e) => e.stopPropagation()}>
                <div className="grid grid-cols-2 gap-2">
                  <button className="btn-primary btn-sm" onClick={() => openProfile(d)}>
                    <BadgeCheck size={15} /> View Profile
                  </button>
                  <button
                    className="btn-sm inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 font-semibold text-violet-700 transition hover:bg-violet-100"
                    onClick={() => openProfile(d, "video")}
                  >
                    <Video size={15} /> Video Consult
                  </button>
                </div>
                <ClinicActions doctor={d} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Profile pop-up; closing it (or a successful booking) sets profile back to null. */}
      <Modal open={!!profile} onClose={() => setProfile(null)} size="lg">
        {profile && <DoctorProfile doctor={profile} me={dir.me} initialMode={bookMode} onBooked={() => setProfile(null)} />}
      </Modal>
    </div>
  );
}

// Shows header (photo, name, speciality, qualification), quick facts, about, languages and the
// booking form.
/** Full profile view with all details + an inline booking form. */
function DoctorProfile({
  doctor,
  me,
  initialMode,
  onBooked,
}: {
  doctor: DirectoryDoctor;
  /** The patient's position, if shared - drawn on the clinic map. */
  me: LatLng | null;
  /** Booking tab selected when the profile opens. */
  initialMode: ConsultMode;
  onBooked: () => void;
}) {
  const clinicPos = clinicLatLng(doctor);
  const [mode, setMode] = useState<ConsultMode>(initialMode);
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col items-center gap-4 rounded-2xl bg-brand-600 p-6 text-center text-white sm:flex-row sm:text-left">
        <img
          src={doctorPhotoByName(doctor.user.name, doctor._id, doctor.photo)}
          alt={doctor.user.name}
          className="h-24 w-24 shrink-0 rounded-2xl object-cover object-top ring-4 ring-white/25"
        />
        <div>
          <h2 className="text-xl font-bold">{doctor.user.name}</h2>
          <p className="flex items-center justify-center gap-1.5 text-brand-50 sm:justify-start">
            <Stethoscope size={15} /> {doctor.specialty}
          </p>
          {doctor.qualification && (
            <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-brand-50/80 sm:justify-start">
              <GraduationCap size={14} /> {doctor.qualification}
            </p>
          )}
        </div>
      </div>

      {/* Quick facts */}
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl bg-violet-50 p-3">
          <Award className="mx-auto text-violet-500" size={20} />
          <p className="mt-1 text-lg font-bold text-slate-800">{doctor.experience}+</p>
          <p className="text-xs text-slate-500">Years exp.</p>
        </div>
        <div className="rounded-xl bg-brand-50 p-3">
          <IndianRupee className="mx-auto text-brand-500" size={20} />
          <p className="mt-1 text-lg font-bold text-slate-800">{doctor.consultationFee}</p>
          <p className="text-xs text-slate-500">Consultation</p>
        </div>
        <div className="rounded-xl bg-blue-50 p-3">
          <Languages className="mx-auto text-blue-500" size={20} />
          <p className="mt-1 truncate text-sm font-semibold text-slate-800">
            {doctor.languages?.length ? doctor.languages.length : "—"}
          </p>
          <p className="text-xs text-slate-500">Languages</p>
        </div>
      </div>

      {/* Clinic: facts, map (clinic pin + your position) and Directions / Share. */}
      {(doctor.clinicName || clinicPos) && (
        <div className="space-y-3 rounded-2xl border border-slate-100 p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <MapPinned size={16} className="text-brand-600" /> Clinic &amp; location
          </h3>
          <DoctorFacts doctor={doctor} />
          {clinicPos && <ClinicMap clinic={clinicPos} me={me} height={200} />}
          <ClinicActions doctor={doctor} />
        </div>
      )}

      {doctor.bio && (
        <div>
          <h3 className="mb-1 text-sm font-bold text-slate-700">About</h3>
          <p className="text-sm leading-relaxed text-slate-600">{doctor.bio}</p>
        </div>
      )}

      {doctor.languages && doctor.languages.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-slate-700">Languages spoken</h3>
          <div className="flex flex-wrap gap-2">
            {doctor.languages.map((l) => (
              <span key={l} className="badge bg-slate-100 text-slate-600">{l}</span>
            ))}
          </div>
        </div>
      )}

      <div className="border-t border-slate-100 pt-5">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700">
          <CalendarPlus size={16} className="text-brand-600" /> Book an appointment
        </h3>
        {/* Clinic visit / Video consult tabs. */}
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
          {([
            { value: "clinic", label: "Clinic visit", icon: MapPinned },
            { value: "video", label: "Video consult", icon: Video },
          ] as const).map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={mode === t.value}
              onClick={() => setMode(t.value)}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition ${
                mode === t.value
                  ? t.value === "video"
                    ? "bg-white text-violet-700 shadow-sm"
                    : "bg-white text-brand-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <t.icon size={15} /> {t.label}
            </button>
          ))}
        </div>
        {/* key={mode} gives each tab a fresh form (no slot of the other type stays selected). */}
        <BookingForm key={mode} doctor={doctor} mode={mode} onDone={onBooked} />
      </div>
    </div>
  );
}

/**
 * Booking form for one doctor - choose a DATE, then a TIME.
 * - Date chips show the next 4 weeks, but only days on which the doctor works (has slots of the
 *   chosen type). Each chip shows how many slots are still free; a day with none says "Full".
 * - Time buttons show that day's slots. Slots already booked by someone, or whose time has
 *   already passed today, are crossed out and cannot be chosen.
 * - Slots, bookings and the clock refresh live: if another patient books a slot while this form
 *   is open, it is crossed out immediately. The server checks everything again anyway (double
 *   booking -> 409, past time -> 400).
 * - On success the server creates the appointment with status "Requested" and notifies the
 *   doctor.
 */
const DAYS_AHEAD = 28;

/** Local YYYY-MM-DD for a Date. */
function isoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Current local time as HH:mm (slot times are compared as text). */
function nowHHmm(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function BookingForm({ doctor, mode, onDone }: { doctor: DirectoryDoctor; mode: ConsultMode; onDone: () => void }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  // "slotId|date" of every slot already taken in the next 4 weeks.
  const [taken, setTaken] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [slotId, setSlotId] = useState("");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // Re-render every 30 s so slots whose time passes while the form is open get crossed out.
  const [now, setNow] = useState(nowHHmm());

  // The next 28 calendar days, starting today.
  const days = useMemo(() => {
    const start = new Date();
    return Array.from({ length: DAYS_AHEAD }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      return { iso: isoOf(d), weekday: d.getDay(), date: d };
    });
  }, []);
  const today = days[0].iso;

  /** Loads the doctor's slots (only the chosen type) and which ones are already booked. */
  async function load() {
    try {
      const [s, b] = await Promise.all([
        api.get<Slot[]>(`/slots/doctor/${doctor._id}`),
        api.get<{ slot: string; date: string }[]>(`/slots/doctor/${doctor._id}/booked`, {
          params: { from: today, to: days[days.length - 1].iso },
        }),
      ]);
      // Only the slots of the chosen type (slots without a type are clinic slots).
      setSlots(s.data.filter((x) => (x.mode ?? "clinic") === mode));
      setTaken(new Set(b.data.map((t) => `${t.slot}|${t.date}`)));
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    const timer = setInterval(() => setNow(nowHHmm()), 30000);
    return () => clearInterval(timer);
  }, [doctor._id]);
  // New bookings, cancellations and slot changes update the form live.
  useLive(["slots"], load);

  /** "free", "booked" (someone has it) or "passed" (today, start time already gone). */
  function stateOf(s: Slot, day: string): "free" | "booked" | "passed" {
    if (taken.has(`${s._id}|${day}`)) return "booked";
    if (day === today && s.startTime <= now) return "passed";
    return "free";
  }

  // Days on which the doctor works, each with its sorted slots and the number still free.
  const workDays = days
    .map((d) => {
      const daySlots = slots
        .filter((s) => s.dayOfWeek === d.weekday)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      return {
        ...d,
        slots: daySlots,
        free: daySlots.filter((s) => stateOf(s, d.iso) === "free").length,
        // Booked by patients (a day with no free time but no bookings is "over", not "full").
        booked: daySlots.filter((s) => stateOf(s, d.iso) === "booked").length,
      };
    })
    .filter((d) => d.slots.length > 0);

  // Pick the first day with a free slot automatically (and again if the chosen day fills up).
  useEffect(() => {
    if (!workDays.length) return;
    const current = workDays.find((d) => d.iso === date);
    if (!current) setDate((workDays.find((d) => d.free > 0) ?? workDays[0]).iso);
  }, [workDays.length, date]);

  const selectedDay = workDays.find((d) => d.iso === date);
  const selectedSlot = selectedDay?.slots.find((s) => s._id === slotId);

  // If the chosen slot gets booked by someone else (live) or its time passes, un-select it.
  useEffect(() => {
    if (selectedSlot && stateOf(selectedSlot, date) !== "free") {
      setSlotId("");
      toast.error("That time was just taken - please choose another.");
    }
  }, [taken, now]);

  /**
   * Sends POST /appointments. If someone else booked the same slot and date first, the server
   * answers 409; the error is shown and the slots are reloaded.
   */
  async function book(e: React.FormEvent) {
    e.preventDefault();
    if (!slotId || !date) {
      toast.error("Pick a date and a time.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/appointments", {
        doctorId: doctor._id,
        slotId,
        date,
        reason: reason || undefined,
      });
      toast.success(
        mode === "video"
          ? "Video consultation requested! Join it from 'My Appointments' at the slot time."
          : "Appointment requested! Track it under 'My Appointments'."
      );
      onDone();
    } catch (err) {
      toast.error(apiError(err));
      setSlotId("");
      void load();
    } finally {
      setBusy(false);
    }
  }

  // Simple messages while slots load or when the doctor has no slots yet.
  if (loading)
    return <div className="py-4 text-center text-sm text-slate-400">Loading slots…</div>;
  if (slots.length === 0)
    return (
      <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-700">
        <Clock size={16} />
        {mode === "video" ? "This doctor has no video consultation slots yet." : "This doctor has no available slots yet."}
      </div>
    );

  const accent = mode === "video"
    ? { on: "border-violet-500 bg-violet-50 text-violet-700 ring-1 ring-violet-200" }
    : { on: "border-brand-500 bg-brand-50 text-brand-700 ring-1 ring-brand-200" };

  return (
    <form onSubmit={book} className="space-y-5">
      {mode === "video" && (
        // What to expect from a video consultation.
        <div className="flex gap-3 rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-800 ring-1 ring-violet-100">
          <Video size={18} className="mt-0.5 shrink-0" />
          <p>
            Consult from home. After the doctor confirms, a <b>Join video call</b> button appears in
            My Appointments at the slot time. You need a camera and microphone.
          </p>
        </div>
      )}

      {/* 1. Date chips (scroll sideways on small screens). */}
      <div>
        <label className="label">Choose a date</label>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {workDays.map((d, i) => {
            const label = i === 0 && d.iso === today ? "Today" : d.iso === days[1].iso ? "Tomorrow" : DAYS_SHORT[d.weekday];
            const selected = d.iso === date;
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => {
                  setDate(d.iso);
                  setSlotId("");
                }}
                aria-pressed={selected}
                className={`flex min-w-[78px] shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-xs transition ${
                  selected ? accent.on : d.free === 0 ? "border-slate-100 bg-slate-50 text-slate-400" : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <span className="font-semibold">{label}</span>
                <span className="text-sm font-bold">{d.date.getDate()} {d.date.toLocaleDateString("en-IN", { month: "short" })}</span>
                {/* "Full" only when patients booked the slots; "Time over" when the times have passed. */}
                <span className={`mt-0.5 text-[10px] font-semibold ${d.free > 0 ? (selected ? "" : "text-emerald-600") : d.booked > 0 ? "text-rose-400" : "text-slate-400"}`}>
                  {d.free > 0 ? `${d.free} free` : d.booked > 0 ? "Full" : "Time over"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Times of the chosen day; booked / passed slots are crossed out. */}
      {selectedDay && (
        <div>
          <label className="label">
            Choose a time <span className="text-xs font-normal text-slate-400">({formatDate(selectedDay.iso)})</span>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {selectedDay.slots.map((s) => {
              const state = stateOf(s, selectedDay.iso);
              const unavailable = state !== "free";
              return (
                <button
                  type="button"
                  key={s._id}
                  disabled={unavailable}
                  onClick={() => setSlotId(s._id)}
                  title={state === "booked" ? "Already booked" : state === "passed" ? "This time has passed" : undefined}
                  className={`rounded-xl border px-2 py-2 text-xs transition ${
                    unavailable
                      ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400"
                      : slotId === s._id
                        ? accent.on
                        : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <span className="block font-semibold">{timePeriod(s.startTime)}</span>
                  <span className={`mt-0.5 block ${unavailable ? "line-through" : ""}`}>{formatSlotTime(s.startTime, s.endTime)}</span>
                  {unavailable && (
                    <span className={`mt-0.5 block text-[10px] font-semibold ${state === "booked" ? "text-rose-400" : "text-slate-400"}`}>
                      {state === "booked" ? "Booked" : "Time passed"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {selectedDay.free === 0 && (
            <p className="mt-2 text-xs text-rose-600">
              {selectedDay.booked > 0
                ? "No free time on this day - please choose another date."
                : "All times on this day have already passed - please choose another date."}
            </p>
          )}
        </div>
      )}

      <div>
        <label className="label">Reason <span className="text-slate-400">(optional)</span></label>
        <textarea
          className="input"
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Describe your symptoms briefly…"
        />
      </div>

      {/* Summary of the choice, so the patient can double-check before confirming. */}
      {selectedSlot && (
        <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-700">
          <CalendarPlus size={15} className="text-slate-400" />
          {formatDate(date)} · {formatSlotTime(selectedSlot.startTime, selectedSlot.endTime)}
        </p>
      )}

      <button
        className={`btn-primary w-full ${mode === "video" ? "!bg-violet-600 hover:!bg-violet-700" : ""}`}
        disabled={busy || !selectedSlot}
      >
        {mode === "video" ? <Video size={16} /> : <CalendarPlus size={16} />}
        {busy ? "Booking…" : mode === "video" ? "Book video consult" : "Confirm booking"}
      </button>
    </form>
  );
}
