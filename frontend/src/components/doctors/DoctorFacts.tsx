/**
 * components/doctors/DoctorFacts.tsx - the facts that help a patient choose a doctor, plus the
 * clinic's Directions and Share buttons.
 *
 * - <DoctorFacts>    : clinic name & address, distance, star rating, patients treated and the
 *                      next free slot,
 * - <ClinicActions>  : "Directions" (opens Google Maps route) and "Share" (share sheet on phones,
 *                      copy on computers).
 * Used on the Find a Doctor page and in the Symptom Checker results.
 */

import toast from "react-hot-toast";
import { Building2, MapPin, Star, Users, CalendarClock, Navigation, Share2, Video } from "lucide-react";
import type { DirectoryDoctor } from "../../api/types";
import { clinicLine, directionsUrl, formatDistance, formatNextSlot, shareClinic } from "../../lib/geo";

/** Rating, patients treated, distance, clinic and next slot. `compact` hides the address line. */
export function DoctorFacts({ doctor, compact = false }: { doctor: DirectoryDoctor; compact?: boolean }) {
  return (
    <div className="space-y-1.5 text-xs text-slate-600">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* Doctors with no ratings yet get a "New" badge instead of 0 stars. */}
        {doctor.rating.count > 0 ? (
          <span className="flex items-center gap-1 font-semibold text-slate-700" title={`${doctor.rating.count} patient ratings`}>
            <Star size={13} className="fill-amber-400 text-amber-400" />
            {doctor.rating.average?.toFixed(1)}
            <span className="font-normal text-slate-400">({doctor.rating.count})</span>
          </span>
        ) : (
          <span className="badge bg-sky-50 text-sky-700 ring-1 ring-sky-100">New</span>
        )}
        <span className="flex items-center gap-1" title="Different patients with a completed visit">
          <Users size={13} className="text-violet-500" />
          {doctor.patientsTreated} {doctor.patientsTreated === 1 ? "patient" : "patients"} treated
        </span>
        {doctor.distanceKm !== null && (
          <span className="flex items-center gap-1 font-semibold text-brand-700">
            <MapPin size={13} /> {formatDistance(doctor.distanceKm)}
          </span>
        )}
      </div>

      {doctor.clinicName && (
        <p className="flex items-start gap-1.5">
          <Building2 size={13} className="mt-0.5 shrink-0 text-slate-400" />
          <span className="min-w-0">
            <span className="font-semibold text-slate-700">{doctor.clinicName}</span>
            {!compact && doctor.clinicAddress && <span className="text-slate-500"> · {doctor.clinicAddress}</span>}
          </span>
        </p>
      )}

      <p className="flex items-center gap-1.5">
        <CalendarClock size={13} className="shrink-0 text-slate-400" />
        {doctor.nextAvailable ? (
          <span>
            Next available: <span className="font-semibold text-emerald-700">{formatNextSlot(doctor.nextAvailable)}</span>
          </span>
        ) : (
          <span className="text-slate-400">No free slot in the next 2 weeks</span>
        )}
      </p>
      {/* Next free video-consultation slot (only when the doctor offers video slots). */}
      {doctor.nextVideo && (
        <p className="flex items-center gap-1.5">
          <Video size={13} className="shrink-0 text-violet-500" />
          <span>
            Video consult: <span className="font-semibold text-violet-700">{formatNextSlot(doctor.nextVideo)}</span>
          </span>
        </p>
      )}
    </div>
  );
}

/** Directions + Share buttons; nothing is shown when the doctor has no clinic address or pin. */
export function ClinicActions({ doctor }: { doctor: DirectoryDoctor }) {
  const route = directionsUrl(doctor);
  if (!route) return null;

  async function share() {
    try {
      const result = await shareClinic(doctor);
      if (result === "copied") toast.success("Clinic location copied - paste it anywhere to share.");
    } catch {
      toast.error(`Could not share. Address: ${clinicLine(doctor)}`);
    }
  }

  return (
    <div className="flex gap-2">
      {/* A normal link: Google Maps opens in a new tab (or the Maps app on phones). */}
      <a href={route} target="_blank" rel="noopener noreferrer" className="btn-outline btn-sm flex-1" title="Get directions in Google Maps">
        <Navigation size={14} /> Directions
      </a>
      <button type="button" onClick={() => void share()} className="btn-outline btn-sm flex-1" title="Share clinic location">
        <Share2 size={14} /> Share
      </button>
    </div>
  );
}
