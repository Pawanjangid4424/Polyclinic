/**
 * pages/Landing.tsx - the PUBLIC WEBSITE (home page at "/"), visible without logging in.
 *
 * Sections, in order (each has an id so the navbar links can scroll to it):
 *   #home            - hero image slider with "Book an Appointment"
 *   #symptom-checker - AI Symptom Checker (works without an account)
 *   #doctors         - "Find a Doctor" carousel with real doctors from the database
 *   #specialities    - the clinic's specialities
 *   #about           - about the clinic, image collage and a featured testimonial
 *   (stats band)     - animated counters: doctors, patients, specialities, reviews
 *   #patient-corner  - patient testimonials
 *   #faq             - frequently asked questions
 *   #contact         - footer with address, phone, email and opening hours
 * plus the floating Poly chatbot.
 *
 * The data comes from public API endpoints (/public/doctors, /public/reviews, /public/stats)
 * that do not need a login token.
 */

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  HeartPulse,
  Menu,
  X,
  CalendarPlus,
  ShieldCheck,
  Clock,
  Phone,
  Mail,
  MapPin,
  ArrowRight,
  Quote,
  Users,
  Award,
  Smile,
  Stethoscope,
  HeartHandshake,
  Sparkles,
  HelpCircle,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { Doctor, Review, PublicStats } from "../api/types";
import { Stars } from "../components/ui/Stars";
import { HeroSlider } from "../components/landing/HeroSlider";
import { SpecialitySlider } from "../components/landing/SpecialitySlider";
import { DoctorSlider } from "../components/landing/DoctorSlider";
import { Faq } from "../components/landing/Faq";
import { VoiceAssistant } from "../components/voice/VoiceAssistant";
import { SymptomChecker } from "../components/SymptomChecker";
import { ChatBot } from "../components/ChatBot";
import { WHO_WE_ARE_STRIP } from "../lib/landingImages";

/** Navbar links; each href points to a section id on this page (in-page anchor links). */
const NAV = [
  { label: "Home", href: "#home" },
  { label: "Symptom Checker", href: "#symptom-checker" },
  { label: "Find a Doctor", href: "#doctors" },
  { label: "Specialities", href: "#specialities" },
  { label: "About Us", href: "#about" },
  { label: "Patient Corner", href: "#patient-corner" },
  { label: "Contact Us", href: "#contact" },
];

/**
 * Page component. If a user is already logged in, the navbar shows "My Portal" instead of
 * "Login". `scrolled` makes the navbar more compact after the user scrolls.
 */
