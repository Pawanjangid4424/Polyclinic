/**
 * config/db.ts - DATABASE CONNECTION (MongoDB through the Mongoose library).
 *
 * Mongoose lets us define schemas (models) in code and read/write MongoDB documents as
 * JavaScript objects. This file decides WHICH database to connect to (see connectDB).
 */

import dns from "dns";
import mongoose from "mongoose";
import { env } from "./env";

// Reference to the temporary in-memory database (only used when no MONGODB_URI is set), so it
// can be stopped later.
let memoryServer: { stop: () => Promise<unknown> } | null = null;

/**
 * Connect to MongoDB.
 * - If MONGODB_URI is set, connect to that (local server or Atlas).
 * - Otherwise spin up an in-memory MongoDB so the app runs with zero setup.
 */
export async function connectDB(): Promise<string> {
  let uri = env.MONGODB_URI;

  if (!uri) {
    // Lazy import so production builds don't require the dev dependency.
    const { MongoMemoryServer } = await import("mongodb-memory-server");
    const mem = await MongoMemoryServer.create();
    memoryServer = mem;
    uri = mem.getUri("polyclinic");
    console.log("⚠️  No MONGODB_URI set — using in-memory MongoDB (data resets on restart).");
  }

  // Atlas "mongodb+srv://" URIs need SRV and TXT DNS lookups. Some ISP/campus
  // resolvers time out on the TXT query (queryTxt ETIMEOUT), so try public
  // resolvers first and keep the system ones as a fallback.
  if (uri.startsWith("mongodb+srv://")) {
    dns.setServers(["8.8.8.8", "1.1.1.1", ...dns.getServers()]);
  }

  // strictQuery: ignore query filters on fields that are not in the schema (safer queries).
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri);
  console.log(`🍃 Connected to MongoDB (${mongoose.connection.host}/${mongoose.connection.name})`);
  return uri;
}

/** Closes the connection (and stops the in-memory database). Used by the seed script. */
export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
