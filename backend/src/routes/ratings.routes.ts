/**
 * routes/ratings.routes.ts - DOCTOR RATINGS API (mounted at /api/ratings). Patients only.
 *
 *   POST /       rate the doctor of one of your COMPLETED appointments (1-5 stars, once)
 *   GET  /mine   your ratings, so "My Appointments" can show which visits are already rated
 *
 * Rules that stop fake ratings:
 * - the appointment must belong to the logged-in patient,
 * - it must be Completed (you can only rate a doctor you actually visited),
 * - one rating per appointment - enforced by the unique index in models/DoctorRating.ts, so even
 *   two clicks at the same moment cannot create two ratings.
 */

import { Router } from "express";
import { Appointment } from "../models/Appointment";
import { DoctorRating } from "../models/DoctorRating";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { validateBody } from "../middleware/validate";
import { authenticate, authorize } from "../middleware/auth";
import { doctorRatingSchema } from "../validation/schemas";
import { publish } from "../utils/realtime";

const router = Router();

// POST /api/ratings
router.post(
  "/",
  authenticate,
  authorize("patient"),
  validateBody(doctorRatingSchema),
  asyncHandler(async (req, res) => {
    const { appointmentId, rating, comment } = req.body as {
      appointmentId: string;
      rating: number;
      comment?: string;
    };

    const appt = await Appointment.findById(appointmentId);
    // "Not found" also for someone else's appointment, so ids of other patients reveal nothing.
    if (!appt || String(appt.patient) !== req.user!.id) {
      throw new ApiError(404, "Appointment not found");
    }
    if (appt.status !== "Completed") {
      throw new ApiError(400, "You can rate a doctor only after the visit is completed");
    }

    try {
      const saved = await DoctorRating.create({
        patient: appt.patient,
        doctor: appt.doctor,
        appointment: appt._id,
        rating,
        comment: comment?.trim() || undefined,
      });
      // Everyone's doctor lists show the new average; the patient's own list shows "Rated".
      publish(["doctors", "ratings"], { all: true });
      res.status(201).json(saved);
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        throw new ApiError(409, "You have already rated this visit");
      }
      throw err;
    }
  })
);

// GET /api/ratings/mine
router.get(
  "/mine",
  authenticate,
  authorize("patient"),
  asyncHandler(async (req, res) => {
    const ratings = await DoctorRating.find({ patient: req.user!.id })
      .select("appointment doctor rating comment createdAt")
      .lean();
    res.json(ratings);
  })
);

export default router;
