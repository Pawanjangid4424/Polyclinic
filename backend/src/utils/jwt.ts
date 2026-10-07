/**
 * utils/jwt.ts - JSON WEB TOKENS (JWT) used for login sessions.
 *
 * After a successful login the server creates (signs) a token containing the user's id, role
 * and name. The frontend sends it back on every request ("Authorization: Bearer <token>").
 * Because the token is signed with the secret JWT_SECRET, the server can verify that it was
 * issued by itself and has not been modified - no session storage on the server is needed.
 * Tokens expire after JWT_EXPIRES_IN (default 7 days).
 */

import jwt, { SignOptions } from "jsonwebtoken";
import { env } from "../config/env";
import { Role } from "../config/constants";

/** Data stored inside the token. `sub` (subject) is the standard JWT field for the user id. */
export interface JwtPayload {
  sub: string; // user id
  role: Role;
  name: string;
}

/** Creates a signed token for a user. */
export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  } as SignOptions);
}

/** Checks the signature and expiry; throws an error if the token is invalid or expired. */
export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}
