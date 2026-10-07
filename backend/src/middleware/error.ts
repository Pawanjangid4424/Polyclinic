/**
 * middleware/error.ts - 404 handler and the CENTRAL ERROR HANDLER.
 *
 * All errors from all routes end up here and are converted into clean JSON responses, so the
 * frontend always receives { message } and internal details are never leaked to users.
 */

import { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError";

/** Answers any URL that no route matched with 404. */
export function notFound(req: Request, res: Response): void {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.path}` });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
/**
 * Express recognises an error handler by its 4 parameters (err, req, res, next).
 * - ApiError          -> its own status and message
 * - MongoDB code 11000 (duplicate key, e.g. same email or a double booking) -> 409 Conflict
 * - CastError (an invalid id in the URL) -> 400
 * - anything else     -> logged on the server, client gets a generic 500
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ApiError) {
    res.status(err.status).json({ message: err.message, details: err.details });
    return;
  }

  // Mongo duplicate key (e.g. slot-conflict engine, duplicate email/invoice).
  const e = err as { code?: number; message?: string; name?: string; path?: string };
  if (e && e.code === 11000) {
    res.status(409).json({ message: "That record already exists or conflicts with an existing one." });
    return;
  }

  // Mongoose throws CastError when a route receives a malformed document id.
  if (e?.name === "CastError") {
    res.status(400).json({ message: `Invalid identifier${e.path ? ` for ${e.path}` : ""}` });
    return;
  }

  console.error("Unhandled error:", err);
  res.status(500).json({ message: "Internal server error" });
}
