/**
 * utils/asyncHandler.ts - wrapper for async route handlers.
 *
 * Express 4 does not catch errors thrown inside async functions (rejected Promises). Without
 * this wrapper such an error would never reach the error handler and the request would hang.
 * asyncHandler catches the rejection and passes it to next(err), i.e. to errorHandler.
 */

import { Request, Response, NextFunction, RequestHandler } from "express";

/** Wraps an async route handler so thrown errors reach the error middleware. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
