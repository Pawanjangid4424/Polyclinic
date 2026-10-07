/**
 * components/doctors/useDirectory.ts - a React HOOK that loads doctors from the doctor
 * directory (GET /directory/doctors) and keeps the search options:
 * - me      : the patient's position after "Use my location" (kept only in memory),
 * - city    : chosen city (used when the patient does not share location),
 * - sort    : nearest / rating / experience / fee ("" = server default),
 * - cities  : list for the city dropdown.
 * The list reloads when an option changes and live when doctors, slots or ratings change.
 */

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { api, apiError } from "../../api/client";
import type { DirectoryDoctor, DirectorySort } from "../../api/types";
import { useLive } from "../../context/RealtimeContext";
import { getMyLocation, type LatLng } from "../../lib/geo";

export function useDirectory({
  specialty,
  initial,
}: {
  /** Only doctors of this speciality (Symptom Checker); undefined = all doctors. */
  specialty?: string;
  /** Doctors already loaded elsewhere (Symptom Checker result) - then nothing is fetched until an option changes. */
  initial?: DirectoryDoctor[];
} = {}) {
  const [doctors, setDoctors] = useState<DirectoryDoctor[]>(initial ?? []);
  const [loading, setLoading] = useState(!initial);
  const [me, setMe] = useState<LatLng | null>(null);
  const [city, setCity] = useState("");
  const [sort, setSort] = useState<DirectorySort | "">("");
  const [cities, setCities] = useState<string[]>([]);
  const [locating, setLocating] = useState(false);
  // false while showing `initial`; becomes true after the first option change.
  const [touched, setTouched] = useState(!initial);

  const load = useCallback(async () => {
    try {
      const res = await api.get<DirectoryDoctor[]>("/directory/doctors", {
        params: {
          specialty: specialty || undefined,
          // A shared location wins over the city filter.
          city: me ? undefined : city || undefined,
          lat: me?.lat,
          lng: me?.lng,
          sort: sort || undefined,
        },
      });
      setDoctors(res.data);
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setLoading(false);
    }
  }, [specialty, me, city, sort]);

  useEffect(() => {
    if (touched) void load();
  }, [load, touched]);

  useEffect(() => {
    api.get<string[]>("/directory/cities").then((res) => setCities(res.data)).catch(() => {});
  }, []);

  // New ratings, edited doctors or changed slots update distances/ratings/next slot live.
  useLive(["doctors", "slots", "ratings"], () => (touched ? load() : undefined));

  /** Asks for the browser location; on success the list is re-sorted nearest first. */
  async function locate() {
    setLocating(true);
    try {
      const pos = await getMyLocation();
      setMe(pos);
      setSort("nearest");
      setTouched(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not get your location");
    } finally {
      setLocating(false);
    }
  }

  return {
    doctors,
    loading,
    me,
    city,
    sort,
    cities,
    locating,
    locate,
    clearLocation: () => {
      setMe(null);
      if (sort === "nearest") setSort("");
      setTouched(true);
    },
    setCity: (value: string) => {
      setCity(value);
      setTouched(true);
    },
    setSort: (value: DirectorySort | "") => {
      setSort(value);
      setTouched(true);
    },
  };
}

export type DirectoryState = ReturnType<typeof useDirectory>;
