/**
 * context/RealtimeContext.tsx - LIVE UPDATES (the screens refresh automatically).
 *
 * Technique: Server-Sent Events (SSE). The browser opens ONE long-lived connection to
 * GET /api/events. Whenever data changes on the server (a booking, a payment, a new notice...),
 * the server sends a tiny message such as { topics: ["appointments", "bills"] } to the users
 * involved. The message contains only topic names - no data - so security is unchanged.
 *
 * Each page subscribes with useLive(["appointments"], load). When a matching topic arrives,
 * the page calls its own `load` function again, which fetches fresh data through the normal
 * login-protected API. The "Live" badge in the portal header shows whether the connection is
 * open.
 */

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { baseURL, getStoredToken } from "../api/client";
import { useAuth } from "./AuthContext";
import type { CallSignal } from "../api/types";

/** Data areas the backend reports changes for (see backend/src/utils/realtime.ts). */
export type Topic =
  | "appointments"
  | "bills"
  | "prescriptions"
  | "notifications"
  | "announcements"
  | "doctors"
  | "slots"
  | "reviews"
  | "patients"
  | "ratings";

const ALL_TOPICS: Topic[] = [
  "appointments", "bills", "prescriptions", "notifications", "announcements",
  "doctors", "slots", "reviews", "patients", "ratings",
];

type Listener = (topics: Topic[]) => void;
const listeners = new Set<Listener>();

function emit(topics: Topic[]) {
  listeners.forEach((listener) => listener(topics));
}

/** Pages listening for video-call messages (see useSignal below). */
type SignalListener = (signal: CallSignal) => void;
const signalListeners = new Set<SignalListener>();

const RealtimeContext = createContext(false);

/**
 * Keeps one Server-Sent Events connection open while a user is logged in and
 * forwards "this data changed" events to the pages that use `useLive`.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    if (!user || !token) {
      setConnected(false);
      return;
    }

    const source = new EventSource(`${baseURL}/events?token=${encodeURIComponent(token)}`);
    let missedEvents = false;

    source.addEventListener("ready", () => {
      setConnected(true);
      // After a dropped connection, refresh everything in case we missed changes.
      if (missedEvents) emit(ALL_TOPICS);
      missedEvents = false;
    });
    source.addEventListener("change", (event) => {
      try {
        emit((JSON.parse((event as MessageEvent).data) as { topics: Topic[] }).topics);
      } catch {
        /* ignore malformed events */
      }
    });
    // Private video-call messages from the other participant (backend sendSignal).
    source.addEventListener("signal", (event) => {
      try {
        const signal = JSON.parse((event as MessageEvent).data) as CallSignal;
        signalListeners.forEach((listener) => listener(signal));
      } catch {
        /* ignore malformed events */
      }
    });
    // The browser reconnects automatically; just remember that we were offline.
    source.onerror = () => {
      setConnected(false);
      missedEvents = true;
    };

    return () => {
      source.close();
      setConnected(false);
    };
  }, [user?._id]);

  return <RealtimeContext.Provider value={connected}>{children}</RealtimeContext.Provider>;
}

/** True while the live connection to the server is open. */
// eslint-disable-next-line react-refresh/only-export-components
export function useRealtimeConnected() {
  return useContext(RealtimeContext);
}

/**
 * Calls `reload` whenever the server reports a change to any of `topics`.
 * Bursts of events are collapsed into one reload.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useLive(topics: Topic[], reload: () => unknown) {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const key = topics.join(",");

  useEffect(() => {
    const wanted = new Set(key.split(","));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener: Listener = (changed) => {
      if (!changed.some((topic) => wanted.has(topic))) return;
      clearTimeout(timer);
      timer = setTimeout(() => void reloadRef.current(), 250);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      clearTimeout(timer);
    };
  }, [key]);
}

/**
 * Calls `handler` for every video-call message (offer, answer, network candidates...) the
 * other participant sends. Used by the video call page and the "joined the call" pop-up.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useSignal(handler: (signal: CallSignal) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => {
    const listener: SignalListener = (signal) => handlerRef.current(signal);
    signalListeners.add(listener);
    return () => {
      signalListeners.delete(listener);
    };
  }, []);
}
