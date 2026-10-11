/**
 * utils/doctorDirectory.ts - the DOCTOR DIRECTORY: finds doctors and adds the facts a patient
 * needs to choose one.
 *
 * For every doctor it adds:
 * - distanceKm      : how far the doctor's clinic is from the patient (only when the patient
 *                     shared their location) - calculated by MongoDB with a $geoNear query,
 * - rating          : average stars + number of ratings (from DoctorRating),
 * - patientsTreated : number of DIFFERENT patients with a Completed appointment,
 * - nextAvailable   : the first free CLINIC-visit slot in the next 14 days,
 * - nextVideo       : the first free VIDEO-consultation slot in the next 14 days.
 *
 * Ranking is done here by plain, explainable rules (nearest / top rated / most experienced /
 * lowest fee) - NOT by the AI. The AI only suggests the speciality.
 *
 * Used by routes/directory.routes.ts (Find a Doctor page) and routes/ai.routes.ts (Symptom
 * Checker results).
 */

import { Types } from "mongoose";
import { Doctor, GeoPoint } from "../models/Doctor";
import { DoctorRating } from "../models/DoctorRating";
import { Appointment } from "../models/Appointment";
import { Slot } from "../models/Slot";
import { localDate, localTime } from "./localTime";

export const DIRECTORY_SORTS = ["nearest", "rating", "experience", "fee"] as const;
export type DirectorySort = (typeof DIRECTORY_SORTS)[number];

export interface DirectoryQuery {
  specialty?: string;
  city?: string;
  ids?: (Types.ObjectId | string)[];
  lat?: number;
  lng?: number;
  sort?: DirectorySort;
}

/** How many days ahead we look for the next free slot. */
const LOOKAHEAD_DAYS = 14;

/**
 * Rating used for sorting ("Bayesian average"): every doctor starts with PRIOR_COUNT imaginary
 * ratings of PRIOR_AVERAGE stars. So a doctor with a single 5-star rating does not jump above
 * a doctor with 40 ratings averaging 4.7 - more ratings = more trust.
 */
const PRIOR_COUNT = 3;
const PRIOR_AVERAGE = 3.5;

/** Large fields that lists never need (the verification document is a big base64 file). */
const HIDDEN_FIELDS = { verificationDocument: 0, verificationDocumentName: 0 };

/** Converts a latitude/longitude pair into the GeoJSON point stored on a doctor. */
export function toGeoPoint(latitude: number, longitude: number): GeoPoint {
  // GeoJSON order is [longitude, latitude].
  return { type: "Point", coordinates: [longitude, latitude] };
}

