/**
 * pages/ForgotPassword.tsx - RESET PASSWORD page for patients (public page).
 *
 * A patient who forgot their password proves who they are with their REGISTERED EMAIL and
 * REGISTERED MOBILE NUMBER, and chooses a new password. The server checks that both belong to
 * the same patient account before changing the password.
 *
 * Security notes:
 * - the same error message is shown whether the email or the phone is wrong, so the page does
 *   not reveal which emails are registered,
 * - the server allows only 5 attempts per 15 minutes (rate limit) to prevent guessing,
 * - doctors and the admin cannot use this page.
 */

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { HeartPulse, Mail, Phone, Lock, Eye, EyeOff, KeyRound } from "lucide-react";
import { api, apiError } from "../api/client";

/** Page component. All form fields are stored in one `form` state object. */
export default function ForgotPassword() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", phone: "", newPassword: "", confirmPassword: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  /**
   * Updates one field. For the phone field, every non-digit is removed (\D) and the value is
   * cut to 10 digits, so letters can never be typed.
   */
  function update(key: keyof typeof form, value: string) {
    if (key === "phone") value = value.replace(/\D/g, "").slice(0, 10); // max 10 digits
    setForm((f) => ({ ...f, [key]: value }));
  }

  /**
   * Validates and sends the reset request:
   * 1. the mobile number must be exactly 10 digits,
   * 2. both password fields must match,
   * 3. POST /auth/forgot-password; on success show the server's message and go to the login
   * page.
   */
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{10}$/.test(form.phone)) {
      toast.error("Please enter your registered mobile number.");
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>("/auth/forgot-password", {
        email: form.email,
        phone: form.phone,
        newPassword: form.newPassword,
      });
      toast.success(res.data.message);
      navigate("/login");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-brand-50 via-slate-50 to-slate-100 px-4 py-10">
      <div className="w-full max-w-md" style={{ animation: "var(--animate-slide-up)" }}>
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30">
            <HeartPulse size={24} />
          </span>
          <h1 className="text-2xl font-bold text-slate-800">Reset your password</h1>
          <p className="text-sm text-slate-500">
            Enter the email and mobile number you registered with
          </p>
        </div>

        <form onSubmit={submit} className="card space-y-4 sm:p-7">
          <div>
            <label className="label">Registered email</label>
            <div className="relative">
              <Mail size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-10"
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>
          </div>
          <div>
            <label className="label">Registered mobile number</label>
            <div className="relative">
              <Phone size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              {/*
                Fixed "+91" country-code prefix drawn inside the input. pointer-events-none
                lets clicks pass through to the input; the input's large left padding
                (pl-[4.75rem]) leaves room for the icon and the prefix.
              */}
              <span className="pointer-events-none absolute left-9 top-1/2 -translate-y-1/2 border-r border-slate-200 pr-2 text-sm font-medium text-slate-600">
                +91
              </span>
              <input
                className="input pl-[4.75rem]"
                type="tel"
                inputMode="numeric"
                value={form.phone}
                onChange={(e) => update("phone", e.target.value)}
                placeholder="10-digit mobile number"
                required
                minLength={10}
                maxLength={10}
                pattern="\d{10}"
                title="Enter a 10-digit mobile number"
              />
            </div>
          </div>
          <div>
            <label className="label">New password</label>
            <div className="relative">
              <Lock size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="input px-10"
                type={show ? "text" : "password"}
                value={form.newPassword}
                onChange={(e) => update("newPassword", e.target.value)}
                placeholder="At least 6 characters"
                required
                minLength={6}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {/*
                  Eye button toggles between showing and hiding the password (input type
                  text / password).
                */}
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>
          <div>
            <label className="label">Confirm new password</label>
            <div className="relative">
              <KeyRound size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-10"
                type={show ? "text" : "password"}
                value={form.confirmPassword}
                onChange={(e) => update("confirmPassword", e.target.value)}
                placeholder="Re-enter new password"
                required
                minLength={6}
              />
            </div>
          </div>
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Updating…" : "Reset password"}
          </button>
          <p className="text-center text-xs text-slate-400">
            This option is for patient accounts. Doctors should contact the clinic administrator.
          </p>
          <p className="text-center text-sm text-slate-500">
            Remembered it?{" "}
            <Link to="/login" className="font-semibold text-brand-600 hover:underline">
              Back to sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
