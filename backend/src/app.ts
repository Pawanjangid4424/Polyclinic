/**
 * app.ts - builds the EXPRESS APPLICATION: global middleware + all API routes.
 *
 * Every incoming request passes through this chain, in order:
 *   helmet (security headers) -> cors (allowed websites) -> JSON body parser
 *   -> /api/health -> live events stream -> general rate limiter -> the matching route file
 *   -> 404 handler (unknown URL) -> central error handler.
 *
 * Each route file handles one area of the API under its own URL prefix, e.g. /api/appointments.
 * Inside the routes, more middleware checks the login (authenticate), the role (authorize)
 * and the request body (validateBody) - see the middleware folder.
 */

import express from "express";
import cors from "cors";
import helmet from "helmet";
import { allowedOrigins } from "./config/env";
import { notFound, errorHandler } from "./middleware/error";
import { aiLimiter, apiLimiter, signalLimiter } from "./middleware/rateLimit";

import authRoutes from "./routes/auth.routes";
import doctorRoutes from "./routes/doctors.routes";
import slotRoutes from "./routes/slots.routes";
import appointmentRoutes from "./routes/appointments.routes";
import billRoutes from "./routes/bills.routes";
import prescriptionRoutes from "./routes/prescriptions.routes";
import announcementRoutes from "./routes/announcements.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import publicRoutes from "./routes/public.routes";
import reviewRoutes from "./routes/reviews.routes";
import notificationRoutes from "./routes/notifications.routes";
import aiRoutes from "./routes/ai.routes";
import directoryRoutes from "./routes/directory.routes";
import ratingRoutes from "./routes/ratings.routes";
import videoRoutes from "./routes/video.routes";
import voiceRoutes from "./routes/voice.routes";
import adminRoutes from "./routes/admin.routes";
import patientRoutes from "./routes/patient.routes";
import eventRoutes from "./routes/events.routes";

/**
 * Creates and configures the app. Kept as a function so a fresh app can be created (for example
 * in tests).
 */
export function createApp() {
  const app = express();

  // Trust the first proxy (Render/Railway/Vercel) so rate limiting sees the
  // real client IP rather than the proxy's.
  app.set("trust proxy", 1);

  // Secure HTTP headers. CSP is disabled (this is a JSON API, not serving HTML)
  // and resource policy is cross-origin so the separate frontend can call it.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    // CORS: browsers only allow the frontend website(s) listed in CLIENT_ORIGIN to call this
    // API; other websites are rejected.
    cors({
      origin: (origin, cb) => {
        // Allow non-browser clients (no origin) and any whitelisted origin.
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        cb(new Error("Not allowed by CORS"));
      },
      credentials: true,
    })
  );
  // Parse JSON request bodies into req.body. The 2 MB limit allows the doctor photo/document
  // uploads but blocks huge requests.
  app.use(express.json({ limit: "2mb" }));

  // Health check: lets you (or a hosting platform) confirm the server is running.
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "polyclinic-api", time: new Date().toISOString() });
  });

  // Real-time change stream. Mounted before the general limiter because it is
  // one long-lived connection per browser tab, not a burst of requests.
  app.use("/api/events", eventRoutes);
  // Video call signaling: many small messages per call, so it has its own limiter.
  app.use("/api/video", signalLimiter, videoRoutes);

  // General abuse backstop across the whole API.
  app.use("/api", apiLimiter);

  // Route table. Each line connects a URL prefix to a route file in src/routes. Public routes
  // need no login.
  app.use("/api/public", publicRoutes);
  // Strict limiter in front of the LLM-backed AI routes.
  app.use("/api/ai", aiLimiter, aiRoutes);
  // AI voice assistant: creates a short-lived Gemini Live token (same strict AI limiter).
  app.use("/api/voice", aiLimiter, voiceRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/reviews", reviewRoutes);
  app.use("/api/doctors", doctorRoutes);
  app.use("/api/slots", slotRoutes);
  app.use("/api/appointments", appointmentRoutes);
  app.use("/api/bills", billRoutes);
  app.use("/api/prescriptions", prescriptionRoutes);
  app.use("/api/announcements", announcementRoutes);
  app.use("/api/notifications", notificationRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/patient", patientRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  // Doctor directory (public: nearby doctors, ratings, next slot) and doctor ratings.
  app.use("/api/directory", directoryRoutes);
  app.use("/api/ratings", ratingRoutes);

  // These two must come LAST: notFound answers any URL that no route matched; errorHandler
  // turns thrown errors into JSON responses.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
