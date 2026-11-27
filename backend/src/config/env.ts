/**
 * config/env.ts - reads the SETTINGS from environment variables (.env file).
 *
 * dotenv.config() loads backend/.env into process.env. Secrets such as the database password,
 * JWT secret and Gemini API key live in .env, which is never committed to git. Each value has
 * a safe default for local development so the app can start without any configuration.
 */

import dotenv from "dotenv";

dotenv.config();

/**
 * Clinic time zone. Appointment dates and slot times ("2026-10-08", "09:30") are clinic-local
 * times, and the code compares them with the server's local date/time (utils/localTime.ts,
 * video call window, "time already passed" checks). Hosting platforms such as Render run in UTC,
 * which would shift every check by 5:30 hours - so the process always uses the clinic's zone.
 * Override with CLINIC_TIMEZONE if the clinic is elsewhere.
 */
process.env.TZ = process.env.CLINIC_TIMEZONE || "Asia/Kolkata";

/**
 * All settings in one typed object. NOTE: in production JWT_SECRET must be set to a long random
 * value - the default is only for development.
 */
export const env = {
  MONGODB_URI: process.env.MONGODB_URI || "",
  JWT_SECRET: process.env.JWT_SECRET || "dev-secret-change-me",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  PORT: parseInt(process.env.PORT || "4000", 10),
  // Comma-separated list of allowed frontend origins.
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  NODE_ENV: process.env.NODE_ENV || "development",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
  // Real-time voice model used by the AI voice assistant (Gemini Live API).
  GEMINI_LIVE_MODEL: process.env.GEMINI_LIVE_MODEL || "gemini-3.8-live",
  SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || "admin@clinic.com",
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || "Admin@123",
  // Optional TURN server for video calls on strict networks (e.g. some college/office WiFi).
  // Without it, calls use free public STUN servers, which work on most home/mobile networks.
  TURN_URL: process.env.TURN_URL || "",
  TURN_USERNAME: process.env.TURN_USERNAME || "",
  TURN_CREDENTIAL: process.env.TURN_CREDENTIAL || "",
};

/** Parsed list of allowed CORS origins. */
export const allowedOrigins = env.CLIENT_ORIGIN.split(",")
  .map((o) => o.trim())
  .filter(Boolean);
