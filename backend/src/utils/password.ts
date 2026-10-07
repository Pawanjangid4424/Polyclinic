/**
 * utils/password.ts - PASSWORD HASHING with bcrypt.
 *
 * Passwords are never stored as plain text. bcrypt turns a password into a one-way "hash" with
 * a random salt; the original password cannot be recovered from it. At login, bcrypt hashes
 * the typed password again and compares the results.
 */

import bcrypt from "bcryptjs";

// Cost factor: 2^10 hashing rounds - slow enough to resist brute-force attacks, fast enough for
// users.
const ROUNDS = 10;

/** Hashes a plain password (used at registration, doctor creation and password reset). */
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

/** Returns true if the plain password matches the stored hash (used at login). */
export async function comparePassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
