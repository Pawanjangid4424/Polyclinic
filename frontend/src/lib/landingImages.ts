// Curated, connectivity-verified Unsplash medical imagery for the landing page.
// Each section falls back to a gradient if an image fails to load.

export function img(id: string, w = 800, q = 75): string {
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=${q}`;
}

export interface HeroSlide {
  id: string;
  src: string;
  imageClass: string;
  heading: string;
  sub: string;
}

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: "consultation-wide",
    src: "/images/hero/consultation-wide.png",
    imageClass: "hero-photo-wide",
    heading: "We Are Your Family Doctors",
    sub: "Compassionate, life-long care for every member of your family.",
  },
  {
    id: "doctors-team",
    src: "/images/hero/doctors-team.png",
    imageClass: "hero-photo-team",
    heading: "Trusted by Thousands of Patients",
    sub: "Experienced specialists who truly listen and care.",
  },
  {
    id: "clinic-interior",
    src: "/images/hero/clinic-interior.png",
    imageClass: "hero-photo-interior",
    heading: "Modern Care, Made Simple",
    sub: "Book appointments online in seconds — no long queues.",
  },
];

// Speciality name -> locally generated representative photo.
export const SPECIALITY_IMAGE: Record<string, string> = {
  Cardiology: "/images/specialities/cardiology.png",
  Dermatology: "/images/specialities/dermatology.png",
  Orthopedics: "/images/specialities/orthopedics.png",
  Pediatrics: "/images/specialities/pediatrics.png",
  Neurology: "/images/specialities/neurology.png",
  Ophthalmology: "/images/specialities/ophthalmology.png",
  "General Medicine": "/images/specialities/general-medicine.png",
  Dentistry: "/images/specialities/dentistry.png",
  ENT: "/images/specialities/ent.png",
  Gynecology: "/images/specialities/gynecology.png",
  Psychiatry: "/images/specialities/psychiatry.png",
  Gastroenterology: "/images/specialities/gastroenterology.png",
  Pulmonology: "/images/specialities/pulmonology.png",
  Urology: "/images/specialities/urology.png",
  Endocrinology: "/images/specialities/endocrinology.png",
};

export const ABOUT_IMAGE = "1537368910025-700350fe46c7";

export const WHO_WE_ARE_STRIP = [
  "/images/why-choose/personalised-consultation.png",
  "/images/why-choose/verified-doctor-team.png",
  "/images/why-choose/online-booking.png",
  "/images/why-choose/digital-prescriptions.png",
  "/images/why-choose/family-healthcare.png",
];

// Local generated portraits used as deterministic fallbacks. Keeping the
// fallback local prevents any retired/remote doctor imagery from reappearing.
export const DOCTOR_PHOTOS = [
  "/images/doctors/rohit-sharma.png",
  "/images/doctors/arvind-kumar.png",
  "/images/doctors/arjun-mehta.png",
  "/images/doctors/meera-krishnan.png",
  "/images/doctors/priya-nair.png",
  "/images/doctors/sneha-iyer.png",
];

/** Deterministic photo for a doctor id, so the same doctor always shows the
 *  same portrait across the landing page and the booking page. */
export function doctorPhotoById(id: string, w = 600): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  void w;
  return DOCTOR_PHOTOS[h % DOCTOR_PHOTOS.length];
}

const DOCTOR_PORTRAIT: Record<string, string> = {
  "Dr. Rohit Sharma": "/images/doctors/rohit-sharma.png",
  "Dr. Arvind Kumar": "/images/doctors/arvind-kumar.png",
  "Dr. Arjun Mehta": "/images/doctors/arjun-mehta.png",
  "Dr. Vikram Singh": "/images/doctors/vikram-singh.png",
  "Dr. Nikhil Joshi": "/images/doctors/nikhil-joshi.png",
  "Dr. Aditya Rao": "/images/doctors/aditya-rao.png",
  "Dr. Sameer Khan": "/images/doctors/sameer-khan.png",
  "Dr. Meera Krishnan": "/images/doctors/meera-krishnan.png",
  "Dr. Pooja Malhotra": "/images/doctors/pooja-malhotra.png",
  "Dr. Kavya Reddy": "/images/doctors/kavya-reddy.png",
  "Dr. Priya Nair": "/images/doctors/priya-nair.png",
  "Dr. Deepa Menon": "/images/doctors/deepa-menon.png",
  "Dr. Ananya Das": "/images/doctors/ananya-das.png",
  "Dr. Sanjana Pillai": "/images/doctors/sanjana-pillai.png",
  "Dr. Sneha Iyer": "/images/doctors/sneha-iyer.png",
};

export function doctorPhotoByName(name: string, id: string, uploadedPhoto?: string): string {
  return uploadedPhoto || DOCTOR_PORTRAIT[name] || doctorPhotoById(id);
}
