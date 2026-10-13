/**
 * seedClinics.ts - DEMO DATA for the doctor directory (clinics, map pins, ratings).
 *
 * Adds, WITHOUT deleting anything:
 * 1. a clinic name, address, city (Jaipur) and map pin to each of the 15 demo doctors that has
 *    no location yet,
 * 2. 15 more demo doctors (a second doctor for every speciality) at other clinics, with slots,
 * 3. a short visit history: past Completed appointments (with paid bills) and patient ratings,
 *    so "patients treated" and star ratings have real numbers behind them.
 * Every step is skipped if it was already done, so running it twice changes nothing.
 *
 * Two ways it runs:
 * - automatically at the end of seed.ts (fresh demo database),
 * - manually with `npm run seed:clinics` on an existing database (keeps all current data).
 *
 * All clinics, addresses and people here are fictional demo data.
 */

import mongoose from "mongoose";
import { connectDB, disconnectDB } from "./config/db";
import { User } from "./models/User";
import { Doctor } from "./models/Doctor";
import { Slot } from "./models/Slot";
import { Appointment } from "./models/Appointment";
import { Bill } from "./models/Bill";
import { DoctorRating } from "./models/DoctorRating";
import { hashPassword } from "./utils/password";
import { toGeoPoint } from "./utils/doctorDirectory";

/** Clinic details: [clinic name, address, latitude, longitude]. All in Jaipur. */
type ClinicSeed = [string, string, number, number];

/** Clinics for the 15 original demo doctors (matched by email). */
const CLINICS_BY_EMAIL: Record<string, ClinicSeed> = {
  "arjun@clinic.com": ["Mehta Heart Care Centre", "B-12, Malviya Nagar", 26.8549, 75.8243],
  "priya@clinic.com": ["Nair Skin & Hair Clinic", "C-45, Vaishali Nagar", 26.9124, 75.743],
  "rohit@clinic.com": ["Sharma Bone & Joint Clinic", "22, Bhagwan Das Road, C-Scheme", 26.9094, 75.801],
  "sneha@clinic.com": ["Little Steps Children's Clinic", "Sector 5, Mansarovar", 26.8724, 75.7601],
  "kavya@clinic.com": ["Reddy Neuro Clinic", "18, Raja Park Main Road", 26.8975, 75.8296],
  "aditya@clinic.com": ["ClearView Eye Clinic", "Plot 7, Jagatpura", 26.8195, 75.8614],
  "meera@clinic.com": ["Krishnan Family Clinic", "RIICO Area, Sitapura", 26.776, 75.846],
  "sameer@clinic.com": ["SmileCraft Dental Studio", "Station Road, Bani Park", 26.9302, 75.793],
  "ananya@clinic.com": ["Das ENT Care", "Durgapura, Tonk Road", 26.8466, 75.799],
  "pooja@clinic.com": ["Malhotra Women's Clinic", "Sodala Main Road", 26.9052, 75.774],
  "vikram@clinic.com": ["MindSpace Wellness Clinic", "Sector 3, Vidhyadhar Nagar", 26.962, 75.782],
  "nikhil@clinic.com": ["Joshi Gastro & Liver Clinic", "Pratap Nagar", 26.802, 75.818],
  "sanjana@clinic.com": ["BreatheWell Chest Clinic", "Jhotwara Road", 26.9447, 75.7499],
  "arvind@clinic.com": ["Kumar Urology Centre", "Tonk Phatak, Bapu Nagar", 26.892, 75.813],
  "deepa@clinic.com": ["Menon Diabetes & Thyroid Clinic", "Adarsh Nagar", 26.903, 75.833],
};

