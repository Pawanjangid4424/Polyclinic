/**
 * server.ts - ENTRY POINT of the backend (the file Node.js runs first: `npm run dev`).
 *
 * Startup sequence:
 * 1. connect to MongoDB (Atlas, a local server, or a temporary in-memory database),
 * 2. make sure database indexes exist - including the unique index that blocks double bookings,
 * 3. fill an EMPTY database with demo data (admin, doctors, patients),
 * 4. create the Express app and start listening for HTTP requests on PORT (default 4000).
 * If any step fails, the error is printed and the process exits with code 1.
 */

import { createApp } from "./app";
import { connectDB } from "./config/db";
import { env } from "./config/env";
import { seedDatabase } from "./seed";
import { User } from "./models/User";
import { Appointment } from "./models/Appointment";
import { Bill } from "./models/Bill";
import { Doctor } from "./models/Doctor";
import { DoctorRating } from "./models/DoctorRating";

/** Runs the startup steps in order; each `await` waits for the previous step to finish. */
async function main() {
  await connectDB();

  // Ensure indexes exist (incl. the partial unique slot-conflict index).
  // syncIndexes() creates any index defined in the schemas that is missing in the database
  // (unique email, the slot-conflict index, unique invoice number...).
  await Promise.all([
    User.syncIndexes(),
    Appointment.syncIndexes(),
    Bill.syncIndexes(),
    // Doctor: the 2dsphere geo index for "nearby" search; DoctorRating: one rating per visit.
    Doctor.syncIndexes(),
    DoctorRating.syncIndexes(),
  ]);

  // Auto-seed when the database is empty so the app is usable immediately
  // (always the case with the in-memory dev DB).
  const { created } = await seedDatabase(false);
  if (created) {
    console.log("🌱 Seeded demo data (admin / doctors / patients).");
  }

  // Build the Express app (app.ts) and start the HTTP server.
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`🚀 Polyclinic API running at http://localhost:${env.PORT}`);
    console.log(`   Health check: http://localhost:${env.PORT}/api/health`);
  });
}

// Any startup error (e.g. a wrong database password) stops the server with a clear message.
main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
