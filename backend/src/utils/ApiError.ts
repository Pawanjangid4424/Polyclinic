/**
 * utils/ApiError.ts - custom ERROR class that carries an HTTP status code.
 *
 * Routes simply `throw new ApiError(404, "Doctor not found")`; the central error handler
 * (middleware/error.ts) catches it and sends { message } with that status to the client.
 * This keeps error handling short and consistent in every route.
 */

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
    // Needed when extending the built-in Error class in TypeScript, so `err instanceof
    // ApiError` works correctly.
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}