export default function Landing() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorsError, setDoctorsError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  /**
   * Loads the doctors for the carousel, with full error handling:
   * - a 15-second timeout so the page never waits forever,
   * - an AbortSignal so the request can be cancelled if the user leaves the page
   *   (no state updates on an unmounted component),
   * - an error message with a Retry button if it fails.
   */
  const loadDoctors = useCallback(async (signal?: AbortSignal) => {
    setDoctorsLoading(true);
    setDoctorsError(null);
    try {
      const { data } = await api.get<Doctor[]>("/public/doctors", {
        timeout: 15000,
        signal,
      });
      if (!signal?.aborted) setDoctors(data);
    } catch {
      if (!signal?.aborted) {
        setDoctorsError("We couldn't load the doctors. Please try again.");
      }
    } finally {
      if (!signal?.aborted) setDoctorsLoading(false);
    }
  }, []);

  // Start loading doctors; abort the request if the page is closed before it finishes.
  useEffect(() => {
    const controller = new AbortController();
    void loadDoctors(controller.signal);
    return () => controller.abort();
  }, [loadDoctors]);

  // Load reviews and stats together. Promise.allSettled (instead of Promise.all) means one
  // failing request does not prevent the other from being shown.
  useEffect(() => {
    Promise.allSettled([
      api.get<Review[]>("/public/reviews"),
      api.get<PublicStats>("/public/stats"),
    ]).then(([r, s]) => {
      if (r.status === "fulfilled") setReviews(r.value.data);
      if (s.status === "fulfilled") setStats(s.value.data);
    });
  }, []);

  // Track scrolling: after 24px the navbar gets a border, a shadow and less padding.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /**
   * Handles every "Book" button on the public site:
   * - the chosen doctor (if any) is saved in sessionStorage so the booking page can open their
   *   profile automatically - even after the visitor logs in first,
   * - logged-in patient -> booking page; other logged-in users -> their own home;
   * - visitor -> login page, passing the doctor id in the navigation state ("booking mode").
   */
  function goBook(doctorId?: string) {
    // Remember the chosen doctor so the booking page can pre-open their profile
    // — even after the visitor signs in first.
    if (doctorId) sessionStorage.setItem("pendingDoctorId", doctorId);
    else sessionStorage.removeItem("pendingDoctorId");

    if (user?.role === "patient") navigate("/patient/book");
    else if (user) navigate("/home");
    else navigate("/login", { state: doctorId ? { bookingDoctorId: doctorId } : undefined });
  }

  // Navbar link target: each role's portal home, or the login page for visitors.
  const portalHref = user
    ? user.role === "admin"
      ? "/admin"
      : user.role === "doctor"
        ? "/doctor/appointments"
        : "/patient/book"
    : "/login";

  return (
    <div className="public-site min-h-screen bg-white">
      {/*
        Fixed navbar: always visible at the top. The sliding underline under each link grows
        from w-0 to full width on hover (group-hover).
      */}
      {/* ===== Navbar ===== */}
      <header
        className={`fixed top-0 z-40 w-full bg-white transition-all duration-300 ${
          scrolled
            ? "border-b border-slate-100 py-1.5 shadow-sm"
            : "py-3"
        }`}
        style={{ animation: "var(--animate-fade-in)" }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 lg:px-8">
          <a href="#home" className="group flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white shadow-lg shadow-brand-600/25 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
              <HeartPulse size={22} />
            </span>
            <div className="leading-tight">
              <p className="text-lg font-bold text-slate-800">Polyclinic</p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-brand-600">
                Multi-Specialty Care
              </p>
            </div>
          </a>

          <nav className="hidden items-center gap-1 lg:flex">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                className="group relative rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:text-brand-700"
              >
                {n.label}
                <span className="absolute bottom-1 left-3 h-0.5 w-0 rounded-full bg-brand-500 transition-all duration-300 group-hover:w-[calc(100%-1.5rem)]" />
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={portalHref}
              className="hidden text-sm font-semibold text-slate-600 transition hover:text-brand-700 sm:block"
            >
              {user ? "My Portal" : "Login"}
            </a>
            <button onClick={() => goBook()} className="btn-primary btn-sm hidden sm:inline-flex">
              <CalendarPlus size={15} /> Book Appointment
            </button>
            <button
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Menu"
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile menu: the same links stacked vertically; tapping a link closes the menu. */}
        {menuOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-3 lg:hidden">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setMenuOpen(false)}
                className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                {n.label}
              </a>
            ))}
            <button onClick={() => goBook()} className="btn-primary mt-2 w-full">
              <CalendarPlus size={16} /> Book Appointment
            </button>
          </div>
        )}
      </header>

      {/* ===== Hero slider ===== */}
      <HeroSlider onBook={goBook} />

      {/*
        scroll-mt-[52px] leaves space for the fixed navbar, so the section title is not
        hidden under it after clicking a navbar link.
      */}
      {/* ===== AI Symptom Checker ===== */}
      <section id="symptom-checker" className="relative isolate scroll-mt-[52px] overflow-hidden bg-white py-16 sm:py-20 lg:py-20">
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[0.78fr_1.22fr] lg:gap-10 lg:px-8">
          <div className="max-w-xl">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-brand-600 sm:text-sm">AI-powered care</p>
            <h2 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 sm:text-5xl lg:text-[2.75rem] xl:text-5xl">
              Find the <span className="text-brand-600">right care</span>, without the guesswork.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-600 sm:text-lg sm:leading-8 lg:text-base lg:leading-7">
              Tell us what you’re feeling and our AI assistant will guide you towards the most relevant specialist.
            </p>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:mt-6 lg:grid-cols-1 lg:gap-3">
              {[
                { icon: Sparkles, label: "Quick guidance" },
                { icon: Users, label: "Relevant specialists" },
                { icon: Clock, label: "Available 24/7" },
              ].map(({ icon: Icon, label }) => (
                <div key={label} className="flex items-center gap-3 rounded-2xl border border-white/70 bg-white/60 p-3 shadow-sm backdrop-blur-sm sm:p-4 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700 sm:h-12 sm:w-12 lg:h-10 lg:w-10"><Icon size={20} /></span>
                  <span className="text-sm font-semibold text-slate-800 sm:text-base">{label}</span>
                </div>
              ))}
            </div>
            <p className="mt-8 border-t border-slate-200/80 pt-5 text-xs leading-5 text-slate-500 sm:text-sm lg:mt-6 lg:pt-4">
              General guidance only — not a medical diagnosis.
            </p>
          </div>
          <div className="min-w-0 lg:contents">
            {/*
              Clicking "Book" on a suggested doctor goes through goBook, like every other
              Book button.
            */}
            <SymptomChecker premium onBook={(id) => goBook(id)} />
          </div>
        </div>
      </section>

      {/* ===== Find a Doctor ===== */}
      <section id="doctors" className="scroll-mt-[52px] overflow-hidden border-y border-slate-100 bg-white py-10 lg:py-9">
        <div className="mx-auto max-w-[1700px] px-4 lg:px-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-brand-600 sm:text-sm">Meet our team</p>
            <h2 className="mt-1.5 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl lg:text-[2.5rem]">Find a Doctor</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">Explore our panel of qualified specialists — slide through to discover more.</p>
          </div>
          {/* Doctor carousel; receives the loading/error state and a retry function. */}
          <DoctorSlider
            doctors={doctors}
            loading={doctorsLoading}
            error={doctorsError}
            onRetry={() => void loadDoctors()}
            onBook={goBook}
          />
        </div>
      </section>

      {/* ===== Specialities ===== */}
      <section id="specialities" className="scroll-mt-[52px] overflow-hidden py-16 lg:pb-20 lg:pt-24">
        <div className="mx-auto max-w-[1600px] px-4 lg:px-20">
          <SpecialitySlider />
        </div>
      </section>

      {/* ===== About Us ===== */}
      <section id="about" className="scroll-mt-[52px] py-16 lg:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 lg:grid-cols-2 lg:px-8">
          {/* Image collage */}
          <div className="relative" style={{ animation: "var(--animate-slide-up)" }}>
            <img
              src="/images/about-family-consultation.png"
              alt="Our medical team"
              className="h-[360px] w-full rounded-3xl object-cover shadow-xl"
            />
            <div className="absolute -bottom-6 -right-2 hidden rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-100 sm:block">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <HeartHandshake size={22} />
                </span>
                <div>
                  <p className="text-xl font-bold text-slate-800">15+ Years</p>
                  <p className="text-xs text-slate-500">of trusted care</p>
                </div>
              </div>
            </div>
          </div>

          <div>
            <SectionHeading eyebrow="Who we are" title="Caring for Your Family Like Our Own" align="left" />
            <p className="mt-5 text-slate-600">
              Polyclinic is a modern multi-specialty healthcare facility committed to making
              quality medical care accessible, transparent and convenient. We combine
              experienced doctors with smart technology so you spend less time waiting and
              more time getting better.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                { icon: ShieldCheck, text: "Qualified & verified specialists" },
                { icon: Clock, text: "Same-day online booking" },
                { icon: HeartPulse, text: "Personalised, caring treatment" },
                { icon: Sparkles, text: "Digital records & prescriptions" },
              ].map((f) => (
                <div key={f.text} className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <f.icon size={18} />
                  </span>
                  <span className="text-sm font-medium text-slate-700">{f.text}</span>
                </div>
              ))}
            </div>

            {/* Shows the newest review, if there is one. */}
            {/* Featured testimonial */}
            {reviews[0] && (
              <div className="mt-7 rounded-2xl border border-brand-100 bg-brand-50/60 p-5">
                <Quote className="text-brand-300" size={22} />
                <p className="mt-1 text-sm italic text-slate-700">“{reviews[0].comment}”</p>
                <div className="mt-3 flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-800">— {reviews[0].name}</p>
                  <Stars value={reviews[0].rating} />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Counters use the live numbers from /public/stats (0 until they arrive). */}
      {/* ===== Who We Are / stats band with auto-sliding image ===== */}
      <section className="bg-slate-900 py-16 text-white lg:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-200">Why choose us</p>
            <h2 className="mt-1 text-3xl font-bold">Trusted by Families, Backed by Numbers</h2>
            <p className="mt-3 max-w-md text-brand-50/80">
              A decade of compassionate care, thousands of happy patients, and a team that
              treats you like family.
            </p>
            <div className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-4">
              <Stat value={stats?.doctors ?? 0} suffix="+" label="Doctors" icon={Stethoscope} />
              <Stat value={stats?.patients ?? 0} suffix="+" label="Patients" icon={Users} />
              <Stat value={stats?.specialties ?? 0} suffix="+" label="Specialities" icon={Award} />
              <Stat value={stats?.reviews ?? 0} suffix="+" label="Reviews" icon={Smile} />
            </div>
          </div>
          <AutoImageWindow />
        </div>
      </section>

      {/* ===== Patient Corner (testimonials) ===== */}
      <section id="patient-corner" className="scroll-mt-[52px] py-16 lg:pb-20 lg:pt-12">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <SectionHeading
            eyebrow="Patient Corner"
            title="What Our Patients Say"
            subtitle="Real experiences and reviews shared by our patients."
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Testimonials grid (1, 2 or 3 columns by screen width). */}
            {reviews.length === 0 && <p className="text-sm text-slate-500">No reviews yet.</p>}
            {reviews.map((r, i) => (
              <div
                key={r._id}
                className="card card-hover flex flex-col"
                style={{ animation: "var(--animate-slide-up)", animationDelay: `${i * 40}ms` }}
              >
                <Quote className="text-brand-200" size={28} />
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">“{r.comment}”</p>
                <div className="mt-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-600 font-bold text-white">
                      {r.name.charAt(0)}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{r.name}</p>
                      {r.treatmentFor && <p className="text-xs text-slate-400">{r.treatmentFor}</p>}
                    </div>
                  </div>
                  <Stars value={r.rating} />
                </div>
              </div>
            ))}
          </div>
          {user?.role === "patient" && (
            <div className="mt-8 text-center">
              <button onClick={() => navigate("/patient/reviews")} className="btn-outline">
                Share your experience <ArrowRight size={16} />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ===== FAQ ===== */}
      <section id="faq" className="scroll-mt-[52px] border-t border-slate-100 bg-white py-16 lg:pb-20 lg:pt-12">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <SectionHeading
            eyebrow="Need help?"
            title="Frequently Asked Questions"
            subtitle="Everything you need to know about booking and visiting us."
          />
          <Faq />
          <p className="mt-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <HelpCircle size={16} className="text-brand-600" />
            Still have questions? <a href="#contact" className="font-semibold text-brand-600 hover:underline">Contact us</a>
          </p>
        </div>
      </section>

      {/* ===== Contact & Location footer ===== */}
      <footer id="contact" className="scroll-mt-[52px] bg-slate-900 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-14 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white">
                  <HeartPulse size={22} />
                </span>
                <p className="text-xl font-bold text-white">Polyclinic</p>
              </div>
              <p className="mt-4 max-w-md text-sm text-slate-400">
                Modern multi-specialty healthcare, built around your convenience. Reach out —
                we're here to help.
              </p>
              <div className="mt-6 space-y-3 text-sm">
                <p className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-brand-400"><MapPin size={17} /></span>
                  42, Prithviraj Road, C-Scheme, Jaipur, Rajasthan 302001
                </p>
                <p className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-brand-400"><Phone size={17} /></span>
                  +91 98291 47635
                </p>
                <p className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-brand-400"><Mail size={17} /></span>
                  care@polyclinic.com
                </p>
                <p className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-brand-400"><Clock size={17} /></span>
                  Mon–Sat · 9:00 AM – 8:00 PM
                </p>
              </div>
              <button onClick={() => goBook()} className="btn-primary mt-7">
                <CalendarPlus size={16} /> Book an Appointment
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/10">
              <iframe
                title="Clinic location"
                src="https://www.google.com/maps?q=C-Scheme%20Jaipur%20Rajasthan&output=embed"
                className="h-72 w-full lg:h-full"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row">
            <p>© 2026 Polyclinic. All rights reserved.</p>
            <div className="flex gap-4">
              <a href="#specialities" className="hover:text-brand-400">Specialities</a>
              <a href="#doctors" className="hover:text-brand-400">Doctors</a>
              <a href="#patient-corner" className="hover:text-brand-400">Reviews</a>
              <a
                href="#faq"
                className="hover:text-brand-400"
                // Custom smooth scroll for the FAQ link: prevent the default jump, update the
                // URL hash without adding a history entry, then scroll smoothly to 52px above
                // the section (the navbar height).
                onClick={(event) => {
                  event.preventDefault();
                  const faqSection = document.getElementById("faq");
                  if (!faqSection) return;
                  window.history.replaceState(null, "", "#faq");
                  window.scrollTo({ top: faqSection.offsetTop - 52, behavior: "smooth" });
                }}
              >
                FAQ
              </a>
            </div>
          </div>
        </div>
      </footer>

      <ChatBot />
      {/* "Talk to Poly" AI voice assistant for visitors (booking needs login). */}
      <VoiceAssistant />
    </div>
  );
}

