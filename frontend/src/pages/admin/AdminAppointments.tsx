/**
 * pages/admin/AdminAppointments.tsx - ALL APPOINTMENTS page of the ADMIN console.
 *
 * A read-only overview of every appointment in the clinic (all doctors and patients), with
 * status filter chips and counts. It updates live as patients book and doctors change statuses.
 *
 * Responsive design: on phones each appointment is a card; from the md breakpoint (768px) the
 * same data is shown as a table.
 */

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ClipboardList } from "lucide-react";
import { api, apiError } from "../../api/client";
import type { Appointment, AppointmentStatus } from "../../api/types";
import { SkeletonList } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBadge } from "../../components/StatusBadge";
import { DAYS_SHORT, formatDate } from "../../lib/format";
import { useLive } from "../../context/RealtimeContext";

/** Status filter chips; "All" shows everything. */
const FILTERS: (AppointmentStatus | "All")[] = [
  "All",
  "Requested",
  "Confirmed",
  "Completed",
  "Cancelled",
];

/** Page component. */
export default function AdminAppointments() {
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");

  /** Fetches every appointment (admin-only API). */
  function load() {
    return api
      .get<Appointment[]>("/appointments")
      .then((res) => setAppts(res.data))
      .catch((err) => toast.error(apiError(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);
  // Live updates from any booking or status change in the clinic.
  useLive(["appointments", "bills", "prescriptions"], load);

  // Count of appointments for each status (shown in the chips).
  const counts = FILTERS.reduce((acc, f) => {
    acc[f] = f === "All" ? appts.length : appts.filter((a) => a.status === f).length;
    return acc;
  }, {} as Record<string, number>);

  const visible = filter === "All" ? appts : appts.filter((a) => a.status === filter);

  if (loading) return <SkeletonList rows={5} />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">All Appointments</h1>
        <p className="text-sm text-slate-500">Every appointment across the clinic.</p>
      </div>

      {/*
        Filter chips: on phones they scroll sideways in one row; from sm: they wrap onto
        several lines.
      */}
      <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === f
                ? "bg-brand-600 text-white shadow-sm"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {f}
            <span className={`rounded-full px-1.5 text-[10px] ${filter === f ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>
              {counts[f]}
            </span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No appointments" message="Nothing matches this filter." />
      ) : (
        <>
          {/* Phone layout: one card per appointment (hidden from md: upwards). */}
          <div className="space-y-3 md:hidden">
            {visible.map((a) => (
              <article key={a._id} className="card space-y-3">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold text-slate-800">{a.patient?.name}</p><p className="truncate text-sm text-slate-500">with {a.doctor?.user?.name}</p></div><StatusBadge status={a.status} /></div>
                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs"><div><p className="text-slate-400">Specialty</p><p className="font-semibold text-brand-600">{a.doctor?.specialty}</p></div><div><p className="text-slate-400">Date</p><p className="font-semibold text-slate-700">{formatDate(a.date)}</p></div><div className="col-span-2"><p className="text-slate-400">Slot</p><p className="font-semibold text-slate-700">{DAYS_SHORT[a.slot?.dayOfWeek]} {a.slot?.startTime}–{a.slot?.endTime}</p></div></div>
              </article>
            ))}
          </div>
          {/*
            Desktop layout: a table (hidden on phones). min-w-[760px] keeps columns
            readable; the wrapper scrolls if the screen is narrower.
          */}
          <div className="card hidden overflow-x-auto p-0 md:block">
          <table className="min-w-[760px] w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Doctor</th>
                <th className="px-5 py-3">Specialty</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Slot</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((a) => (
                <tr key={a._id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                  <td className="px-5 py-3 font-medium text-slate-700">{a.patient?.name}</td>
                  <td className="px-5 py-3 text-slate-600">{a.doctor?.user?.name}</td>
                  <td className="px-5 py-3 text-brand-600">{a.doctor?.specialty}</td>
                  <td className="px-5 py-3 text-slate-500">{formatDate(a.date)}</td>
                  <td className="px-5 py-3 text-slate-500">
                    {/* Slot shown as weekday + time range, e.g. "Mon 09:00–09:30". */}
                    {DAYS_SHORT[a.slot?.dayOfWeek]} {a.slot?.startTime}–{a.slot?.endTime}
                  </td>
                  <td className="px-5 py-3"><StatusBadge status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}
    </div>
  );
}