/** A second demo doctor for every speciality, each at a different clinic. */
const EXTRA_DOCTORS: {
  name: string;
  email: string;
  specialty: string;
  fee: number;
  experience: number;
  qualification: string;
  days: number[];
  clinic: ClinicSeed;
}[] = [
  { name: "Dr. Rakesh Agarwal", email: "rakesh@clinic.com", specialty: "Cardiology", fee: 700, experience: 9, qualification: "MBBS, MD (Medicine), DM (Cardiology)", days: [2, 4, 6], clinic: ["Agarwal Cardiac Clinic", "Gopalpura Bypass", 26.871, 75.779] },
  { name: "Dr. Neha Saxena", email: "nehas@clinic.com", specialty: "Dermatology", fee: 600, experience: 7, qualification: "MBBS, MD (Dermatology)", days: [1, 3, 5], clinic: ["GlowSkin Dermatology", "Shyam Nagar", 26.889, 75.769] },
  { name: "Dr. Manish Choudhary", email: "manish@clinic.com", specialty: "Orthopedics", fee: 650, experience: 15, qualification: "MBBS, MS (Orthopaedics)", days: [2, 3, 5], clinic: ["OrthoPlus Clinic", "Lal Kothi", 26.888, 75.804] },
  { name: "Dr. Ritu Bansal", email: "ritu@clinic.com", specialty: "Pediatrics", fee: 500, experience: 11, qualification: "MBBS, MD (Paediatrics)", days: [1, 3, 6], clinic: ["Happy Kids Clinic", "Sanganer", 26.82, 75.79] },
  { name: "Dr. Harsh Vardhan", email: "harsh@clinic.com", specialty: "Neurology", fee: 900, experience: 13, qualification: "MBBS, MD, DM (Neurology)", days: [2, 4], clinic: ["Vardhan Brain & Spine Clinic", "Civil Lines", 26.91, 75.785] },
  { name: "Dr. Swati Jain", email: "swati@clinic.com", specialty: "Ophthalmology", fee: 550, experience: 8, qualification: "MBBS, MS (Ophthalmology)", days: [1, 3, 5], clinic: ["Jain Eye Care", "MI Road", 26.917, 75.811] },
  { name: "Dr. Amit Goyal", email: "amit@clinic.com", specialty: "General Medicine", fee: 350, experience: 10, qualification: "MBBS, MD (General Medicine)", days: [1, 2, 4, 6], clinic: ["Goyal Health Clinic", "Tilak Nagar", 26.893, 75.825] },
  { name: "Dr. Farah Ali", email: "farah@clinic.com", specialty: "Dentistry", fee: 450, experience: 6, qualification: "BDS, MDS (Orthodontics)", days: [2, 3, 5], clinic: ["Bright Smile Dental Care", "Nirman Nagar", 26.893, 75.755] },
  { name: "Dr. Gaurav Mathur", email: "gaurav@clinic.com", specialty: "ENT", fee: 500, experience: 12, qualification: "MBBS, MS (ENT)", days: [1, 4, 6], clinic: ["Mathur ENT Hospital", "Murlipura", 26.96, 75.76] },
  { name: "Dr. Shalini Verma", email: "shalini@clinic.com", specialty: "Gynecology", fee: 700, experience: 16, qualification: "MBBS, MS (Obstetrics & Gynaecology)", days: [2, 5, 6], clinic: ["Verma Maternity Home", "Jawahar Nagar", 26.892, 75.837] },
  { name: "Dr. Kunal Bhatia", email: "kunal@clinic.com", specialty: "Psychiatry", fee: 800, experience: 9, qualification: "MBBS, MD (Psychiatry)", days: [1, 3, 4], clinic: ["Calm Minds Clinic", "Kalwar Road", 26.96, 75.72] },
  { name: "Dr. Preeti Sethi", email: "preeti@clinic.com", specialty: "Gastroenterology", fee: 850, experience: 12, qualification: "MBBS, MD, DM (Gastroenterology)", days: [2, 4, 6], clinic: ["Sethi Digestive Care", "Gandhi Nagar", 26.88, 75.805] },
  { name: "Dr. Rajeev Tiwari", email: "rajeev@clinic.com", specialty: "Pulmonology", fee: 700, experience: 14, qualification: "MBBS, MD (Pulmonary Medicine)", days: [1, 3, 5], clinic: ["Tiwari Lung Care", "Shastri Nagar", 26.945, 75.8] },
  { name: "Dr. Sunil Yadav", email: "sunil@clinic.com", specialty: "Urology", fee: 750, experience: 11, qualification: "MBBS, MS, MCh (Urology)", days: [2, 3, 5], clinic: ["Yadav Kidney & Urology Clinic", "Ajmer Road", 26.899, 75.735] },
  { name: "Dr. Kritika Arora", email: "kritika@clinic.com", specialty: "Endocrinology", fee: 800, experience: 8, qualification: "MBBS, MD, DM (Endocrinology)", days: [1, 4, 6], clinic: ["Arora Hormone Clinic", "Vaishali Nagar Extension", 26.918, 75.731] },
];

/** Extra demo patients used only for the past-visit history. */
const HISTORY_PATIENTS = [
  "Aman Kapoor", "Bhavna Sharma", "Chetan Meena", "Divya Rathore", "Esha Gupta",
  "Faizan Qureshi", "Gauri Shekhawat", "Hemant Saini", "Isha Mathur",
];

const RATING_COMMENTS = [
  "Very patient and explained everything clearly.",
  "Good experience, the clinic was easy to find.",
  "Treatment helped a lot. Recommended.",
  "Doctor was on time and very friendly.",
  "",
];

/** Small deterministic random generator, so the demo data is the same on every run. */
function makeRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** Local calendar date as YYYY-MM-DD (toISOString would use UTC and could shift the day). */
function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Four 30-minute morning slots on every working day (same pattern as seed.ts). */
async function createSlots(doctorId: mongoose.Types.ObjectId, days: number[]) {
  const times = [["09:00", "09:30"], ["09:30", "10:00"], ["10:00", "10:30"], ["11:00", "11:30"]];
  for (const dayOfWeek of days) {
    for (const [startTime, endTime] of times) {
      await Slot.create({ doctor: doctorId, dayOfWeek, startTime, endTime, isActive: true });
    }
  }
}

