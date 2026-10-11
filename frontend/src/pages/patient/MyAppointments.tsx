/**
 * pages/patient/MyAppointments.tsx - MY APPOINTMENTS page for patients.
 *
 * Lists all of the patient's appointments with doctor, speciality, date, time, status, the bill
 * (if any) and the prescription (if any). Patients can:
 * - cancel an appointment that is still Requested or Confirmed (after a confirmation dialog),
 * - open the prescription of a completed visit in a pop-up window,
 * - join a VIDEO consultation when its time comes ("Join video call"),
 * - rate the doctor of a completed visit (1-5 stars, once per visit). The rating is shown on
 *   the doctor's card in Find a Doctor and in the Symptom Checker.
 * The list updates live when the doctor confirms/completes a visit or a bill/prescription is
 * added.
 */

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { CalendarDays, Clock, FileText, XCircle, Receipt, Star } from "lucide-react";
import { api, apiError } from "../../api/client";
import type { Appointment, MyDoctorRating } from "../../api/types";
import { SkeletonList } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/EmptyState";
import { Modal } from "../../components/ui/Modal";
import { useConfirm } from "../../components/ui/ConfirmDialog";
import { StatusBadge } from "../../components/StatusBadge";
import { formatDate, inr } from "../../lib/format";
import { useLive } from "../../context/RealtimeContext";
import { StarInput } from "../../components/ui/Stars";
import { ModeBadge, JoinCallButton } from "../../components/video/JoinCallButton";

/**
 * Page component. `viewing` holds the appointment whose prescription is shown in the modal
 * (null = modal closed).
 */
