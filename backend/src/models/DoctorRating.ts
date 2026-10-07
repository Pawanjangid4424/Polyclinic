/**
 * models/DoctorRating.ts - the DOCTOR RATINGS collection: stars (1-5) a patient gives a doctor
 * after a visit.
 *
 * This is different from models/Review.ts (general clinic testimonials). A doctor rating:
 * - is always linked to one COMPLETED appointment of that patient with that doctor,
 * - can be given only ONCE per appointment (`appointment` is unique),
 * so only real patients can rate, and nobody can rate the same visit twice (no fake ratings).
 */

import { Schema, model, Document, Types } from "mongoose";

export interface IDoctorRating extends Document {
  _id: Types.ObjectId;
  patient: Types.ObjectId;
  doctor: Types.ObjectId;
  appointment: Types.ObjectId;
  rating: number; // 1..5
  comment?: string;
  createdAt: Date;
}

const doctorRatingSchema = new Schema<IDoctorRating>(
  {
    patient: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Indexed because the average rating is calculated per doctor.
    doctor: { type: Schema.Types.ObjectId, ref: "Doctor", required: true, index: true },
    // unique: a second rating for the same visit fails with duplicate-key error 11000.
    appointment: { type: Schema.Types.ObjectId, ref: "Appointment", required: true, unique: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const DoctorRating = model<IDoctorRating>("DoctorRating", doctorRatingSchema);
