/**
 * components/ui/TimePicker12.tsx - an easy 12-hour TIME PICKER: hour (1-12), minute and
 * AM / PM buttons.
 *
 * The browser's own <input type="time"> shows 24-hour times on many computers ("14:20"), which
 * made it easy to enter 2:20 AM by mistake. This picker always shows AM/PM, while the value it
 * reads and returns stays in the "HH:mm" 24-hour format the backend stores ("14:20").
 */

import { useRef } from "react";

/** "14:20" -> { hour: 2, minute: "20", pm: true } */
function split(value: string) {
  const [h = "9", m = "00"] = value.split(":");
  const hours = Number(h);
  return { hour: hours % 12 || 12, minute: m.padStart(2, "0"), pm: hours >= 12 };
}

/** { hour: 2, minute: "20", pm: true } -> "14:20" */
function join(hour: number, minute: string, pm: boolean) {
  const hours = (hour % 12) + (pm ? 12 : 0);
  return `${String(hours).padStart(2, "0")}:${minute}`;
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

export function TimePicker12({
  id,
  value,
  onChange,
  label,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Used for screen readers, e.g. "Start time". */
  label: string;
}) {
  const { hour, minute, pm } = split(value);
  // The newest value, so two quick changes (e.g. hour then AM/PM) build on each other even
  // before the parent has re-rendered.
  const latest = useRef(value);
  latest.current = value;
  /** Changes one part (hour, minute or AM/PM) of the newest value. */
  function update(part: Partial<{ hour: number; minute: string; pm: boolean }>) {
    const cur = split(latest.current);
    const next = join(part.hour ?? cur.hour, part.minute ?? cur.minute, part.pm ?? cur.pm);
    latest.current = next;
    onChange(next);
  }

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={label}>
      <select
        id={`${id}-hour`}
        className="select w-[4.5rem] px-2"
        value={hour}
        onChange={(e) => update({ hour: Number(e.target.value) })}
        aria-label={`${label} hour`}
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>{h}</option>
        ))}
      </select>
      <span className="font-bold text-slate-400">:</span>
      <select
        id={`${id}-minute`}
        className="select w-[4.5rem] px-2"
        value={minute}
        onChange={(e) => update({ minute: e.target.value })}
        aria-label={`${label} minute`}
      >
        {MINUTES.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      {/* AM / PM toggle - the selected one is filled. */}
      <div className="flex overflow-hidden rounded-xl border border-slate-200">
        {(["AM", "PM"] as const).map((p) => {
          const active = (p === "PM") === pm;
          return (
            <button
              key={p}
              type="button"
              aria-pressed={active}
              onClick={() => update({ pm: p === "PM" })}
              className={`px-2.5 py-2 text-xs font-bold transition ${active ? "bg-brand-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"}`}
            >
              {p}
            </button>
          );
        })}
      </div>
    </div>
  );
}
