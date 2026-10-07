/**
 * components/landing/SpecialitySlider.tsx - "Our Specialities" section of the landing page.
 *
 * Desktop (md and up): three columns - an intro text, one large FEATURED card, and an endlessly
 * scrolling MARQUEE of smaller cards. Hovering or focusing a small card makes it the featured
 * one.
 * Mobile: a horizontal list of large cards that snaps to each card while swiping.
 */

import { useState } from "react";
import { SPECIALITIES, type Speciality } from "../../lib/specialities";
import { SPECIALITY_IMAGE } from "../../lib/landingImages";

const SECTION_COPY = "Comprehensive care across a wide range of medical specialities, delivered by experienced doctors.";

/**
 * Remembers which speciality is featured (`activeName`); the first speciality is featured by
 * default.
 */
export function SpecialitySlider() {
  const [activeName, setActiveName] = useState(SPECIALITIES[0].name);
  const active = SPECIALITIES.find((item) => item.name === activeName) ?? SPECIALITIES[0];

  return (
    <div>
      {/* Desktop layout - hidden on phones (`hidden md:grid`). */}
      <div className="hidden min-h-[480px] items-stretch gap-6 md:grid md:grid-cols-[0.82fr_1.12fr_1.65fr]">
        <SectionIntro />
        <FeaturedCard speciality={active} />

        {/*
          Endless marquee: the card list is rendered TWICE in a row and the CSS animation
          `speciality-marquee-track` (index.css) moves the row by exactly one copy, so the
          loop looks seamless. It pauses while hovered or focused. The second copy is
          aria-hidden and not keyboard-focusable to avoid duplicates for screen readers.
        */}
        <div className="group/marquee min-w-0 overflow-hidden">
          <div className="speciality-marquee-track flex h-[480px] w-max gap-4 group-hover/marquee:[animation-play-state:paused] focus-within:[animation-play-state:paused]">
            {[0, 1].map((set) => (
              <div key={set} className="grid shrink-0 grid-flow-col grid-rows-2 gap-3" aria-hidden={set === 1}>
                {SPECIALITIES.slice(1).map((speciality) => (
                  <CompactCard
                    key={`${set}-${speciality.name}`}
                    speciality={speciality}
                    active={speciality.name === activeName}
                    onActivate={() => setActiveName(speciality.name)}
                    tabIndex={set === 1 ? -1 : 0}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/*
        Mobile layout: horizontal scroll with snap points (snap-x snap-mandatory); the
        scrollbar is hidden for a cleaner look.
      */}
      <div className="md:hidden">
        <SectionIntro />
        <div className="-mx-4 mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SPECIALITIES.map((speciality) => (
            <FeaturedCard key={speciality.name} speciality={speciality} mobile />
          ))}
        </div>
        <p className="mt-1 text-center text-xs font-medium text-slate-400">Swipe to explore all specialities</p>
      </div>
    </div>
  );
}

/** Heading and description text of the section. */
function SectionIntro() {
  return (
    <div className="flex flex-col justify-center py-6 md:pr-5">
      <p className="text-sm font-bold uppercase tracking-[0.24em] text-brand-600">What we treat</p>
      <h2 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 md:text-[3.25rem]">Our Specialities</h2>
      <p className="mt-6 max-w-md text-lg leading-8 text-slate-600">{SECTION_COPY}</p>
      <div className="mt-9 h-1.5 w-20 rounded-full bg-brand-600" />
    </div>
  );
}

/**
 * Large card with the speciality image, icon, name and description. key={speciality.name} on
 * the image restarts the fade-in when the featured speciality changes.
 */
function FeaturedCard({ speciality, mobile = false }: { speciality: Speciality; mobile?: boolean }) {
  const Icon = speciality.icon;
  return (
    <article className={`group flex shrink-0 snap-center flex-col overflow-hidden bg-white shadow-[0_20px_50px_-24px_rgba(15,23,42,0.45)] ring-1 ring-slate-200 ${mobile ? "h-[420px] w-[88vw] max-w-[370px]" : "h-[480px]"}`}>
      <img
        key={speciality.name}
        src={SPECIALITY_IMAGE[speciality.name]}
        alt=""
        className="min-h-0 flex-1 w-full bg-slate-100 object-contain transition duration-700 motion-safe:animate-[fade-in_500ms_ease-out] group-hover:scale-[1.02]"
      />
      <div className="relative z-10 flex min-h-[150px] shrink-0 flex-col justify-center bg-slate-900 px-6 py-5 text-white transition duration-500 group-hover:bg-brand-900">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center bg-white text-brand-700 shadow-lg">
            <Icon size={22} />
          </span>
          <h3 className="text-xl font-bold tracking-tight lg:text-2xl">{speciality.name}</h3>
        </div>
        <p className="mt-3 text-sm leading-5 text-slate-100">{speciality.description}</p>
        <span className="mt-2 text-xs font-bold text-brand-200">Learn more</span>
      </div>
    </article>
  );
}

/** Small marquee card; hovering, focusing or clicking it makes it the featured speciality. */
function CompactCard({ speciality, active, onActivate, tabIndex }: {
  speciality: Speciality;
  active: boolean;
  onActivate: () => void;
  tabIndex: number;
}) {
  const Icon = speciality.icon;
  return (
    <button
      type="button"
      tabIndex={tabIndex}
      onMouseEnter={onActivate}
      onFocus={onActivate}
      onClick={onActivate}
      className={`group flex h-[232px] w-[320px] flex-col overflow-hidden bg-white text-left ring-1 transition duration-500 hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-brand-400 ${active ? "ring-brand-400" : "ring-slate-200"}`}
      aria-label={`${speciality.name}: ${speciality.description}`}
    >
      <div className="relative min-h-0 flex-1 overflow-hidden bg-slate-100">
        {/*
          A blurred, enlarged copy of the image fills the background, so the sharp image
          (object-contain) never leaves empty bars around it.
        */}
        <img
          src={SPECIALITY_IMAGE[speciality.name]}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl"
        />
        <div className="absolute inset-0 bg-slate-900/10" />
        <img
          src={SPECIALITY_IMAGE[speciality.name]}
          alt=""
          loading="lazy"
          className="relative h-full w-full object-contain transition duration-700 group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex h-[58px] shrink-0 items-center bg-white px-3.5 text-slate-900 transition-colors duration-500 group-hover:bg-slate-50">
        <div className="flex items-center gap-2.5">
          <span className={`grid h-9 w-9 shrink-0 place-items-center ${active ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700"}`}>
            <Icon size={18} />
          </span>
          <h3 className="text-base font-bold">{speciality.name}</h3>
        </div>
      </div>
    </button>
  );
}
