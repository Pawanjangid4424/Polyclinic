/**
 * components/video/JoinCallButton.tsx - the video-consultation controls shown on an appointment
 * card (patient's My Appointments and doctor's Appointments):
 * - <ModeBadge>       : "Video consult" / "Clinic visit" label,
 * - <JoinCallButton>  : "Join video call" while the call is open; before that a small
 *                       "Call opens at 9:50 AM" hint; nothing once the window has passed.
 * The button re-checks the time every 20 seconds, so it appears on its own at the right time.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Video, Building2, Clock } from "lucide-react";
import type { Appointment } from "../../api/types";
import { callPhase, callWindow, clock } from "./callWindow";
import { todayISO } from "../../lib/format";

/** Small label telling whether the appointment is a video consultation or a clinic visit. */
export function ModeBadge({ mode }: { mode?: Appointment["mode"] }) {
  return mode === "video" ? (
    <span className="badge bg-violet-50 text-violet-700 ring-1 ring-violet-200">
      <Video size={12} /> Video consult
    </span>
  ) : (
    <span className="badge bg-slate-100 text-slate-600 ring-1 ring-slate-200">
      <Building2 size={12} /> Clinic visit
    </span>
  );
}

export function JoinCallButton({ appointment }: { appointment: Appointment }) {
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(timer);
  }, []);

  const { slot } = appointment;
  if (appointment.mode !== "video" || appointment.status !== "Confirmed" || !slot) return null;

  const phase = callPhase(appointment.date, slot.startTime, slot.endTime, now);
  if (phase === "over") return null;

  if (phase === "before") {
    // Only show the opening time on the day of the appointment, to keep other cards calm.
    if (appointment.date !== todayISO()) return null;
    return (
      <span className="badge bg-violet-50 text-violet-700 ring-1 ring-violet-100">
        <Clock size={12} /> Call opens at {clock(callWindow(appointment.date, slot.startTime, slot.endTime).opensAt)}
      </span>
    );
  }

  return (
    <button
      className="btn-sm inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 font-semibold text-white shadow-sm shadow-violet-500/30 transition hover:bg-violet-700"
      onClick={() => navigate(`/consult/${appointment._id}`)}
    >
      {/* Pulsing dot = the call is open now. */}
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/80" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
      </span>
      <Video size={14} /> Join video call
    </button>
  );
}
