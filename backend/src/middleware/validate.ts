/**
 * middleware/validate.ts - REQUEST VALIDATION with Zod.
 *
 * validateBody(schema) checks req.body against a Zod schema (see validation/schemas.ts) before
 * the route runs. Invalid input is rejected with 400 "Validation failed" and per-field
 * messages;
 * valid input replaces req.body with the parsed, cleaned data (trimmed, defaults applied).
 * This protects the database from wrong types, missing fields and unexpected extra fields.
 */

import { Request, Response, NextFunction } from "express";
import { ZodSchema } from "zod";
import { ApiError } from "../utils/ApiError";

/** Validates req.body against a Zod schema, replacing it with parsed data. */
export function validateBody(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      throw new ApiError(400, "Validation failed", result.error.flatten());
    }
    req.body = result.data;
    next();
  };
}
