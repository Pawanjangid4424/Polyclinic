/**
 * pages/admin/AdminPatients.tsx - PATIENT RECORDS page of the ADMIN console.
 *
 * Shows every registered patient with contact details, number of completed visits, last visit
 * date, unpaid dues and a FOLLOW-UP status calculated by the backend:
 * - "new"    : the patient has no completed visit yet,
 * - "due"    : the last visit was more than 90 days ago -> a good time to recommend a check-up,
 * - "active" : visited within the last 90 days.
 * Four summary tiles, an alert for patients due for follow-up, filter chips, and a card layout
 * on phones / table layout on desktop.
 */

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Users, BellRing, UserPlus, Activity, Phone, Mail } from "lucide-react";
import { api, apiError } from "../../api/client";
import type { AdminPatientsResponse, AdminPatient } from "../../api/types";
import { SkeletonList } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/EmptyState";
import { inr, formatDate } from "../../lib/format";
import { useLive } from "../../context/RealtimeContext";

/** Badge colour and label for each follow-up status. */
const FOLLOW: Record<string, { cls: string; label: string }> = {
  due: { cls: "bg-rose-50 text-rose-700 ring-rose-200", label: "Due for follow-up" },
  new: { cls: "bg-blue-50 text-blue-700 ring-blue-200", label: "New patient" },
  active: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", label: "Active" },
};

/** Filter chips; FILTER_LABEL maps the internal value to the text shown on the chip. */
const FILTERS = ["All", "due", "new", "active"] as const;
const FILTER_LABEL: Record<string, string> = { All: "All", due: "Due", new: "New", active: "Active" };

/** Page component. */
export default function AdminPatients() {
  const [data, setData] = useState<AdminPatientsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");

  /** Fetches the summary counts and the patient records (admin-only API). */
  function load() {
    return api
      .get<AdminPatientsResponse>("/admin/patients")
      .then((r) => setData(r.data))
      .catch((e) => toast.error(apiError(e)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);
  // New registrations, visits and payments change these numbers, so the page refreshes on those
  // events.
  useLive(["patients", "appointments", "bills"], load);

  if (loading) return <SkeletonList rows={5} />;
  if (!data) return null;

  // Patients matching the selected follow-up filter.
  const visible =
    filter === "All" ? data.records : data.records.filter((r) => r.followUp === filter);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Patient Records</h1>
        <p className="text-sm text-slate-500">
          Track patient visits and spot who's due for a follow-up to recommend appointments.
        </p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Users} label="Total patients" value={data.summary.total} tone="bg-brand-50 text-brand-600" />
        <Stat icon={BellRing} label="Due for follow-up" value={data.summary.due} tone="bg-rose-50 text-rose-600" />
        <Stat icon={UserPlus} label="New patients" value={data.summary.newPatients} tone="bg-blue-50 text-blue-600" />
        <Stat icon={Activity} label="Active" value={data.summary.active} tone="bg-emerald-50 text-emerald-600" />
      </div>

      {/* Highlight box shown only when some patients are due for a follow-up. */}
      {data.summary.due > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-100 bg-rose-50 px-3 py-3 text-sm text-rose-700 sm:px-4">
          <BellRing size={16} className="mt-0.5 shrink-0" />
          <span>
            <b>{data.summary.due}</b> patient{data.summary.due > 1 ? "s" : ""} haven't visited in over 3 months —
            a great opportunity to recommend a check-up.
          </span>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === f
                ? "bg-brand-600 text-white shadow-sm"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {FILTER_LABEL[f]}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={Users} title="No patients here" message="Nothing matches this filter." />
      ) : (
        <>
          {/* Phone layout: cards. Desktop layout (md:block): table. */}
          <div className="space-y-3 md:hidden">
            {visible.map((p) => <PatientCard key={p._id} p={p} />)}
          </div>
          <div className="card hidden overflow-x-auto p-0 md:block">
          <table className="min-w-[760px] w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3">Patient</th>
                <th className="px-5 py-3">Contact</th>
                <th className="px-5 py-3">Visits</th>
                <th className="px-5 py-3">Last visit</th>
                <th className="px-5 py-3">Dues</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <PatientRow key={p._id} p={p} />
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Mobile card for one patient (name, age/sex, follow-up badge, phone, email, visits, last
 * visit, dues).
 */
function PatientCard({ p }: { p: AdminPatient }) {
  const f = FOLLOW[p.followUp];
  return <article className="card space-y-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-bold text-slate-800">{p.name}</p><p className="text-xs capitalize text-slate-400">{p.age ? `${p.age} yrs` : "Age not added"}{p.gender ? ` · ${p.gender}` : ""}</p></div><span className={`badge shrink-0 ring-1 ${f.cls}`}>{f.label}</span></div><div className="space-y-1 border-t border-slate-100 pt-3"><p className="flex items-center gap-2 break-all text-xs text-slate-500"><Phone size={13} className="shrink-0" />{p.phone ?? "—"}</p><p className="flex items-center gap-2 break-all text-xs text-slate-500"><Mail size={13} className="shrink-0" />{p.email}</p></div><div className="grid grid-cols-3 gap-2 text-xs"><div><p className="text-slate-400">Visits</p><p className="font-bold text-slate-700">{p.totalVisits}</p></div><div><p className="text-slate-400">Last visit</p><p className="font-semibold text-slate-700">{p.lastVisit ? formatDate(p.lastVisit) : "Never"}</p></div><div><p className="text-slate-400">Dues</p><p className={p.dues > 0 ? "font-bold text-amber-600" : "text-slate-500"}>{p.dues > 0 ? inr(p.dues) : "—"}</p></div></div></article>;
}

/** Desktop table row for one patient; dues are highlighted in amber when greater than zero. */
function PatientRow({ p }: { p: AdminPatient }) {
  const f = FOLLOW[p.followUp];
  return (
    <tr className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
      <td className="px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-bold text-white">
            {p.name.charAt(0)}
          </span>
          <div>
            <p className="font-semibold text-slate-800">{p.name}</p>
            <p className="text-xs text-slate-400">
              {p.age ? `${p.age} yrs` : "—"}
              {p.gender ? ` · ${p.gender}` : ""}
            </p>
          </div>
        </div>
      </td>
      <td className="px-5 py-3">
        <p className="flex items-center gap-1.5 text-xs text-slate-500"><Phone size={12} /> {p.phone ?? "—"}</p>
        <p className="flex items-center gap-1.5 text-xs text-slate-400"><Mail size={12} /> {p.email}</p>
      </td>
      <td className="px-5 py-3 font-semibold text-slate-700">{p.totalVisits}</td>
      <td className="px-5 py-3 text-slate-500">{p.lastVisit ? formatDate(p.lastVisit) : "Never"}</td>
      <td className="px-5 py-3">
        {p.dues > 0 ? (
          <span className="font-semibold text-amber-600">{inr(p.dues)}</span>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
      <td className="px-5 py-3">
        <span className={`badge ring-1 ${f.cls}`}>{f.label}</span>
      </td>
    </tr>
  );
}

/** Summary tile with an icon, a label and a number. */
function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="card flex items-center gap-3">
      <span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}>
        <Icon size={20} />
      </span>
      <div>
        <p className="text-xs text-slate-400">{label}</p>
        <p className="text-xl font-bold text-slate-800">{value}</p>
      </div>
    </div>
  );
}
