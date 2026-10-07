/**
 * components/landing/DoctorSlider.tsx - "Find a Doctor" CAROUSEL on the landing page.
 *
 * Doctors are shown two per page. All pages sit side by side in one long row; the row is moved
 * left with a CSS transform (translateX) to reveal the selected page, and the transition makes
 * the movement smooth. It also handles the loading, error and empty states.
 */

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Stethoscope,
  GraduationCap,
  Award,
  IndianRupee,
  Languages,
  CalendarPlus,
} from "lucide-react";
import type { Doctor } from "../../api/types";
import { doctorPhotoByName } from "../../lib/landingImages";

/** Splits a list into groups of `size`, e.g. [a,b,c,d,e] with size 2 -> [[a,b],[c,d],[e]]. */
function chunk<T>(items: T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let index = 0; index < items.length; index += size) pages.push(items.slice(index, index + size));
  return pages;
}

/**
 * Props: the doctors list, loading/error flags from the parent, an optional retry function and
 * onBook(doctorId) for the Book buttons.
 */
export function DoctorSlider({ doctors, loading = false, error = null, onRetry, onBook }: {
  doctors: Doctor[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onBook: (doctorId?: string) => void;
}) {
  // Two doctor cards per slide; `page` is the index of the visible slide.
  const pages = chunk(doctors, 2);
  const [page, setPage] = useState(0);

  // Simple status messages instead of the carousel while loading, on error, or when there are
  // no doctors.
  if (loading) return <p role="status" className="mt-10 text-center text-sm text-slate-500">Loading doctors…</p>;
  if (error) return <div className="mt-10 text-center"><p role="alert" className="text-sm text-slate-500">{error}</p>{onRetry && <button onClick={onRetry} className="btn-primary mt-4">Retry</button>}</div>;
  if (doctors.length === 0) return <p role="status" className="mt-10 text-center text-sm text-slate-500">No doctors are listed yet. Please check back soon.</p>;

  // Go to a page with wrap-around in both directions.
  const go = (next: number) => setPage((next + pages.length) % pages.length);

  return (
    <div className="relative mt-7 lg:mt-6">
      <NavButton direction="previous" onClick={() => go(page - 1)} />
      <NavButton direction="next" onClick={() => go(page + 1)} />

      <div className="overflow-hidden rounded-2xl">
        {/*
          The moving row: translateX(-page * 100%) shifts it left by whole pages.
          cubic-bezier gives an "ease-out" feel.
        */}
        <div className="flex transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)]" style={{ transform: `translateX(-${page * 100}%)` }}>
          {pages.map((pair, index) => (
            <div key={index} className="grid w-full shrink-0 gap-6 lg:grid-cols-2">
              {pair.map((doctor) => <DoctorCard key={doctor._id} doctor={doctor} onBook={onBook} />)}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-center gap-2.5">
        <button onClick={() => go(page - 1)} className="mr-2 grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 lg:hidden" aria-label="Previous doctors"><ChevronLeft size={18} /></button>
        {pages.map((_, index) => (
          <button key={index} onClick={() => go(index)} className={`h-2.5 rounded-full transition-all duration-300 ${index === page ? "w-8 bg-brand-600" : "w-2.5 bg-slate-300 hover:bg-slate-400"}`} aria-label={`Doctor page ${index + 1}`} aria-current={index === page ? "true" : undefined} />
        ))}
        <button onClick={() => go(page + 1)} className="ml-2 grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 lg:hidden" aria-label="Next doctors"><ChevronRight size={18} /></button>
      </div>
    </div>
  );
}

/** Round previous/next arrow on the left/right edge (desktop only - `hidden lg:flex`). */
function NavButton({ direction, onClick }: { direction: "previous" | "next"; onClick: () => void }) {
  const previous = direction === "previous";
  return (
    <button onClick={onClick} className={`absolute top-1/2 z-20 hidden h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition hover:scale-105 hover:border-brand-300 hover:text-brand-600 lg:flex ${previous ? "-left-7" : "-right-7"}`} aria-label={`${previous ? "Previous" : "Next"} doctors`}>
      {previous ? <ChevronLeft size={25} /> : <ChevronRight size={25} />}
    </button>
  );
}

/**
 * One doctor card: photo on the left, details on the right (speciality, name, qualification,
 * fee, experience, languages, short bio) and a Book button. Optional fields render only when
 * present.
 */
function DoctorCard({ doctor, onBook }: { doctor: Doctor; onBook: (doctorId?: string) => void }) {
  return (
    <article className="grid min-h-[310px] grid-cols-[0.82fr_1.18fr] overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_20px_60px_-34px_rgba(15,23,42,0.38)] sm:min-h-[400px] sm:grid-cols-[0.9fr_1.2fr] lg:min-h-[350px]">
      <div className="min-h-0 overflow-hidden bg-slate-100">
        <img src={doctorPhotoByName(doctor.user.name, doctor._id, doctor.photo)} alt={doctor.user.name} className="h-full w-full object-cover object-top transition duration-700 hover:scale-[1.03]" />
      </div>

      <div className="flex min-w-0 flex-col p-3 sm:p-6 lg:p-4">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-brand-50 px-2 py-1 text-[10px] font-semibold text-brand-700 sm:gap-2 sm:px-3 sm:py-1.5 sm:text-sm">
          <Stethoscope size={14} /> {doctor.specialty}
        </span>
        <h3 className="mt-2 text-lg font-bold leading-tight tracking-tight text-slate-950 sm:mt-4 sm:text-2xl lg:mt-2.5 lg:text-2xl">{doctor.user.name}</h3>
        {doctor.qualification && <p className="mt-1 flex items-start gap-1 text-[11px] leading-4 text-slate-500 sm:mt-1.5 sm:gap-2 sm:text-sm"><GraduationCap size={15} className="mt-0.5 shrink-0 text-brand-500" />{doctor.qualification}</p>}

        <div className="mt-3 grid grid-cols-1 gap-2 sm:mt-5 sm:grid-cols-2 sm:gap-4 lg:mt-3 lg:gap-2">
          <Info icon={IndianRupee} label={`₹${doctor.consultationFee}`} sublabel="Consultation Fee" />
          <Info icon={Award} label={`${doctor.experience} yrs`} sublabel="Experience" />
        </div>

        {doctor.languages && doctor.languages.length > 0 && <div className="mt-2 flex items-start gap-2 sm:mt-4 sm:gap-3 lg:mt-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 sm:h-10 sm:w-10 lg:h-9 lg:w-9"><Languages size={16} /></span><div><p className="text-xs font-semibold leading-4 text-slate-800 sm:text-base lg:text-sm">{doctor.languages.join(", ")}</p><p className="text-[10px] text-slate-400 sm:text-xs">Languages</p></div></div>}

        {doctor.bio && <p className="mt-2 line-clamp-2 border-t border-slate-200 pt-2 text-[11px] leading-4 text-slate-600 sm:mt-5 sm:pt-4 sm:text-sm sm:leading-6 lg:mt-3 lg:pt-3 lg:leading-5">{doctor.bio}</p>}
        <button onClick={() => onBook(doctor._id)} className="mt-auto inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-lg bg-brand-600 px-2 py-2 text-xs font-bold text-white shadow-lg shadow-brand-500/20 transition hover:-translate-y-0.5 hover:bg-brand-700 hover:shadow-xl sm:min-h-12 sm:gap-2 sm:rounded-xl sm:px-5 sm:py-3 sm:text-sm lg:min-h-10 lg:py-2">
          <CalendarPlus size={15} /> <span className="sm:hidden">Book</span><span className="hidden sm:inline">Book Appointment</span> <ChevronRight size={15} />
        </button>
      </div>
    </article>
  );
}

/** Small icon + value + label block used for fee and experience. */
function Info({ icon: Icon, label, sublabel }: { icon: typeof Award; label: string; sublabel: string }) {
  return <div className="flex items-center gap-2 sm:gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 sm:h-10 sm:w-10"><Icon size={15} /></span><div><p className="text-xs font-bold text-slate-900 sm:text-base">{label}</p><p className="text-[10px] text-slate-400 sm:text-xs">{sublabel}</p></div></div>;
}
