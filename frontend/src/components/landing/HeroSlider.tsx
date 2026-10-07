/**
 * components/landing/HeroSlider.tsx - the large image SLIDER at the top of the landing page.
 *
 * How the slider works: all slides are stacked on top of each other (position absolute).
 * Only the current slide has opacity 1, the others have opacity 0, and the CSS opacity
 * transition creates a smooth cross-fade. The slide changes automatically every 5 seconds,
 * and users can also use the arrows or the dots.
 */

import { useEffect, useState } from "react";
import {
  CalendarPlus,
  Stethoscope,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { HERO_SLIDES } from "../../lib/landingImages";

/**
 * `onBook` is called by the "Book an Appointment" button (the landing page handles
 * login/redirect).
 */
export function HeroSlider({ onBook }: { onBook: () => void }) {
  const [i, setI] = useState(0);
  const count = HERO_SLIDES.length;

  // Every 5 seconds move to the next slide; `% count` wraps from the last slide back to the
  // first. The cleanup stops the timer when the page is left.
  // Auto-advance
  useEffect(() => {
    const t = setInterval(() => setI((p) => (p + 1) % count), 5000);
    return () => clearInterval(t);
  }, [count]);

  // Jump to slide n. Adding `count` before % makes "previous" from the first slide go to the
  // last one (no negative index).
  const go = (n: number) => setI((n + count) % count);

  return (
    <section id="home" className="hero-slider relative w-full overflow-hidden">
      {/*
        fetchPriority="high" loads the first image early for a faster first paint; the
        overlay darkens the photo so the white text stays readable.
      */}
      {/* Slides */}
      {HERO_SLIDES.map((s, idx) => (
        <div
          key={s.id}
          className="hero-slide absolute inset-0 transition-opacity duration-[1200ms] ease-out motion-reduce:transition-none"
          style={{ opacity: idx === i ? 1 : 0 }}
        >
          <img
            src={s.src}
            alt=""
            className={`hero-photo ${s.imageClass}`}
            fetchPriority={idx === 0 ? "high" : "auto"}
            decoding="async"
          />
          <div className="hero-photo-overlay absolute inset-0" />
        </div>
      ))}

      {/* Content */}
      <div className="hero-copy relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-center px-5 lg:px-8">
        <div className="max-w-2xl text-white">
          <span
            className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur"
            style={{ animation: "var(--animate-fade-in)" }}
          >
            <ShieldCheck size={14} /> Caring for families since 2010
          </span>

          {/* Main heading (persistent) */}
          <h1 className="mt-5 text-4xl font-bold leading-tight drop-shadow-sm sm:text-5xl lg:text-6xl">
            We Are Your <span className="text-brand-300">Family Doctors</span>
          </h1>

          {/*
            key={i} makes React create a new <p> for each slide, which restarts its slide-up
            animation every time.
          */}
          {/* Rotating sub-line per slide */}
          <div className="mt-4 min-h-14 sm:min-h-7">
            <p key={i} className="text-lg text-slate-100/90" style={{ animation: "var(--animate-slide-up)" }}>
              {HERO_SLIDES[i].sub}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <button onClick={onBook} className="btn-primary">
              <CalendarPlus size={17} /> Book an Appointment
            </button>
            <a href="#doctors" className="btn bg-white/10 text-white backdrop-blur hover:bg-white/20">
              <Stethoscope size={17} /> Find a Doctor
            </a>
          </div>

          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-100/80">
            {["Trusted specialists", "Same-day booking", "Transparent billing"].map((t) => (
              <span key={t} className="flex items-center gap-1.5">
                <CheckCircle2 size={15} className="text-brand-300" /> {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Arrows */}
      <button
        onClick={() => go(i - 1)}
        className="absolute left-3 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-white/15 p-2.5 text-white backdrop-blur transition hover:bg-white/30 lg:block"
        aria-label="Previous"
      >
        <ChevronLeft size={22} />
      </button>
      <button
        onClick={() => go(i + 1)}
        className="absolute right-3 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-white/15 p-2.5 text-white backdrop-blur transition hover:bg-white/30 lg:block"
        aria-label="Next"
      >
        <ChevronRight size={22} />
      </button>

      {/* One dot per slide; the active dot is wider (w-7) and coloured. */}
      {/* Dots */}
      <div className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 gap-2">
        {HERO_SLIDES.map((_, idx) => (
          <button
            key={idx}
            onClick={() => go(idx)}
            className={`h-2 rounded-full transition-all ${
              idx === i ? "w-7 bg-brand-400" : "w-2 bg-white/50 hover:bg-white/80"
            }`}
            aria-label={`Go to slide ${idx + 1}`}
          />
        ))}
      </div>
    </section>
  );
}
