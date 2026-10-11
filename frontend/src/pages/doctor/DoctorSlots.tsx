/**
 * pages/doctor/DoctorSlots.tsx - MY AVAILABILITY SLOTS page of the DOCTOR portal.
 *
 * A slot is a weekly time window, e.g. "every Monday 09:00-09:30". Patients can only book the
 * doctor's ACTIVE slots. On this page the doctor can:
 * - add a slot (type + day + start time + end time; the server checks that start is before end).
 *   The type is "Clinic visit" (patient comes to the clinic) or "Video consult" (online call),
 * - disable/enable a slot temporarily (power button) without deleting it,
 * - delete a slot (after confirmation).
 * Slots are displayed grouped by weekday and sorted by start time.
 */

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Plus, Clock, Trash2, Power, Video, Building2 } from "lucide-react";
import { api, apiError } from "../../api/client";
import type { ConsultMode, Slot } from "../../api/types";
import { SkeletonList } from "../../components/ui/Skeleton";
import { EmptyState } from "../../components/ui/EmptyState";
import { useConfirm } from "../../components/ui/ConfirmDialog";
import { DAYS, formatSlotTime, timePeriod } from "../../lib/format";
import { useLive } from "../../context/RealtimeContext";

/** Page component. `form` holds the values of the "add slot" form (default Monday 09:00-09:30). */
export default function DoctorSlots() {
  const confirm = useConfirm();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ dayOfWeek: 1, startTime: "09:00", endTime: "09:30", mode: "clinic" as ConsultMode });
  const [busy, setBusy] = useState(false);

  // Reload when slots change.
  useLive(["slots"], load);

  /** Fetches this doctor's slots (active and inactive). */
  async function load() {
    try {
      const res = await api.get<Slot[]>("/slots/mine");
      setSlots(res.data);
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  /** Creates a new slot. Number() converts the day from the select (text) to a number 0-6. */
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/slots", {
        dayOfWeek: Number(form.dayOfWeek),
        startTime: form.startTime,
        endTime: form.endTime,
        mode: form.mode,
      });
      toast.success(form.mode === "video" ? "Video consult slot added" : "Slot added");
      load();
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  /** Flips isActive. Inactive slots stay saved but cannot be booked by patients. */
  async function toggle(slot: Slot) {
    try {
      await api.patch(`/slots/${slot._id}`, { isActive: !slot.isActive });
      load();
    } catch (err) {
      toast.error(apiError(err));
    }
  }

  /** Deletes a slot after the user confirms. */
  async function remove(id: string) {
    const ok = await confirm({ title: "Delete this slot?", danger: true, confirmText: "Delete" });
    if (!ok) return;
    try {
      await api.delete(`/slots/${id}`);
      toast.success("Slot removed");
      load();
    } catch (err) {
      toast.error(apiError(err));
    }
  }

  // Group slots by weekday: for each day 0-6 collect its slots sorted by start time ("HH:mm"
  // strings sort correctly as text), then drop days without slots.
  const byDay = DAYS.map((_, day) => ({
    day,
    slots: slots
      .filter((s) => s.dayOfWeek === day)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
  })).filter((g) => g.slots.length > 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">My Availability Slots</h1>
        <p className="text-sm text-slate-500">Define the weekly time slots patients can book.</p>
      </div>

      {/*
        Add-slot form. type="time" shows the browser's time picker and produces "HH:mm"
        values.
      */}
      <form onSubmit={add} className="card flex flex-wrap items-end gap-3">
        {/* Slot type: two big toggle buttons (aria-pressed tells screen readers which is on). */}
        <div className="w-full">
          <label className="label">Slot type</label>
          <div className="grid gap-2 sm:max-w-md sm:grid-cols-2">
            {([
              { mode: "clinic", icon: Building2, title: "Clinic visit", hint: "Patient comes to your clinic" },
              { mode: "video", icon: Video, title: "Video consult", hint: "Online video call" },
            ] as const).map((o) => (
              <button
                key={o.mode}
                type="button"
                aria-pressed={form.mode === o.mode}
                onClick={() => setForm((f) => ({ ...f, mode: o.mode }))}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                  form.mode === o.mode
                    ? o.mode === "video"
                      ? "border-violet-400 bg-violet-50 ring-1 ring-violet-200"
                      : "border-brand-400 bg-brand-50 ring-1 ring-brand-200"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <o.icon size={18} className={o.mode === "video" ? "text-violet-600" : "text-brand-600"} />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">{o.title}</span>
                  <span className="block text-xs text-slate-500">{o.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-[140px] flex-1">
          <label className="label">Day</label>
          <select
            className="select"
            value={form.dayOfWeek}
            onChange={(e) => setForm((f) => ({ ...f, dayOfWeek: Number(e.target.value) }))}
          >
            {DAYS.map((d, i) => (
              <option key={i} value={i}>{d}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Start</label>
          <input
            className="input"
            type="time"
            value={form.startTime}
            onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
          />
        </div>
        <div>
          <label className="label">End</label>
          <input
            className="input"
            type="time"
            value={form.endTime}
            onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
          />
        </div>
        <button className={`btn-primary ${form.mode === "video" ? "!bg-violet-600 hover:!bg-violet-700" : ""}`} disabled={busy}>
          <Plus size={16} /> {busy ? "Adding…" : form.mode === "video" ? "Add video slot" : "Add slot"}
        </button>
      </form>

      {loading ? (
        <SkeletonList rows={3} />
      ) : byDay.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No slots yet"
          message="Add your weekly availability using the form above."
        />
      ) : (
        <div className="space-y-4">
          {byDay.map((g) => (
            <div key={g.day} className="card">
              <h3 className="mb-3 text-sm font-bold text-slate-700">{DAYS[g.day]}</h3>
              <div className="flex flex-wrap gap-2">
                {g.slots.map((s) => (
                  <div
                    key={s._id}
                    // Inactive slots are greyed out.
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition ${
                      s.isActive
                        ? s.mode === "video"
                          ? "border-violet-200 bg-violet-50/50"
                          : "border-slate-200 bg-white"
                        : "border-slate-200 bg-slate-50 text-slate-400"
                    }`}
                  >
                    {/* Video slots get a camera icon and violet colour. */}
                    {s.mode === "video" ? (
                      <Video size={14} className={s.isActive ? "text-violet-500" : "text-slate-300"} />
                    ) : (
                      <Clock size={14} className={s.isActive ? "text-brand-500" : "text-slate-300"} />
                    )}
                    <span><span className={`block text-xs ${s.mode === "video" && s.isActive ? "font-semibold text-violet-600" : "text-slate-400"}`}>{s.mode === "video" ? "Video consult" : timePeriod(s.startTime)}</span><span className="font-semibold">{formatSlotTime(s.startTime, s.endTime)}</span></span>
                    <button
                      onClick={() => toggle(s)}
                      className="text-slate-400 transition hover:text-brand-600"
                      title={s.isActive ? "Disable" : "Enable"}
                    >
                      <Power size={15} />
                    </button>
                    <button
                      onClick={() => remove(s._id)}
                      className="text-slate-400 transition hover:text-rose-600"
                      title="Delete"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