export default function MyAppointments() {
  const confirm = useConfirm();
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState<Appointment | null>(null);
  // Stars already given, by appointment id (visits rated earlier show "You rated").
  const [myRatings, setMyRatings] = useState<Record<string, number>>({});
  // The visit being rated in the pop-up, with the chosen stars and comment.
  const [rating, setRating] = useState<{ appt: Appointment; stars: number; comment: string } | null>(null);
  const [savingRating, setSavingRating] = useState(false);

  // Refresh automatically on appointment, bill or prescription changes.
  useLive(["appointments", "bills", "prescriptions"], load);

  /** Fetches the logged-in patient's appointments (newest first). */
  async function load() {
    try {
      const res = await api.get<Appointment[]>("/appointments/mine");
      setAppts(res.data);
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    loadRatings();
  }, []);

  useLive(["ratings"], loadRatings);

  /** Fetches the ratings this patient has already given. */
  async function loadRatings() {
    try {
      const res = await api.get<MyDoctorRating[]>("/ratings/mine");
      setMyRatings(Object.fromEntries(res.data.map((r) => [r.appointment, r.rating])));
    } catch {
      // Ratings are optional extra information; the appointment list still works without them.
    }
  }

  /** Sends the rating. The server accepts it only for your own completed visit, once. */
  async function submitRating(e: React.FormEvent) {
    e.preventDefault();
    if (!rating || rating.stars < 1) {
      toast.error("Please choose 1 to 5 stars.");
      return;
    }
    setSavingRating(true);
    try {
      await api.post("/ratings", {
        appointmentId: rating.appt._id,
        rating: rating.stars,
        comment: rating.comment.trim() || undefined,
      });
      setMyRatings((current) => ({ ...current, [rating.appt._id]: rating.stars }));
      toast.success("Thank you for rating your doctor!");
      setRating(null);
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSavingRating(false);
    }
  }

  /**
   * Asks for confirmation, then changes the status to Cancelled. The server frees the slot so
   * other patients can book it and notifies the doctor.
   */
  async function cancel(id: string) {
    const ok = await confirm({
      title: "Cancel appointment?",
      message: "This will free the slot for other patients.",
      confirmText: "Yes, cancel",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.patch(`/appointments/${id}/status`, { status: "Cancelled" });
      toast.success("Appointment cancelled");
      load();
    } catch (err) {
      toast.error(apiError(err));
    }
  }

  if (loading) return <SkeletonList rows={4} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">My Appointments</h1>
        <p className="text-sm text-slate-500">Track and manage your visits.</p>
      </div>

      {appts.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No appointments yet"
          message="Book your first appointment from the Book Appointment tab."
        />
      ) : (
        <div className="space-y-3">
          {appts.map((a, i) => (
            <div
              key={a._id}
              className="card card-hover flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              style={{ animation: "var(--animate-slide-up)", animationDelay: `${i * 40}ms` }}
            >
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 font-bold text-white">
                  {/*
                    Avatar letter: first letter of the doctor's name without the "Dr."
                    prefix.
                  */}
                  {a.doctor?.user?.name?.replace(/^Dr\.?\s*/, "").charAt(0)}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-800">{a.doctor?.user?.name}</p>
                    <StatusBadge status={a.status} />
                    <ModeBadge mode={a.mode} />
                  </div>
                  <p className="text-sm text-brand-600">{a.doctor?.specialty}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                    <CalendarDays size={14} /> {formatDate(a.date)}
                    <span className="text-slate-300">·</span>
                    <Clock size={14} /> {a.slot?.startTime}–{a.slot?.endTime}
                  </p>
                  {a.reason && (
                    <p className="mt-1 text-xs text-slate-400">Reason: {a.reason}</p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Video consultation: join button while the call is open. */}
                <JoinCallButton appointment={a} />
                {/* Bill badge: green when paid, amber when unpaid. */}
                {a.bill && (
                  <span
                    className={`badge ${
                      a.bill.status === "paid"
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                    }`}
                  >
                    <Receipt size={12} /> {inr(a.bill.amount)} · {a.bill.status}
                  </span>
                )}
                {a.prescription && (
                  <button className="btn-outline btn-sm" onClick={() => setViewing(a)}>
                    <FileText size={14} /> Prescription
                  </button>
                )}
                {/* After a completed visit: rate the doctor once, then show the given stars. */}
                {a.status === "Completed" &&
                  (myRatings[a._id] ? (
                    <span className="badge bg-amber-50 text-amber-700 ring-1 ring-amber-200">
                      <Star size={12} className="fill-amber-400 text-amber-400" /> You rated {myRatings[a._id]}/5
                    </span>
                  ) : (
                    <button className="btn-outline btn-sm" onClick={() => setRating({ appt: a, stars: 0, comment: "" })}>
                      <Star size={14} /> Rate doctor
                    </button>
                  ))}
                {/*
                  Cancel is only possible before the visit; completed and cancelled
                  appointments cannot change.
                */}
                {(a.status === "Requested" || a.status === "Confirmed") && (
                  <button className="btn-danger btn-sm" onClick={() => cancel(a._id)}>
                    <XCircle size={14} /> Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Rating pop-up: stars (required) and a short optional comment. */}
      <Modal
        open={!!rating}
        onClose={() => setRating(null)}
        title="Rate your doctor"
        subtitle={rating ? `${rating.appt.doctor?.user?.name} · ${formatDate(rating.appt.date)}` : ""}
      >
        {rating && (
          <form onSubmit={submitRating} className="space-y-4">
            <div className="flex justify-center">
              <StarInput value={rating.stars} onChange={(stars) => setRating({ ...rating, stars })} size={34} />
            </div>
            <div>
              <label className="label">Comment <span className="text-slate-400">(optional)</span></label>
              <textarea
                className="input"
                rows={2}
                maxLength={500}
                value={rating.comment}
                onChange={(e) => setRating({ ...rating, comment: e.target.value })}
                placeholder="How was your visit?"
              />
            </div>
            <button className="btn-primary w-full" disabled={savingRating || rating.stars < 1}>
              <Star size={16} /> {savingRating ? "Saving…" : "Submit rating"}
            </button>
          </form>
        )}
      </Modal>

      {/*
        Prescription pop-up; `!!` converts the value to true/false to decide whether the
        modal is open.
      */}
      <Modal
        open={!!viewing?.prescription}
        onClose={() => setViewing(null)}
        title="Prescription"
        subtitle={
          viewing ? `${viewing.doctor?.user?.name} · ${formatDate(viewing.date)}` : ""
        }
      >
        {viewing?.prescription && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="mb-1 font-semibold text-slate-700">Clinical notes</p>
              <p className="text-slate-600">{viewing.prescription.notes}</p>
            </div>
            <div className="rounded-xl bg-brand-50 p-4">
              <p className="mb-1 font-semibold text-brand-700">Medicines</p>
              <p className="text-slate-700">{viewing.prescription.medicines || "—"}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
