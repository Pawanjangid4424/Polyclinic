/**
 * routes/auth.routes.ts - AUTHENTICATION API (mounted at /api/auth).
 *
 *   POST /register         patient creates an account (always role "patient")
 *   POST /login            any user logs in and receives a JWT
 *   POST /forgot-password  patient resets the password with registered email + mobile
 *   GET  /me               returns the logged-in user (used to restore a session)
 *
 * How to read a route: router.METHOD(path, ...middleware, handler)
 * - authenticate        -> must be logged in (valid JWT)
 * - authorize("admin")  -> only these roles may call it
 * - validateBody(schema)-> request body must pass the Zod rules
 * - asyncHandler(...)   -> forwards any error to the central error handler
 * - publish([...])      -> tells the affected users' browsers to refresh (live updates)
 */

import { Router } from "express";
import { User } from "../models/User";
import { Doctor } from "../models/Doctor";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { hashPassword, comparePassword } from "../utils/password";
import { signToken } from "../utils/jwt";
import { validateBody } from "../middleware/validate";
import { authenticate } from "../middleware/auth";
import { passwordResetLimiter } from "../middleware/rateLimit";
import { publish } from "../utils/realtime";
import { registerSchema, loginSchema, forgotPasswordSchema } from "../validation/schemas";

const router = Router();

/**
 * Registration: rejects an email that is already registered (409), hashes the password with
 * bcrypt, saves the user with role "patient", informs admins live, and returns a token so the
 * user is logged in straight away. `role` is set here on the server - it is never taken from
 * the request.
 */
// POST /api/auth/register (patient self-registration only)
router.post(
  "/register",
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password, phone, age, gender } = req.body;

    const exists = await User.findOne({ email });
    if (exists) throw new ApiError(409, "Email already registered");

    const passwordHash = await hashPassword(password);
    const user = await User.create({
      name,
      email,
      passwordHash,
      phone,
      age,
      gender,
      role: "patient",
    });

    publish(["patients"], { roles: ["admin"] });

    const token = signToken({ sub: user._id.toString(), role: user.role, name: user.name });
    res.status(201).json({ token, user });
  })
);

/**
 * Login: finds the user by email and compares the password with the stored bcrypt hash.
 * The SAME message is used for "unknown email" and "wrong password", so attackers cannot find
 * out which emails are registered.
 */
// POST /api/auth/login
router.post(
  "/login",
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) throw new ApiError(401, "Invalid email or password");

    const ok = await comparePassword(password, user.passwordHash);
    if (!ok) throw new ApiError(401, "Invalid email or password");

    const token = signToken({ sub: user._id.toString(), role: user.role, name: user.name });
    res.json({ token, user });
  })
);

/** Keeps only the last 10 digits so "+91 98765 43210" matches "9876543210". */
function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "").slice(-10);
}

/**
 * Forgot password: limited to 5 attempts per 15 minutes per IP (passwordResetLimiter).
 * The patient must provide BOTH the registered email and the registered mobile number; only
 * then is the new password hashed and saved. Doctors and admins cannot use this route.
 */
// POST /api/auth/forgot-password (patients only)
//   Verifies identity with the registered email + mobile number, then sets a new password.
router.post(
  "/forgot-password",
  passwordResetLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { email, phone, newPassword } = req.body;

    const user = await User.findOne({ email: email.toLowerCase(), role: "patient" });
    // Same message for every mismatch so the form can't reveal which emails exist.
    if (!user || !user.phone || normalizePhone(user.phone) !== normalizePhone(phone)) {
      throw new ApiError(400, "Email and mobile number do not match any patient account");
    }

    user.passwordHash = await hashPassword(newPassword);
    await user.save();
    res.json({ message: "Password updated. You can now sign in with your new password." });
  })
);

/**
 * Current user: the frontend calls this on page load to check that a saved token is still
 * valid. For doctors it also returns their Doctor profile.
 */
// GET /api/auth/me
router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user!.id);
    if (!user) throw new ApiError(404, "User not found");

    let doctorProfile = null;
    if (user.role === "doctor") {
      doctorProfile = await Doctor.findOne({ user: user._id });
    }
    res.json({ user, doctorProfile });
  })
);

export default router;