/** Calendar date (YYYY-MM-DD) `offset` days after `start` (also YYYY-MM-DD). */
function addDays(start: string, offset: number): string {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

/** Same "today" rule as the booking route (routes/appointments.routes.ts): local date. */
const todayStr = () => localDate();

/** Current local time as HH:mm, to skip today's slots that have already started. */
const nowTime = () => localTime();

type Plain = Record<string, any>;

type FreeSlot = { date: string; startTime: string; endTime: string };

/** One doctor in the result: the doctor's own fields + the added facts. */
type Ranked = Plain & {
  distanceKm: number | null;
  rating: { average: number | null; count: number };
  patientsTreated: number;
  nextAvailable: FreeSlot | null;
  nextVideo: FreeSlot | null;
  _score: number;
};

/** Returns doctors matching the query, each with distance, rating, patients treated and next slot. */
export async function listDoctors(query: DirectoryQuery) {
  const filter: Plain = {};
  if (query.specialty) filter.specialty = query.specialty;
  // City match ignores upper/lower case ("jaipur" = "Jaipur"); special characters are escaped.
  if (query.city) filter.city = new RegExp(`^${query.city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  if (query.ids) filter._id = { $in: query.ids.map((id) => new Types.ObjectId(String(id))) };

  const hasLocation = query.lat !== undefined && query.lng !== undefined;
  let doctors: Plain[];

  if (hasLocation) {
    // 1) Doctors WITH a clinic pin, nearest first. $geoNear uses the 2dsphere index and writes
    //    the distance (in metres) into `distanceMeters`.
    const located: Plain[] = await Doctor.aggregate([
      {
        $geoNear: {
          near: toGeoPoint(query.lat!, query.lng!),
          distanceField: "distanceMeters",
          key: "location",
          spherical: true,
          query: filter,
        },
      },
      { $project: HIDDEN_FIELDS },
    ]);
    await Doctor.populate(located, { path: "user", select: "name" });

    // 2) Doctors WITHOUT a pin are still listed (after the located ones), just without distance.
    const others = await Doctor.find({ ...filter, _id: { $nin: located.map((d) => d._id), ...(filter._id ?? {}) } })
      .select(HIDDEN_FIELDS)
      .populate("user", "name")
      .lean();
    doctors = [...located, ...others];
  } else {
    doctors = await Doctor.find(filter).select(HIDDEN_FIELDS).populate("user", "name").lean();
  }

  if (doctors.length === 0) return [];
  const ids = doctors.map((d) => d._id);
  const today = todayStr();
  const lastDay = addDays(today, LOOKAHEAD_DAYS - 1);

  // All statistics are fetched for all doctors at once (4 queries in parallel), not per doctor.
  const [ratings, treated, slots, booked] = await Promise.all([
    DoctorRating.aggregate([
      { $match: { doctor: { $in: ids } } },
      { $group: { _id: "$doctor", average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]),
    // Group by (doctor, patient) first so a patient who visited 3 times counts once.
    Appointment.aggregate([
      { $match: { doctor: { $in: ids }, status: "Completed" } },
      { $group: { _id: { doctor: "$doctor", patient: "$patient" } } },
      { $group: { _id: "$_id.doctor", patients: { $sum: 1 } } },
    ]),
    Slot.find({ doctor: { $in: ids }, isActive: true }).sort({ startTime: 1 }).lean(),
    Appointment.find({ doctor: { $in: ids }, active: true, date: { $gte: today, $lte: lastDay } })
      .select("slot date")
      .lean(),
  ]);

  const ratingOf = new Map(ratings.map((r) => [String(r._id), r]));
  const treatedOf = new Map(treated.map((t) => [String(t._id), t.patients as number]));
  const takenSlots = new Set(booked.map((a) => `${a.slot}|${a.date}`));
  const time = nowTime();

  const result = doctors.map((d): Ranked => {
    const id = String(d._id);
    const r = ratingOf.get(id);

    // Next free slot: walk forward day by day; on each day take this doctor's slots for that
    // weekday in time order and return the first one that is not booked (and not already past).
    // Done separately for clinic visits and video consultations (slots without a mode are
    // clinic slots).
    const own = slots.filter((s) => String(s.doctor) === id);
    const firstFree = (list: typeof own): FreeSlot | null => {
      for (let offset = 0; offset < LOOKAHEAD_DAYS && list.length; offset++) {
        const date = addDays(today, offset);
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
        const free = list.find(
          (s) =>
            s.dayOfWeek === weekday &&
            !takenSlots.has(`${s._id}|${date}`) &&
            (offset > 0 || s.startTime > time)
        );
        if (free) return { date, startTime: free.startTime, endTime: free.endTime };
      }
      return null;
    };
    const nextAvailable = firstFree(own.filter((s) => s.mode !== "video"));
    const nextVideo = firstFree(own.filter((s) => s.mode === "video"));

    const { distanceMeters, ...doctor }: Plain = d;
    return {
      ...doctor,
      distanceKm: typeof distanceMeters === "number" ? Math.round(distanceMeters / 100) / 10 : null,
      rating: {
        average: r ? Math.round(r.average * 10) / 10 : null,
        count: r ? (r.count as number) : 0,
      },
      patientsTreated: treatedOf.get(id) ?? 0,
      nextAvailable,
      nextVideo,
      // Only used for sorting below.
      _score: r ? (PRIOR_COUNT * PRIOR_AVERAGE + r.average * r.count) / (PRIOR_COUNT + r.count) : PRIOR_AVERAGE,
    };
  });

  const sort: DirectorySort = query.sort ?? (hasLocation ? "nearest" : "rating");
  const byRating = (a: Ranked, b: Ranked) =>
    b._score - a._score || b.rating.count - a.rating.count;

  result.sort((a, b) => {
    switch (sort) {
      case "nearest":
        // Doctors without a distance go to the end; ties are broken by rating.
        if (a.distanceKm === null || b.distanceKm === null) {
          if (a.distanceKm !== b.distanceKm) return a.distanceKm === null ? 1 : -1;
          return byRating(a, b);
        }
        return a.distanceKm - b.distanceKm || byRating(a, b);
      case "experience":
        return (b.experience ?? 0) - (a.experience ?? 0) || byRating(a, b);
      case "fee":
        return (a.consultationFee ?? 0) - (b.consultationFee ?? 0) || byRating(a, b);
      default:
        return byRating(a, b);
    }
  });

  return result.map(({ _score, ...doctor }) => doctor);
}
