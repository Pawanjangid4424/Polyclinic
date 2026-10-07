/**
 * middleware/auth.ts - AUTHENTICATION and AUTHORIZATION middleware.
 *
 * Middleware are functions that run before the route handler and can stop a request.
 * - authenticate      : "Who are you?"  - requires a valid JWT and attaches the user to
 *   req.user
 * - authorize(roles)  : "Are you allowed?" - allows only the listed roles
 * Typical route: router.get("/", authenticate, authorize("admin"), handler)
 * Missing/invalid token -> 401 Unauthorized; wrong role -> 403 Forbidden.
 */

import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../utils/jwt";
import { ApiError } from "../utils/ApiError";
import { Role } from "../config/constants";

/** The logged-in user's details, taken from the verified token. */
export interface AuthUser {
  id: string;
  role: Role;
  name: string;
}

// Augment Express Request with the authenticated user.
// TypeScript: add the optional `user` property to Express's Request type so routes can use
// req.user.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/** Requires a valid Bearer token; attaches req.user. */
export function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    throw new ApiError(401, "Authentication required");
  }
  // Remove the "Bearer " prefix (7 characters) to get the token itself.
  const token = header.slice(7);
  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, role: payload.role, name: payload.name };
    next();
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }
}

/** Restricts a route to one or more roles. Use after authenticate. */
export function authorize(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) throw new ApiError(401, "Authentication required");
    if (!roles.includes(req.user.role)) {
      throw new ApiError(403, "You do not have permission to do that");
    }
    next();
  };
}
