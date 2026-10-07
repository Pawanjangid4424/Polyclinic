/**
 * context/AuthContext.tsx - LOGIN STATE for the whole application.
 *
 * React Context lets many components share the same data. This context stores:
 * - user    : the logged-in user (name, email, role...) or null when logged out
 * - loading : true while a saved login is being verified after a page refresh
 * - login(), register(), logout() : functions that change the login state
 *
 * Any component can read it with:  const { user, login, logout } = useAuth();
 *
 * How login persists across refreshes: the JWT token is kept in localStorage (see
 * api/client.ts).
 * When the app starts, this provider sends the saved token to GET /auth/me. If the token is
 * still valid the server returns the user; otherwise the token is deleted.
 */

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { api, setAuthToken, getStoredToken } from "../api/client";
import type { User } from "../api/types";

/** Shape of the data and functions that the context provides. */
interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => void;
}

/**
 * Fields sent to POST /auth/register. They must match the backend validation exactly - the
 * server rejects unknown fields.
 */
interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone: string;
  age: number;
  gender: "male" | "female" | "other";
}

/**
 * The context object itself. It starts as undefined so useAuth() can detect use outside the
 * provider.
 */
const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** Wraps the app (see main.tsx) and holds the login state. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Restore session on first load.
  // Runs once when the app starts (empty dependency array []). Re-validates a saved token with
  // the server; if the server rejects it, the token is removed and the user stays logged out.
  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => {
        setAuthToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  /**
   * Sends email + password to the backend. On success, saves the returned token and user, and
   * returns the user so the Login page can redirect by role.
   */
  async function login(email: string, password: string) {
    const res = await api.post("/auth/login", { email, password });
    setAuthToken(res.data.token);
    setUser(res.data.user);
    return res.data.user as User;
  }

  /** Creates a new patient account; the user is logged in immediately after registering. */
  async function register(payload: RegisterPayload) {
    const res = await api.post("/auth/register", payload);
    setAuthToken(res.data.token);
    setUser(res.data.user);
    return res.data.user as User;
  }

  /**
   * Logs out by removing the token and clearing the user. Protected pages then redirect to
   * /login.
   */
  function logout() {
    setAuthToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * useAuth - custom hook to read the login state. Throws a clear error if used outside
 * <AuthProvider>.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
