/**
 * routes/slots.routes.ts - AVAILABILITY SLOTS API (mounted at /api/slots).
 *
 *   GET    /doctor/:doctorId  active slots of a doctor (patients use it to book)
 *   GET    /doctor/:doctorId/booked?from=&to=   which slot+date pairs are already taken
 *   GET    /mine              the logged-in doctor's own slots (active and inactive)
 *   POST   /                  doctor adds a slot
 *   PATCH  /:id               doctor edits / enables / disables own slot
 *   DELETE /:id               doctor deletes own slot
 *
 * Ownership: every doctor query includes `doctor: doctor._id`, so a doctor can only change
 * their OWN slots - another doctor's slot id simply returns 404.
 * How to read a route: router.METHOD(path, ...middleware, handler)
 * - authenticate        -> must be logged in (valid JWT)
 * - authorize("admin")  -> only these roles may call it
 * - validateBody(schema)-> request body must pass the Zod rules
 * - asyncHandler(...)   -> forwards any error to the central error handler
 * - publish([...])      -> tells the affected users' browsers to refresh (live updates)
 */

import { Router } from "express";
import { Slot } from "../models/Slot";
import { asyncHandler } from "../utils/asyncHandler";
import { publish } from "../utils/realtime";
import { ApiError } from "../utils/ApiError";
import { authenticate, authorize } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { slotSchema } from "../validation/schemas";
import { resolveDoctorByUser } from "../utils/resolveDoctor";
import { Appointment } from "../models/Appointment";

const router = Router();

// GET /api/slots/doctor/:doctorId -> active slots for a doctor (patient booking view)
router.get(
  "/doctor/:doctorId",
  authenticate,
  asyncHandler(async (req, res) => {
    const slots = await Slot.find({
      doctor: req.params.doctorId,
      isActive: true,
    }).sort({ dayOfWeek: 1, startTime: 1 });
    res.json(slots);
  })
);

/**
 * Lets the booking screen cross out taken slots. Returns only { slot, date } pairs of active
 * (not cancelled) appointments between `from` and `to` - no patient details. The range is
 * limited to 60 days.
 */
// GET /api/slots/doctor/:doctorId/booked?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get(
  "/doctor/:doctorId/booked",
  authenticate,
  asyncHandler(async (req, res) => {
    const date = /^\d{4}-\d{2}-\d{2}$/;
    const from = String(req.query.from ?? "");
    const to = String(req.query.to ?? "");
    if (!date.test(from) || !date.test(to) || from > to) throw new ApiError(400, "Invalid date range");
    if ((new Date(to).getTime() - new Date(from).getTime()) / 86400000 > 60) {
      throw new ApiError(400, "Date range too long");
    }
    const taken = await Appointment.find({
      doctor: req.params.doctorId,
      active: true,
      date: { $gte: from, $lte: to },
    })
      .select("slot date -_id")
      .lean();
    res.json(taken.map((a) => ({ slot: String(a.slot), date: a.date })));
  })
);

// GET /api/slots/mine -> the logged-in doctor's own slots
router.get(
  "/mine",
  authenticate,
  authorize("doctor"),
  asyncHandler(async (req, res) => {
    const doctor = await resolveDoctorByUser(req.user!.id);
    const slots = await Slot.find({ doctor: doctor._id }).sort({
      dayOfWeek: 1,
      startTime: 1,
    });
    res.json(slots);
  })
);

/**
 * "HH:mm" strings compare correctly as text, so startTime >= endTime detects an invalid range
 * (e.g. 10:00-09:30).
 */
// POST /api/slots -> doctor adds a slot
router.post(
  "/",
  authenticate,
  authorize("doctor"),
  validateBody(slotSchema),
  asyncHandler(async (req, res) => {
    const doctor = await resolveDoctorByUser(req.user!.id);
    if (req.body.startTime >= req.body.endTime) {
      throw new ApiError(400, "startTime must be before endTime");
    }
    const slot = await Slot.create({ ...req.body, doctor: doctor._id });
    publish(["slots"], { all: true });
    res.status(201).json(slot);
  })
);

/**
 * slotSchema.partial() makes every field optional, so the doctor can change just one value
 * (e.g. isActive).
 */
// PATCH /api/slots/:id -> doctor edits own slot
router.patch(
  "/:id",
  authenticate,
  authorize("doctor"),
  validateBody(slotSchema.partial()),
  asyncHandler(async (req, res) => {
    const doctor = await resolveDoctorByUser(req.user!.id);
    const slot = await Slot.findOne({ _id: req.params.id, doctor: doctor._id });
    if (!slot) throw new ApiError(404, "Slot not found");
    Object.assign(slot, req.body);
    if (slot.startTime >= slot.endTime) {
      throw new ApiError(400, "startTime must be before endTime");
    }
    await slot.save();
    publish(["slots"], { all: true });
    res.json(slot);
  })
);

// DELETE /api/slots/:id -> doctor removes own slot
router.delete(
  "/:id",
  authenticate,
  authorize("doctor"),
  asyncHandler(async (req, res) => {
    const doctor = await resolveDoctorByUser(req.user!.id);
    const slot = await Slot.findOneAndDelete({
      _id: req.params.id,
      doctor: doctor._id,
    });
    if (!slot) throw new ApiError(404, "Slot not found");
    publish(["slots"], { all: true });
    res.json({ message: "Slot removed" });
  })
);

export default router;
