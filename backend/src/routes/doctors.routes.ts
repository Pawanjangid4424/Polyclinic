/**
 * routes/doctors.routes.ts - DOCTORS API (mounted at /api/doctors).
 *
 *   GET    /             list doctors (optional ?specialty= and ?q= search)   - any logged-in
 * user
 *   GET    /specialties  list of distinct specialities                       - any logged-in
 * user
 *   GET    /:id          one doctor                                          - any logged-in
 * user
 *   POST   /             create a doctor (User account + Doctor profile)     - admin
 *   PATCH  /:id          update a doctor                                     - admin
 *   DELETE /:id          remove a doctor and their login account             - admin
 *
 * How to read a route: router.METHOD(path, ...middleware, handler)
 * - authenticate        -> must be logged in (valid JWT)
 * - authorize("admin")  -> only these roles may call it
 * - validateBody(schema)-> request body must pass the Zod rules
 * - asyncHandler(...)   -> forwards any error to the central error handler
 * - publish([...])      -> tells the affected users' browsers to refresh (live updates)
 */

import { Router } from "express";
import { Doctor } from "../models/Doctor";
import { User } from "../models/User";
import { asyncHandler } from "../utils/asyncHandler";
import { publish } from "../utils/realtime";
import { toGeoPoint } from "../utils/doctorDirectory";
import { ApiError } from "../utils/ApiError";
import { hashPassword } from "../utils/password";
import { authenticate, authorize } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { createDoctorSchema, updateDoctorSchema } from "../validation/schemas";

const router = Router();

/**
 * .populate("user", "name email phone") replaces the stored user id with those user fields (a
 * join). .lean() returns plain objects, which is faster for read-only lists.
 */
// GET /api/doctors  -> list all doctors (any authenticated user can browse)
router.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const { specialty, q } = req.query as { specialty?: string; q?: string };
    const filter: Record<string, unknown> = {};
    if (specialty) filter.specialty = specialty;

    let doctors = await Doctor.find(filter).populate("user", "name email phone").lean();

    if (q) {
      const term = q.toLowerCase();
      doctors = doctors.filter(
        (d) =>
          d.specialty.toLowerCase().includes(term) ||
          (d.user as unknown as { name?: string })?.name?.toLowerCase().includes(term)
      );
    }
    res.json(doctors);
  })
);

// GET /api/doctors/specialties -> distinct specialty list (for filters)
router.get(
  "/specialties",
  authenticate,
  asyncHandler(async (_req, res) => {
    const specialties = await Doctor.distinct("specialty");
    res.json(specialties.sort());
  })
);

// GET /api/doctors/:id
router.get(
  "/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const doctor = await Doctor.findById(req.params.id).populate(
      "user",
      "name email phone"
    );
    if (!doctor) throw new ApiError(404, "Doctor not found");
    res.json(doctor);
  })
);

/**
 * Creates two linked documents: a User with role "doctor" (hashed password) and the Doctor
 * profile pointing to it. Email must be unique.
 */
// POST /api/doctors  -> admin creates a doctor (user + doctor profile)
router.post(
  "/",
  authenticate,
  authorize("admin"),
  validateBody(createDoctorSchema),
  asyncHandler(async (req, res) => {
    const {
      name,
      email,
      password,
      phone,
      specialty,
      consultationFee,
      experience,
      qualification,
      languages,
      bio,
      photo,
      medicalRegistrationNumber,
      medicalCouncil,
      registrationYear,
      verificationDocument,
      verificationDocumentName,
      clinicName,
      clinicAddress,
      city,
      latitude,
      longitude,
    } = req.body;

    const exists = await User.findOne({ email });
    if (exists) throw new ApiError(409, "Email already registered");

    const passwordHash = await hashPassword(password);
    const user = await User.create({
      name,
      email,
      passwordHash,
      phone,
      role: "doctor",
    });
    const doctor = await Doctor.create({
      user: user._id,
      specialty,
      consultationFee,
      experience,
      qualification,
      languages,
      bio,
      photo,
      medicalRegistrationNumber,
      medicalCouncil,
      registrationYear,
      verificationDocument,
      verificationDocumentName,
      clinicName,
      clinicAddress,
      city,
      // The map pin is stored as a GeoJSON point (needed for the "nearby" search).
      ...(latitude !== undefined && longitude !== undefined && { location: toGeoPoint(latitude, longitude) }),
    });
    const populated = await doctor.populate("user", "name email phone");
    publish(["doctors"], { all: true });
    res.status(201).json(populated);
  })
);

/**
 * Splits the request: name/email/password/phone belong to the User document; everything else
 * goes to the Doctor profile. A new password is hashed; a changed email must not belong to
 * someone else.
 */
// PATCH /api/doctors/:id -> admin updates a doctor's profile
router.patch(
  "/:id",
  authenticate,
  authorize("admin"),
  validateBody(updateDoctorSchema),
  asyncHandler(async (req, res) => {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) throw new ApiError(404, "Doctor not found");

    const { name, email, password, phone, latitude, longitude, ...profileUpdates } = req.body;
    // A new map pin replaces the stored clinic location.
    if (latitude !== undefined && longitude !== undefined) {
      profileUpdates.location = toGeoPoint(latitude, longitude);
    }
    if (email) {
      const duplicate = await User.findOne({ email, _id: { $ne: doctor.user } });
      if (duplicate) throw new ApiError(409, "Email already registered");
    }
    const userUpdates: Record<string, unknown> = {};
    if (name !== undefined) userUpdates.name = name;
    if (email !== undefined) userUpdates.email = email;
    if (phone !== undefined) userUpdates.phone = phone;
    if (password) userUpdates.passwordHash = await hashPassword(password);
    if (Object.keys(userUpdates).length) await User.findByIdAndUpdate(doctor.user, userUpdates);

    const updated = await Doctor.findByIdAndUpdate(req.params.id, profileUpdates, {
      new: true,
    }).populate("user", "name email phone");
    publish(["doctors"], { all: true });
    res.json(updated);
  })
);

/**
 * Deletes the login account and the profile, then tells all browsers to refresh doctor and slot
 * lists.
 */
// DELETE /api/doctors/:id -> admin removes a doctor (and the linked user)
router.delete(
  "/:id",
  authenticate,
  authorize("admin"),
  asyncHandler(async (req, res) => {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) throw new ApiError(404, "Doctor not found");
    await User.findByIdAndDelete(doctor.user);
    await doctor.deleteOne();
    publish(["doctors", "slots"], { all: true });
    res.json({ message: "Doctor removed" });
  })
);

export default router;
