/**
 * api/client.ts - the single HTTP CLIENT used to talk to the backend REST API.
 *
 * All pages call the backend through the `api` object exported here (for example
 * api.get("/appointments/mine")). Keeping this in one place means:
 * - the backend address is configured once (VITE_API_URL in frontend/.env),
 * - the login token is attached to every request automatically,
 * - error messages from the server are converted to readable text in one function (apiError).
 */

import axios from "axios";

/**
 * Backend address. Read from the VITE_API_URL environment variable; falls back to the local
 * development server.
 */
export const baseURL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

/**
 * Axios instance pre-configured with the backend base URL. Every API call in the app uses this
 * object.
 */
export const api = axios.create({ baseURL });

/** Key under which the JWT login token is saved in the browser's localStorage. */
const TOKEN_KEY = "polyclinic_token";

/**
 * Saves or clears the JWT login token.
 * - With a token (after login/register): store it in localStorage and add the header
 *   "Authorization: Bearer <token>" to every future request, so the backend knows who is
 * calling.
 * - With null (logout or invalid token): remove it from storage and from the request headers.
 */
export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    localStorage.removeItem(TOKEN_KEY);
    delete api.defaults.headers.common.Authorization;
  }
}

/** Returns the token saved in localStorage, or null if the user is not logged in. */
export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

// Initialise from storage so refreshes stay logged in.
const stored = getStoredToken();
if (stored) {
  api.defaults.headers.common.Authorization = `Bearer ${stored}`;
}

/**
 * Pulls a human-friendly message out of an axios error.
 *
 * apiError converts any error from an API call into a message we can show to the user.
 * The backend sends errors as JSON: { message, details: { fieldErrors, formErrors } }.
 * Priority: a specific field error (e.g. "Enter a valid 10-digit mobile number")
 * -> a form-level error -> the general message -> axios's own message -> a generic fallback.
 */
export function apiError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as {
      message?: string;
      details?: { fieldErrors?: Record<string, string[]>; formErrors?: string[] };
    } | undefined;
    const fieldMessage = data?.details?.fieldErrors
      ? Object.values(data.details.fieldErrors).flat().find(Boolean)
      : undefined;
    const formMessage = data?.details?.formErrors?.find(Boolean);
    return (
      fieldMessage ||
      formMessage ||
      data?.message ||
      err.message ||
      "Something went wrong"
    );
  }
  return "Something went wrong";
}
