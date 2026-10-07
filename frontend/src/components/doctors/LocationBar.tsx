/**
 * components/doctors/LocationBar.tsx - search options for the doctor directory:
 * "Use my location" (sort by distance), a city filter (for patients who do not share location)
 * and the sort order. The state lives in the useDirectory hook.
 */

import { LocateFixed, Loader2, X, ArrowUpDown, MapPin } from "lucide-react";
import type { DirectorySort } from "../../api/types";
import type { DirectoryState } from "./useDirectory";

const SORT_LABELS: Record<DirectorySort, string> = {
  nearest: "Nearest first",
  rating: "Top rated",
  experience: "Most experienced",
  fee: "Lowest fee",
};

export function LocationBar({ dir }: { dir: DirectoryState }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      {dir.me ? (
        // Location in use: show it, with a button to stop using it.
        <span className="inline-flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 ring-1 ring-blue-100">
          <LocateFixed size={16} /> Using your location
          <button type="button" onClick={dir.clearLocation} className="rounded p-0.5 hover:bg-blue-100" aria-label="Stop using my location">
            <X size={14} />
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => void dir.locate()} disabled={dir.locating} className="btn-outline">
          {dir.locating ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />}
          {dir.locating ? "Finding you…" : "Use my location"}
        </button>
      )}

      {/* City filter - only useful when the location is not shared. */}
      {!dir.me && dir.cities.length > 0 && (
        <div className="relative sm:w-48">
          <MapPin size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <select className="select pl-9" value={dir.city} onChange={(e) => dir.setCity(e.target.value)} aria-label="City">
            <option value="">All cities</option>
            {dir.cities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      )}

      <div className="relative sm:w-52">
        <ArrowUpDown size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <select
          className="select pl-9"
          value={dir.sort || (dir.me ? "nearest" : "rating")}
          onChange={(e) => dir.setSort(e.target.value as DirectorySort)}
          aria-label="Sort doctors"
        >
          {(Object.keys(SORT_LABELS) as DirectorySort[]).map((s) => (
            // "Nearest first" needs the patient's location.
            <option key={s} value={s} disabled={s === "nearest" && !dir.me}>
              {SORT_LABELS[s]}{s === "nearest" && !dir.me ? " (share location)" : ""}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
