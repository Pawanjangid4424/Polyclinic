/**
 * hooks/useNavBadges.ts - custom React HOOK for the red "new activity" dots in the sidebar.
 *
 * A custom hook is a reusable function that uses React hooks (useState, useEffect...) inside.
 * The portal Layout calls useNavBadges(role) and receives:
 * - badges   : a Set of sidebar paths that should show a red dot
 * - markSeen : call it when the user opens a tab, to clear that tab's dot
 * - refresh  : re-check for new activity
 */

import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Role, AppNotification, Announcement, Slot } from "../api/types";
import { useLive } from "../context/RealtimeContext";

/**
 * Computes which sidebar tabs should show a red "new activity" dot.
 * Uses per-category "last seen" timestamps in localStorage; visiting a tab
 * clears its dot. First-ever load is treated as "seen" so nothing flags
 * retroactively.
 */
// localStorage key per category, e.g. "nav_seen_notices".
function seenKey(cat: string) {
  return `nav_seen_${cat}`;
}
/**
 * Returns when the user last viewed a category (milliseconds). On the very first visit, it
 * saves "now", so old items do not show as new.
 */
function getSeen(cat: string): number {
  const v = localStorage.getItem(seenKey(cat));
  if (v === null) {
    const now = Date.now();
    localStorage.setItem(seenKey(cat), String(now));
    return now;
  }
  return Number(v);
}
/** Records that the user has just viewed this category. */
function setSeen(cat: string) {
  localStorage.setItem(seenKey(cat), String(Date.now()));
}

/**
 * Generic helper: returns the newest timestamp in a list. `pick` tells it which date field to
 * read from each item.
 */
function newest<T>(arr: T[], pick: (x: T) => string | undefined): number {
  return arr.reduce((m, x) => {
    const t = pick(x);
    return t ? Math.max(m, new Date(t).getTime()) : m;
  }, 0);
}

/** The hook itself. `role` is used to build paths like /patient/notices or /doctor/notices. */
export function useNavBadges(role: Role) {
  const [badges, setBadges] = useState<Set<string>>(new Set());

  // useCallback keeps the same function between renders, so the effect below does not restart
  // on every render. Each check is wrapped in try/catch so one failing request does not hide
  // the other dots.
  const refresh = useCallback(async () => {
    const set = new Set<string>();

    // Appointments — based on stored (non-reminder) notifications.
    try {
      const { data } = await api.get<{ items: AppNotification[] }>("/notifications");
      const items = data.items.filter((n) => n.type !== "reminder");
      if (newest(items, (n) => n.createdAt) > getSeen("appointments")) {
        set.add(`/${role}/appointments`);
      }
    } catch {
      /* ignore */
    }

    // Notices — new announcements since last seen.
    try {
      const { data } = await api.get<Announcement[]>("/announcements");
      if (newest(data, (a) => a.createdAt) > getSeen("notices")) {
        set.add(`/${role}/notices`);
      }
    } catch {
      /* ignore */
    }

    // Doctor — nudge to add availability when there are no active slots.
    if (role === "doctor") {
      try {
        const { data } = await api.get<Slot[]>("/slots/mine");
        if (data.filter((s) => s.isActive).length === 0) set.add("/doctor/slots");
      } catch {
        /* ignore */
      }
    }

    setBadges(set);
  }, [role]);

  // Check once when the hook starts, then every 60 seconds as a fallback; the cleanup function
  // stops the timer when the component unmounts.
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60000);
    return () => clearInterval(t);
  }, [refresh]);
  // Re-check immediately whenever the server reports new notifications, notices or slot
  // changes.
  useLive(["notifications", "announcements", "slots"], refresh);

  /** Clear a tab's dot when the user visits it. */
  const markSeen = useCallback(
    (path: string) => {
      if (path.endsWith("/appointments")) setSeen("appointments");
      else if (path.endsWith("/notices")) setSeen("notices");
      else return;
      setBadges((prev) => {
        const next = new Set(prev);
        next.delete(path);
        return next;
      });
    },
    []
  );

  return { badges, markSeen, refresh };
}
