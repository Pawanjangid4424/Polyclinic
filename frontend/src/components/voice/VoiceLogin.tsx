/**
 * components/voice/VoiceLogin.tsx - LOG IN / SIGN UP inside the voice assistant panel.
 *
 * Shown when a visitor wants to book during a voice conversation. Because it opens inside the
 * panel (no page change), the call keeps running; after a successful login the assistant is
 * told and continues the booking where it stopped. The same rules as the normal Register page
 * apply: name with letters only, a 10-digit mobile number, password of 6+ characters. Only
 * patient accounts can book by voice.
 */

import { useState } from "react";
import { LogIn, UserPlus, Loader2, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { apiError } from "../../api/client";
import type { User } from "../../api/types";

export function VoiceLogin({ onDone, onCancel }: { onDone: (user: User) => void; onCancel: () => void }) {
  const { login, register, logout } = useAuth();
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "", age: "", gender: "" });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const user =
        tab === "login"
          ? await login(form.email.trim().toLowerCase(), form.password)
          : await register({
              name: form.name.trim(),
              email: form.email.trim().toLowerCase(),
              password: form.password,
              phone: form.phone,
              age: Number(form.age),
              gender: form.gender as "male" | "female" | "other",
            });
      if (user.role !== "patient") {
        // Doctors and admins have their own portals; voice booking is for patients.
        logout();
        setError("Voice booking is for patient accounts. Please use a patient login.");
        return;
      }
      onDone(user);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="absolute inset-0 z-10 flex flex-col bg-white/95 backdrop-blur-sm" style={{ animation: "var(--animate-slide-up)" }}>
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div>
          <p className="text-sm font-bold text-slate-800">Log in to book</p>
          <p className="text-xs text-slate-500">Your call stays on - Poly will continue after you log in.</p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Not now">
          <X size={18} />
        </button>
      </div>

      <form onSubmit={submit} className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
        {/* Log in / Sign up tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
          {(["login", "signup"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => { setTab(t); setError(""); }}
              className={`rounded-lg py-1.5 text-sm font-semibold transition ${tab === t ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}
            >
              {t === "login" ? "Log in" : "Sign up"}
            </button>
          ))}
        </div>

        {tab === "signup" && (
          <input
            id="vl-name"
            className="input h-10 text-sm"
            placeholder="Full name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value.replace(/[^\p{L}\p{M}\s.'-]/gu, "") }))}
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
          />
        )}
        <input id="vl-email" className="input h-10 text-sm" type="email" placeholder="Email" value={form.email} onChange={set("email")} required autoComplete="email" autoFocus />
        <input id="vl-password" className="input h-10 text-sm" type="password" placeholder="Password" value={form.password} onChange={set("password")} required minLength={6} autoComplete={tab === "login" ? "current-password" : "new-password"} />

        {tab === "signup" && (
          <>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">+91</span>
              <input
                id="vl-phone"
                className="input h-10 pl-12 text-sm"
                inputMode="numeric"
                placeholder="10-digit mobile number"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, "").slice(0, 10) }))}
                required
                pattern="\d{10}"
                title="Enter a 10-digit mobile number"
                autoComplete="tel-national"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input id="vl-age" className="input h-10 text-sm" type="number" min={1} max={120} placeholder="Age" value={form.age} onChange={set("age")} required />
              <select id="vl-gender" className="select h-10 text-sm" value={form.gender} onChange={set("gender")} required>
                <option value="">Gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </>
        )}

        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}

        <button className="mt-auto flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60" disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : tab === "login" ? <LogIn size={16} /> : <UserPlus size={16} />}
          {busy ? "Please wait…" : tab === "login" ? "Log in & continue" : "Create account & continue"}
        </button>
        <p className="text-center text-[11px] text-slate-400">Your microphone is muted while you type.</p>
      </form>
    </div>
  );
}