// How the count-up works: requestAnimationFrame calls `tick` on every screen
// refresh (about 60 times per second) for 1.2 seconds. `p` is the progress from 0 to 1, and
// 1 - (1 - p)^3 is an "ease-out" curve, so the number climbs fast at first and slows down near
// the end. The cleanup cancels the animation if the component disappears.
/** Animated count-up stat for the band. */
function Stat({
  value,
  suffix,
  label,
  icon: Icon,
}: {
  value: number;
  suffix?: string;
  label: string;
  icon: typeof Users;
}) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!value) return;
    let raf = 0;
    const start = performance.now();
    const dur = 1200;
    const tick = (t: number) => {
      const p = Math.min((t - start) / dur, 1);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <div className="rounded-2xl bg-white/10 p-4 text-center backdrop-blur">
      <Icon size={22} className="mx-auto text-brand-200" />
      <p className="mt-2 text-3xl font-bold">
        {n}
        {suffix}
      </p>
      <p className="text-xs text-brand-50/80">{label}</p>
    </div>
  );
}

// Every 3 seconds the next image fades in (all images are stacked; only the current one has
// opacity 1). The small bars at the bottom show which image is visible.
/** Auto-rotating framed image window (crossfade). */
function AutoImageWindow() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((p) => (p + 1) % WHO_WE_ARE_STRIP.length), 3000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="relative h-72 overflow-hidden rounded-3xl shadow-2xl ring-1 ring-white/20 lg:h-80">
      {WHO_WE_ARE_STRIP.map((src, idx) => (
        <img
          key={src}
          src={src}
          alt="Polyclinic care experience"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-1000"
          style={{ opacity: idx === i ? 1 : 0 }}
        />
      ))}
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
        {WHO_WE_ARE_STRIP.map((_, idx) => (
          <span
            key={idx}
            className={`h-1.5 rounded-full transition-all ${
              idx === i ? "w-6 bg-white" : "w-1.5 bg-white/50"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Reusable section title: a small coloured "eyebrow" label, the main heading and an optional
 * subtitle, centred or left-aligned.
 */
function SectionHeading({
  eyebrow,
  title,
  subtitle,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="text-sm font-semibold uppercase tracking-wider text-brand-600">{eyebrow}</p>
      <h2 className="mt-1 text-3xl font-bold text-slate-900">{title}</h2>
      {subtitle && <p className="mt-3 text-slate-500">{subtitle}</p>}
    </div>
  );
}
