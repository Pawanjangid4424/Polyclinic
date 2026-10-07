/**
 * components/ProtectedRoute.tsx - ROUTE GUARD that protects portal pages.
 *
 * It wraps a page and decides whether the current user may see it:
 * 1. While the saved login is still being checked -> show a spinner (avoids a wrong redirect).
 * 2. Not logged in                                 -> redirect to /login.
 * 3. Logged in but with the wrong role             -> redirect to the home page.
 * 4. Otherwise                                     -> render the page (children).
 *
 * Note: this only controls what the browser shows. The backend checks the token and role again
 * on every API request, so data stays protected even if someone bypasses the frontend.
 */

import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Spinner } from "./Spinner";
import type { Role } from "../api/types";

/** `roles` is optional: without it, any logged-in user is allowed; with it, only those roles. */
export function ProtectedRoute({
  roles,
  children,
}: {
  roles?: Role[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) return <Spinner label="Loading…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
