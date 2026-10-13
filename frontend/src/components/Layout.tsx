/**
 * components/Layout.tsx - the PORTAL FRAME shared by the patient, doctor and admin portals.
 *
 * It draws:
 * - a left SIDEBAR with the menu tabs for the user's role, the user's name and a Logout button
 *   (always visible on large screens; on phones it becomes a slide-in drawer opened by the
 *   menu button),
 * - a sticky TOP BAR with the Live indicator, theme picker, notification bell and role badge,
 * - the MAIN area where the current page appears through React Router's <Outlet />,
 * - the floating Poly chatbot.
 *
 * Responsive design: Tailwind prefixes such as `lg:` apply a class only on large screens
 * (1024px+), `sm:` from 640px. So `hidden lg:flex` means "hidden on phones, flex on desktop".
 */

import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { CallInvites } from "./video/CallInvites";
import { VoiceAssistant } from "./voice/VoiceAssistant";
import {
  CalendarPlus,
  CalendarDays,
  Home,
  Receipt,
  Star,
  Sparkles,
  Megaphone,
  Stethoscope,
  Clock,
  LayoutDashboard,
  Users,
  ClipboardList,
  FileText,
  LogOut,
  Menu,
  HeartPulse,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { NotificationBell } from "./NotificationBell";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { ChatBot } from "./ChatBot";
import { useNavBadges } from "../hooks/useNavBadges";
import type { Role } from "../api/types";
import { applyTheme, getTheme } from "../lib/themes";
import { useRealtimeConnected } from "../context/RealtimeContext";

/**
 * One sidebar menu item. `end: true` means the link is active only on that exact URL (so /admin
 * is not highlighted on /admin/doctors).
 */
interface Tab {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

/** Menu items for each role. The sidebar only shows the tabs of the logged-in user's role. */
const TABS: Record<Role, Tab[]> = {
  patient: [
    { to: "/patient/home", label: "Home", icon: Home },
    { to: "/patient/book", label: "Book Appointment", icon: CalendarPlus },
    { to: "/patient/symptom-checker", label: "Symptom Checker", icon: Sparkles },
    { to: "/patient/appointments", label: "My Appointments", icon: CalendarDays },
    { to: "/patient/prescriptions", label: "Prescriptions", icon: FileText },
    { to: "/patient/bills", label: "Bills", icon: Receipt },
    { to: "/patient/reviews", label: "Patient Corner", icon: Star },
    { to: "/patient/notices", label: "Notices", icon: Megaphone },
  ],
  doctor: [
    { to: "/doctor/appointments", label: "Appointments", icon: Stethoscope },
    { to: "/doctor/prescriptions", label: "Prescriptions", icon: FileText },
    { to: "/doctor/slots", label: "My Slots", icon: Clock },
    { to: "/doctor/notices", label: "Notices", icon: Megaphone },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
    { to: "/admin/doctors", label: "Doctors", icon: Stethoscope },
    { to: "/admin/patients", label: "Patients", icon: Users },
    { to: "/admin/appointments", label: "Appointments", icon: ClipboardList },
    { to: "/admin/notices", label: "Notices", icon: Megaphone },
  ],
};

/** Subtitle shown under the logo for each role. */
const ROLE_LABEL: Record<Role, string> = {
  patient: "Patient Portal",
  doctor: "Doctor Portal",
  admin: "Admin Console",
};

/** The layout component. Rendered once for all portal pages (see App.tsx). */
export function Layout() {
  const { user, logout } = useAuth();
  // true while the live-update connection is open; drives the Live/Offline badge.
  const live = useRealtimeConnected();
  const navigate = useNavigate();
  const location = useLocation();
  // Whether the mobile sidebar drawer is open.
  const [mobileOpen, setMobileOpen] = useState(false);
  // Red "new activity" dots for sidebar tabs (see hooks/useNavBadges.ts).
  const { badges, markSeen } = useNavBadges((user?.role ?? "patient") as Role);

  // Clear a tab's red dot when the user navigates to it.
  useEffect(() => {
    markSeen(location.pathname);
  }, [location.pathname, markSeen]);

  // Colour themes are offered to patients and doctors only; the admin console always uses the
  // default colours.
  const portalThemeEnabled = user?.role === "patient" || user?.role === "doctor";

  useEffect(() => {
    // Re-apply the user's saved theme when the portal opens.
    if (portalThemeEnabled) applyTheme(getTheme());
  }, [portalThemeEnabled, user?.role]);

  // Safety check: ProtectedRoute already ensures a user exists before Layout is shown.
  if (!user) return null;
  const tabs = TABS[user.role];

  /** Logs out and returns to the login page. */
  function handleLogout() {
    logout();
    navigate("/login");
  }

  // Avatar initials, e.g. "Dr. Arjun Mehta" -> "AM": remove the "Dr." prefix, take the first
  // letter of the first two words.
  const initials = user.name
    .replace(/^Dr\.?\s*/, "")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // Sidebar content is stored in a variable so the SAME markup is reused in the desktop sidebar
  // and in the mobile drawer.
  const SidebarInner = (
    <>
      <Link to="/" className="flex items-center gap-2.5 px-5 py-5">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30">
          <HeartPulse size={22} />
        </span>
        <div>
          <p className="text-base font-bold leading-tight text-slate-800">Polyclinic</p>
          <p className="text-[11px] font-medium text-brand-600">{ROLE_LABEL[user.role]}</p>
        </div>
      </Link>

      {/*
        Menu links. NavLink knows whether its URL is the current page (isActive) and is
        styled accordingly.
      */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-3">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            onClick={() => {
              setMobileOpen(false);
              markSeen(t.to);
            }}
            // Active tab: light brand background and darker brand text; inactive tabs: grey
            // with a hover effect.
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? "bg-brand-50 text-brand-700 shadow-sm"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <t.icon
                  size={19}
                  className={isActive ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600"}
                />
                {t.label}
                {/*
                  Red pulsing dot when this tab has new activity (animate-ping creates the
                  pulse).
                */}
                {badges.has(t.to) && (
                  <span className="relative ml-auto flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Bottom of the sidebar: user avatar, name, email and the Logout button. */}
      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-bold text-white">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-700">{user.name}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="mt-2 flex w-full items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
        >
          <LogOut size={18} /> Logout
        </button>
      </div>
    </>
  );

  return (
    // The `portal-theme` class marks the area where the theme colours apply (see
    // lib/themes.ts).
    <div className={`${portalThemeEnabled ? "portal-theme" : ""} min-h-screen min-w-0 bg-slate-50`}>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        {SidebarInner}
      </aside>

      {/*
        On phones the sidebar slides in over a blurred dark background; tapping the
        background closes it.
      */}
      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            style={{ animation: "var(--animate-fade-in)" }}
            onClick={() => setMobileOpen(false)}
          />
          <aside
            className="absolute inset-y-0 left-0 flex w-[min(18rem,86vw)] flex-col bg-white shadow-2xl"
            style={{ animation: "var(--animate-slide-up)" }}
          >
            {SidebarInner}
          </aside>
        </div>
      )}

      {/* lg:pl-64 leaves space on the left for the fixed 16rem (256px) desktop sidebar. */}
      {/* Main column */}
      <div className="min-w-0 lg:pl-64">
        {/*
          sticky top-0 keeps the bar visible while scrolling; bg-white/80 with backdrop-blur
          gives a frosted-glass look.
        */}
        {/* Top bar (mobile shows menu button) */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/80 px-3 py-3 backdrop-blur sm:px-4 lg:px-8">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <div className="hidden lg:block">
            <p className="text-sm text-slate-400">
              Welcome back, <span className="font-semibold text-slate-700">{user.name}</span>
            </p>
          </div>
          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">
              <HeartPulse size={18} />
            </span>
            <span className="truncate font-bold text-slate-800 max-[380px]:hidden">Polyclinic</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`badge hidden ring-1 sm:inline-flex ${live ? "bg-emerald-50 text-emerald-700 ring-emerald-100" : "bg-slate-50 text-slate-400 ring-slate-200"}`}
              title={live ? "Live updates are on" : "Reconnecting to live updates…"}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${live ? "animate-pulse bg-emerald-500" : "bg-slate-300"}`} />
              {/*
                Live badge: green pulsing dot when real-time updates are connected, grey
                "Offline" while reconnecting.
              */}
              {live ? "Live" : "Offline"}
            </span>
            {portalThemeEnabled && <ThemeSwitcher />}
            <NotificationBell />
            <span className="badge hidden bg-brand-50 text-brand-700 ring-1 ring-brand-100 capitalize sm:inline-flex">
              {user.role}
            </span>
          </div>
        </header>

        {/*
          Page area. key={user.role} forces a fresh render if the role changes; <Outlet />
          is where React Router places the current page.
        */}
        <main className="mx-auto w-full min-w-0 max-w-6xl px-3 py-4 sm:px-4 sm:py-6 lg:px-8" key={user.role}>
          <div style={{ animation: "var(--animate-fade-in)" }}>
            <Outlet />
          </div>
        </main>
      </div>

      {/* Floating AI assistant, available on every portal page. */}
      <ChatBot />
      {/* "Talk to Poly" AI voice assistant - Patient Portal only (not for doctors or admins). */}
      {user.role === "patient" && <VoiceAssistant />}
      {/* "Doctor/patient has joined your video consultation" pop-ups. */}
      <CallInvites />
    </div>
  );
}