/** Adds the directory demo data (see the file comment). Safe to run more than once. */
export async function seedClinicData(): Promise<void> {
  // 1) Clinics + pins for existing demo doctors that have none.
  for (const [email, [clinicName, address, lat, lng]] of Object.entries(CLINICS_BY_EMAIL)) {
    const user = await User.findOne({ email, role: "doctor" });
    if (!user) continue;
    await Doctor.updateOne(
      { user: user._id, location: { $exists: false } },
      { clinicName, clinicAddress: `${address}, Jaipur`, city: "Jaipur", location: toGeoPoint(lat, lng) }
    );
  }

  // 2) Extra doctors (skipped if the email already exists).
  const doctorPassword = await hashPassword("Doctor@123");
  for (const d of EXTRA_DOCTORS) {
    if (await User.exists({ email: d.email })) continue;
    const user = await User.create({ name: d.name, email: d.email, passwordHash: doctorPassword, role: "doctor", phone: "9000000020" });
    const [clinicName, address, lat, lng] = d.clinic;
    const doctor = await Doctor.create({
      user: user._id,
      specialty: d.specialty,
      consultationFee: d.fee,
      experience: d.experience,
      qualification: d.qualification,
      languages: ["English", "Hindi"],
      bio: `${d.specialty} specialist at ${clinicName}, focused on clear explanations and practical treatment plans.`,
      clinicName,
      clinicAddress: `${address}, Jaipur`,
      city: "Jaipur",
      location: toGeoPoint(lat, lng),
    });
    await createSlots(doctor._id, d.days);
  }

  // 3) Visit history + ratings - only once (skipped when any doctor rating already exists).
  if ((await DoctorRating.countDocuments()) > 0) return;

  const patientPassword = await hashPassword("Patient@123");
  const patients = [];
  for (const [i, name] of HISTORY_PATIENTS.entries()) {
    const email = `${name.split(" ")[0].toLowerCase()}.demo@example.com`;
    patients.push(
      (await User.findOne({ email })) ??
        (await User.create({ name, email, passwordHash: patientPassword, role: "patient", phone: `90000002${String(i).padStart(2, "0")}` }))
    );
  }

  const random = makeRandom(42);
  const doctors = await Doctor.find({ location: { $exists: true } }).sort({ _id: 1 });
  let invoice = 1;
  for (const doctor of doctors) {
    const slot = await Slot.findOne({ doctor: doctor._id, isActive: true, mode: { $ne: "video" } }).sort({ dayOfWeek: 1, startTime: 1 });
    if (!slot) continue;

    // Most recent PAST date on the slot's weekday (1-7 days ago); earlier visits go back one
    // week each.
    const last = new Date();
    last.setDate(last.getDate() - (((last.getDay() - slot.dayOfWeek + 7) % 7) || 7));
    const visits = 2 + Math.floor(random() * 6); // 2-7 past visits
    const visitors = [...patients].sort(() => random() - 0.5).slice(0, visits);

    for (const [week, patient] of visitors.entries()) {
      const day = new Date(last);
      day.setDate(day.getDate() - 7 * week);
      // Never create a second booking for the same doctor, slot and date (unique index).
      if (await Appointment.exists({ doctor: doctor._id, slot: slot._id, date: ymd(day) })) continue;
      const appt = await Appointment.create({
        patient: patient._id,
        doctor: doctor._id,
        slot: slot._id,
        date: ymd(day),
        status: "Completed",
        reason: "Routine consultation",
        active: true,
      });
      // Every completed visit has a bill, exactly like a real completed appointment.
      await Bill.create({
        appointment: appt._id,
        amount: doctor.consultationFee,
        status: "paid",
        invoiceNo: `INV-DEMO-H${String(invoice++).padStart(3, "0")}`,
        paidAt: day,
      });
      // About 3 out of 4 patients leave a rating, mostly 4-5 stars.
      if (random() < 0.75) {
        const r = random();
        await DoctorRating.create({
          patient: patient._id,
          doctor: doctor._id,
          appointment: appt._id,
          rating: r < 0.55 ? 5 : r < 0.85 ? 4 : 3,
          comment: RATING_COMMENTS[Math.floor(random() * RATING_COMMENTS.length)] || undefined,
        });
      }
    }
  }
}

// Allow running standalone: `npm run seed:clinics` (adds data, deletes nothing).
if (require.main === module) {
  (async () => {
    await connectDB();
    await Promise.all([Doctor.syncIndexes(), DoctorRating.syncIndexes()]);
    await seedClinicData();
    console.log("✅ Clinic directory demo data added.");
    await disconnectDB();
    await mongoose.connection.close();
    process.exit(0);
  })().catch((err) => {
    console.error("Clinic seed failed:", err);
    process.exit(1);
  });
}
