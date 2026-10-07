/**
 * pages/patient/BookAppointment.tsx - FIND A DOCTOR & BOOK AN APPOINTMENT (patient portal).
 *
 * Flow:
 * 1. The page lists all doctors as cards. The patient can search by name/speciality and filter
 *    by speciality.
 * 2. "View Profile" opens a pop-up (Modal) with the doctor's full profile (DoctorProfile).
 * 3. Inside the profile is the booking form (BookingForm): choose one of the doctor's weekly
 *    slots, pick a date that falls on that slot's weekday, add an optional reason, and confirm.
 * 4. The server checks everything again and rejects double bookings (HTTP 409), so two patients
 *    can never get the same doctor, slot and date.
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
} from "lucide-react";
import { api, apiError } from "../../api/client";
import type { DirectoryDoctor, Slot } from "../../api/types";
import { SkeletonCards } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/EmptyState";
import { Modal } from "../../components/ui/Modal";
import { DAYS, DAYS_SHORT, todayISO, weekdayOf, formatSlotTime, timePeriod } from "../../lib/format";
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
        setProfile(match);
        toast.success(`Continue booking with ${match.user.name}`);
      }
      sessionStorage.removeItem("pendingDoctorId");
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
            <div
              key={d._id}
              className="card card-hover flex flex-col"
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
              <div className="mt-auto space-y-2 pt-4">
                <button className="btn-primary btn-sm w-full" onClick={() => setProfile(d)}>
                  <BadgeCheck size={15} /> View Profile
                </button>
                <ClinicActions doctor={d} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Profile pop-up; closing it (or a successful booking) sets profile back to null. */}
      <Modal open={!!profile} onClose={() => setProfile(null)} size="lg">
        {profile && <DoctorProfile doctor={profile} me={dir.me} onBooked={() => setProfile(null)} />}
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
  onBooked,
}: {
  doctor: DirectoryDoctor;
  /** The patient's position, if shared - drawn on the clinic map. */
  me: LatLng | null;
  onBooked: () => void;
}) {
  const clinicPos = clinicLatLng(doctor);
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
        <BookingForm doctor={doctor} onDone={onBooked} />
      </div>
    </div>
  );
}

/**
 * Booking form for one doctor.
 * - Loads the doctor's ACTIVE weekly slots; they also refresh live if the doctor changes them.
 * - Validation before sending: a slot and a date are required, and the date must fall on the
 *   slot's weekday (e.g. a Monday slot needs a Monday date). The date picker blocks past dates
 *   with min={todayISO()}.
 * - On success the server creates the appointment with status "Requested" and notifies the
 *   doctor.
 */
function BookingForm({ doctor, onDone }: { doctor: DirectoryDoctor; onDone: () => void }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [slotId, setSlotId] = useState("");
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<Slot[]>(`/slots/doctor/${doctor._id}`)
      .then((res) => setSlots(res.data))
      .finally(() => setLoading(false));
  }, [doctor._id]);
  // The doctor's availability updates live while this booking form is open.
  useLive(["slots"], () =>
    api.get<Slot[]>(`/slots/doctor/${doctor._id}`).then((res) => setSlots(res.data)).catch(() => {})
  );

  // dateMismatch is true when the chosen date's weekday differs from the slot's weekday; it
  // shows a red hint and disables the Confirm button.
  const selectedSlot = slots.find((s) => s._id === slotId);
  const dateMismatch =
    selectedSlot && date && weekdayOf(date) !== selectedSlot.dayOfWeek;

  /**
   * Sends POST /appointments. If someone else booked the same slot and date first, the server
   * answers 409 and the error message is shown.
   */
  async function book(e: React.FormEvent) {
    e.preventDefault();
    if (!slotId || !date) {
      toast.error("Pick a slot and a date.");
      return;
    }
    if (dateMismatch) {
      toast.error(`This slot runs on ${DAYS[selectedSlot!.dayOfWeek]}s — pick that weekday.`);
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
      toast.success("Appointment requested! Track it under 'My Appointments'.");
      onDone();
    } catch (err) {
      toast.error(apiError(err));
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
        <Clock size={16} /> This doctor has no available slots yet.
      </div>
    );

  return (
    <form onSubmit={book} className="space-y-5">
      <div>
        <label className="label">Choose a slot</label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {/*
            Slot buttons, e.g. "Mon · Morning / 9:00 AM – 9:30 AM"; the selected slot is
            highlighted.
          */}
          {slots.map((s) => (
            <button
              type="button"
              key={s._id}
              onClick={() => setSlotId(s._id)}
              className={`rounded-xl border px-2 py-2 text-xs transition ${
                slotId === s._id
                  ? "border-brand-500 bg-brand-50 text-brand-700 ring-1 ring-brand-200"
                  : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <span className="block font-semibold">{DAYS_SHORT[s.dayOfWeek]} · {timePeriod(s.startTime)}</span>
              <span className="mt-0.5 block">{formatSlotTime(s.startTime, s.endTime)}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label">
          Date{" "}
          {/* Hint telling the patient which weekday the date must be. */}
          {selectedSlot && (
            <span className="text-xs font-normal text-slate-400">
              (must be a {DAYS[selectedSlot.dayOfWeek]})
            </span>
          )}
        </label>
        <input
          className="input"
          type="date"
          min={todayISO()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        {dateMismatch && (
          <p className="mt-1 text-xs text-rose-600">
            Pick a {DAYS[selectedSlot!.dayOfWeek]} for this slot.
          </p>
        )}
      </div>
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
      <button className="btn-primary w-full" disabled={busy || !!dateMismatch}>
        <CalendarPlus size={16} /> {busy ? "Booking…" : "Confirm booking"}
      </button>
    </form>
  );
}
