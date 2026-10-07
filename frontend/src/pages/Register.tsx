/**
 * pages/Register.tsx - CREATE ACCOUNT page (patient self-registration, public page).
 *
 * Only patients can register themselves; doctor accounts are created by the admin.
 * Validation happens in two places:
 * 1. here in the browser - wrong characters are blocked while typing and the form is checked
 *    before sending, so the user gets instant feedback;
 * 2. on the server (backend/src/validation/schemas.ts) - the same rules again, because browser
 *    checks can be bypassed.
 * After a successful registration the user is logged in immediately.
 */

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { HeartPulse, User, Mail, Phone, Lock, Eye, EyeOff, Calendar } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { apiError } from "../api/client";

/**
 * Page component. All fields live in one `form` state object; `show` toggles password
 * visibility; `busy` disables the button while the request is running.
 */
export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    age: "",
    gender: "" as "" | "male" | "female" | "other",
  });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  /**
   * Updates one form field and filters the input while typing:
   * - name : the regex removes everything that is not a letter (\p{L}, any language), a vowel
   *          sign (\p{M}, e.g. Hindi matras), a space, dot, apostrophe or hyphen - so digits
   * and
   *          symbols can never be entered;
   * - phone: removes every non-digit (\D) and keeps at most 10 digits.
   */
  function update(key: keyof typeof form, value: string) {
    if (key === "name") value = value.replace(/[^\p{L}\p{M}\s.'-]/gu, ""); // letters only, no digits
    if (key === "phone") value = value.replace(/\D/g, "").slice(0, 10); // max 10 digits
    setForm((f) => ({ ...f, [key]: value }));
  }

  /**
   * Checks the form, then registers the account:
   * name (letters only, at least 2) -> sex selected -> age 1-120 -> phone exactly 10 digits.
   * If a guest clicked "Book" on a doctor before registering, that doctor's id is still in
   * sessionStorage, so the user is taken straight to the booking page; otherwise to the patient
   * home.
   */
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\p{L}[\p{L}\p{M}\s.'-]*$/u.test(form.name.trim()) || form.name.trim().length < 2) {
      toast.error("Please enter a valid name using letters only.");
      return;
    }
    if (!form.gender) {
      toast.error("Please select your sex.");
      return;
    }
    const age = Number(form.age);
    if (!age || age < 1 || age > 120) {
      toast.error("Please enter a valid age.");
      return;
    }
    if (!/^\d{10}$/.test(form.phone)) {
      toast.error("Please enter a valid 10-digit mobile number.");
      return;
    }
    setBusy(true);
    try {
      await register({
        name: form.name.trim(),
        email: form.email,
        password: form.password,
        phone: form.phone,
        age,
        gender: form.gender,
      });
      toast.success("Account created — welcome!");
      navigate(sessionStorage.getItem("pendingDoctorId") ? "/patient/book" : "/patient/home");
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
          <h1 className="text-2xl font-bold text-slate-800">Create your account</h1>
          <p className="text-sm text-slate-500">Register as a patient to book appointments</p>
        </div>

        <form onSubmit={submit} className="card space-y-4 sm:p-7">
          <div>
            <label className="label">Full name</label>
            <div className="relative">
              <User size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-10"
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="John Doe"
                required
                minLength={2}
                maxLength={80}
                title="Letters and spaces only"
              />
            </div>
          </div>
          <div>
            <label className="label">Email</label>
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
            <label className="label">Phone number</label>
            <div className="relative">
              <Phone size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              {/*
                Fixed "+91" prefix shown inside the phone field; the stored number is only
                the 10 digits.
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Age</label>
              <div className="relative">
                <Calendar size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  className="input pl-10"
                  type="number"
                  min={1}
                  max={120}
                  value={form.age}
                  onChange={(e) => update("age", e.target.value)}
                  placeholder="e.g. 28"
                  required
                />
              </div>
            </div>
            <div>
              <label className="label">Sex</label>
              {/* Dropdown for sex; the empty first option forces the user to make a choice. */}
              <select
                className="select"
                value={form.gender}
                onChange={(e) => update("gender", e.target.value)}
                required
              >
                <option value="" disabled>Select…</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Password</label>
            <div className="relative">
              <Lock size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="input px-10"
                type={show ? "text" : "password"}
                value={form.password}
                onChange={(e) => update("password", e.target.value)}
                placeholder="At least 6 characters"
                required
                minLength={6}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {/* Show/hide password toggle. */}
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Creating…" : "Create account"}
          </button>
          <p className="text-center text-sm text-slate-500">
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-brand-600 hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
