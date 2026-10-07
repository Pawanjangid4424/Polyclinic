/**
 * routes/directory.routes.ts - DOCTOR DIRECTORY API (mounted at /api/directory). PUBLIC: no
 * login needed, so the landing-page Symptom Checker can use it too.
 *
 *   GET /doctors?specialty=&city=&lat=&lng=&sort=   doctors with distance, rating, patients
 *                                                   treated and next free slot
 *   GET /cities                                     cities that have at least one doctor
 *
 * Privacy: the patient's latitude/longitude are used only to calculate distances for this one
 * request. They are never saved.
 */

import { Router } from "express";
import { z } from "zod";
import { Doctor } from "../models/Doctor";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { DIRECTORY_SORTS, listDoctors } from "../utils/doctorDirectory";

const router = Router();

/** Query-string rules. Values arrive as text, so z.coerce turns "26.9" into the number 26.9. */
const directoryQuerySchema = z
  .object({
    specialty: z.string().max(80).optional(),
    city: z.string().max(80).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    sort: z.enum(DIRECTORY_SORTS).optional(),
  })
  .refine((q) => (q.lat === undefined) === (q.lng === undefined), {
    message: "Send both lat and lng",
  });

// GET /api/directory/doctors
router.get(
  "/doctors",
  asyncHandler(async (req, res) => {
    const parsed = directoryQuerySchema.safeParse(req.query);
    if (!parsed.success) throw new ApiError(400, "Invalid search options");
    const { specialty, city, lat, lng, sort } = parsed.data;
    // Empty strings from the form (e.g. "All specialties") mean "no filter".
    const doctors = await listDoctors({
      specialty: specialty || undefined,
      city: city || undefined,
      lat,
      lng,
      sort,
    });
    res.json(doctors);
  })
);

// GET /api/directory/cities -> e.g. ["Jaipur", "Udaipur"] (for the city filter)
router.get(
  "/cities",
  asyncHandler(async (_req, res) => {
    const cities = await Doctor.distinct("city", { city: { $nin: [null, ""] } });
    res.json(cities.sort());
  })
);

export default router;
