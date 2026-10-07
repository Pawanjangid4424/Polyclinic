/**
 * pages/doctor/DoctorPrescriptions.tsx - PRESCRIPTIONS page of the DOCTOR portal.
 *
 * Lists the doctor's COMPLETED visits, shows whether each already has a prescription, and lets
 * the doctor add or edit it. Handy feature: while writing, the doctor can reuse a previous
 * prescription of the SAME patient (e.g. for a repeat visit) with one click.
 */

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ClipboardPlus, FileText, History, Pill } from "lucide-react";
import { api, apiError } from "../../api/client";
import type { Appointment } from "../../api/types";
import { EmptyState } from "../../components/ui/EmptyState";
import { Modal } from "../../components/ui/Modal";
import { SkeletonList } from "../../components/ui/Skeleton";
import { formatDate } from "../../lib/format";
import { useLive } from "../../context/RealtimeContext";

/** Page component. `selected` is the appointment whose editor is open (null = closed). */
export default function DoctorPrescriptions() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Appointment | null>(null);

  // Keeps the list in sync with changes made elsewhere.
  useLive(["appointments", "prescriptions"], load);

  /** Fetches all of the doctor's appointments. */
  async function load() {
    try {
      const response = await api.get<Appointment[]>("/appointments/doctor");
      setAppointments(response.data);
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  // Only completed visits can have a prescription.
  const completed = useMemo(
    () => appointments.filter((appointment) => appointment.status === "Completed"),
    [appointments]
  );

  if (loading) return <SkeletonList rows={4} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Prescriptions</h1>
        <p className="text-sm text-slate-500">Create, update and reuse prescriptions from completed visits.</p>
      </div>

      {completed.length === 0 ? (
        <EmptyState icon={FileText} title="No completed visits" message="Complete an appointment before adding its prescription." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {completed.map((appointment) => (
            <article key={appointment._id} className="card flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-800">{appointment.patient?.name}</p>
                  <p className="text-sm text-slate-500">{formatDate(appointment.date)} · {appointment.reason || "General consultation"}</p>
                </div>
                <span className={`badge ${appointment.prescription ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                  {appointment.prescription ? "Prescription saved" : "Prescription pending"}
                </span>
              </div>

              {appointment.prescription && (
                <div className="grid gap-3 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-2">
                  <div><p className="font-semibold text-slate-700">Clinical notes</p><p className="mt-1 line-clamp-3 text-slate-500">{appointment.prescription.notes}</p></div>
                  <div><p className="font-semibold text-slate-700">Medicines</p><p className="mt-1 line-clamp-3 whitespace-pre-line text-slate-500">{appointment.prescription.medicines || "—"}</p></div>
                </div>
              )}

              <button className="btn-primary mt-auto w-full" onClick={() => setSelected(appointment)}>
                <ClipboardPlus size={16} /> {appointment.prescription ? "Edit prescription" : "Add prescription"}
              </button>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.prescription ? "Edit prescription" : "Add prescription"}
        subtitle={selected ? `For ${selected.patient?.name}` : ""}
      >
        {selected && (
          <PrescriptionEditor
            appointment={selected}
            // Previous prescriptions of the same patient: other completed visits with this
            // patient that already have a prescription.
            previous={completed.filter(
              (item) => item._id !== selected._id && item.patient?._id === selected.patient?._id && item.prescription
            )}
            onSaved={() => {
              setSelected(null);
              void load();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

/**
 * Prescription editor. Clicking a previous prescription's date copies its notes and medicines
 * into the form, where they can be edited before saving.
 */
function PrescriptionEditor({ appointment, previous, onSaved }: {
  appointment: Appointment;
  previous: Appointment[];
  onSaved: () => void;
}) {
  const [notes, setNotes] = useState(appointment.prescription?.notes ?? "");
  const [medicines, setMedicines] = useState(appointment.prescription?.medicines ?? "");
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post(`/prescriptions/appointment/${appointment._id}`, { notes, medicines });
      toast.success("Prescription saved");
      onSaved();
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {/*
        "Previous prescriptions" box is shown only if this patient has earlier
        prescriptions.
      */}
      {previous.length > 0 && (
        <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-blue-800"><History size={16} /> Previous prescriptions</p>
          <p className="mt-1 text-xs text-blue-600">Select one to reuse its notes and medicines.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {previous.map((item) => (
              <button
                key={item._id}
                type="button"
                className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-100"
                onClick={() => {
                  setNotes(item.prescription?.notes ?? "");
                  setMedicines(item.prescription?.medicines ?? "");
                }}
              >
                {formatDate(item.date)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <label className="label">Clinical notes / diagnosis</label>
        <textarea className="input" rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Diagnosis, advice and follow-up instructions" required />
      </div>
      <div>
        <label className="label flex items-center gap-2"><Pill size={15} /> Medicines</label>
        <textarea className="input" rows={5} value={medicines} onChange={(event) => setMedicines(event.target.value)} placeholder="Medicine name, dosage, frequency and duration" />
      </div>
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Save prescription"}</button>
    </form>
  );
}
