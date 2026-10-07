/**
 * pages/patient/PatientPrescriptions.tsx - MY PRESCRIPTIONS page for patients.
 *
 * Lists the digital prescriptions written by doctors for the patient's completed visits and
 * lets
 * the patient download/print each one as a PDF. Prescriptions arrive together with the
 * patient's
 * appointments (each appointment may contain a `prescription`).
 */

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Download, FileText, Pill, Stethoscope } from "lucide-react";
import { api, apiError } from "../../api/client";
import type { Appointment } from "../../api/types";
import { EmptyState } from "../../components/ui/EmptyState";
import { SkeletonList } from "../../components/ui/Skeleton";
import { formatDate } from "../../lib/format";
import { useLive } from "../../context/RealtimeContext";

/**
 * SECURITY: replaces the characters & < > " ' with HTML entities. The prescription text is
 * inserted into an HTML page below, so escaping prevents any text from being treated as HTML or
 * script (XSS protection).
 */
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character] ?? character);
}

/**
 * Creates a printable prescription without any PDF library:
 * 1. opens a new browser window (pop-ups must be allowed),
 * 2. writes a small HTML page with inline CSS styles into it (clinic name, patient, doctor,
 *    date, clinical notes, medicines),
 * 3. opens the browser's Print dialog, where the user can choose "Save as PDF".
 * The @media print rule hides the button and border when printing.
 */
function downloadPrescription(appointment: Appointment) {
  if (!appointment.prescription) return;
  const doctor = appointment.doctor?.user?.name ?? "Doctor";
  const patient = appointment.patient?.name ?? "Patient";
  const popup = window.open("", "_blank", "width=850,height=900");
  if (!popup) {
    toast.error("Please allow pop-ups to download the prescription.");
    return;
  }
  popup.document.write(`<!doctype html><html><head><title>Prescription - ${escapeHtml(patient)}</title><style>
    body{font-family:Arial,sans-serif;color:#172033;margin:0;padding:40px} .sheet{max-width:760px;margin:auto;border:1px solid #dbe3ef;padding:36px;border-radius:16px}
    h1{color:#1667d9;margin:0} .sub{color:#64748b;margin-top:6px}.row{display:flex;justify-content:space-between;gap:20px;border-bottom:1px solid #e2e8f0;padding:22px 0}
    .box{background:#f8fafc;border-radius:12px;padding:18px;margin-top:22px}.box h3{margin:0 0 10px}.content{white-space:pre-wrap;line-height:1.6}.footer{margin-top:36px;color:#64748b;font-size:12px}
    @media print{body{padding:0}.sheet{border:0}.no-print{display:none}}
  </style></head><body><div class="sheet"><h1>Polyclinic</h1><p class="sub">Digital Prescription</p>
    <div class="row"><div><strong>Patient</strong><br>${escapeHtml(patient)}</div><div><strong>Doctor</strong><br>${escapeHtml(doctor)}</div><div><strong>Visit date</strong><br>${escapeHtml(formatDate(appointment.date))}</div></div>
    <div class="box"><h3>Clinical notes</h3><div class="content">${escapeHtml(appointment.prescription.notes)}</div></div>
    <div class="box"><h3>Medicines</h3><div class="content">${escapeHtml(appointment.prescription.medicines || "No medicines listed")}</div></div>
    <p class="footer">Generated from the Polyclinic patient portal. Please follow your doctor's instructions.</p>
    <button class="no-print" onclick="window.print()" style="margin-top:24px;padding:12px 20px;background:#1667d9;color:white;border:0;border-radius:8px;font-weight:bold;cursor:pointer">Download / Print PDF</button>
  </div></body></html>`);
  popup.document.close();
  popup.focus();
  setTimeout(() => popup.print(), 300);
}

/** Page component. */
export default function PatientPrescriptions() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);

  /** Loads the patient's appointments (each may include a prescription). */
  function load() {
    return api.get<Appointment[]>("/appointments/mine")
      .then((response) => setAppointments(response.data))
      .catch((error) => toast.error(apiError(error)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);
  // A new or edited prescription appears automatically, without refreshing the page.
  useLive(["prescriptions", "appointments"], load);

  // Keep only appointments that have a prescription. useMemo recalculates this only when
  // `appointments` changes.
  const prescriptions = useMemo(() => appointments.filter((appointment) => appointment.prescription), [appointments]);
  if (loading) return <SkeletonList rows={4} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">My Prescriptions</h1>
        <p className="text-sm text-slate-500">View and download prescriptions from your completed visits.</p>
      </div>

      {prescriptions.length === 0 ? (
        <EmptyState icon={FileText} title="No prescriptions yet" message="Your digital prescriptions will appear here after your doctor adds them." />
      ) : (
        // One card per prescription: doctor, speciality, date, clinical notes, medicines and
        // a download button. Two columns on extra-large screens.
        <div className="grid gap-4 xl:grid-cols-2">
          {prescriptions.map((appointment) => (
            <article key={appointment._id} className="card flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 font-bold text-slate-800"><Stethoscope size={17} className="text-brand-600" /> {appointment.doctor?.user?.name}</p>
                  <p className="mt-1 text-sm text-slate-500">{appointment.doctor?.specialty} · {formatDate(appointment.date)}</p>
                </div>
                <span className="badge bg-emerald-50 text-emerald-700">Digital Rx</span>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 text-sm">
                <p className="font-semibold text-slate-700">Clinical notes</p>
                <p className="mt-1 whitespace-pre-line text-slate-600">{appointment.prescription?.notes}</p>
              </div>
              <div className="rounded-xl bg-brand-50 p-4 text-sm">
                <p className="flex items-center gap-2 font-semibold text-brand-700"><Pill size={16} /> Medicines</p>
                <p className="mt-1 whitespace-pre-line text-slate-700">{appointment.prescription?.medicines || "No medicines listed"}</p>
              </div>
              <button className="btn-primary mt-auto w-full" onClick={() => downloadPrescription(appointment)}><Download size={16} /> Download prescription</button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
