/**
 * models/Doctor.ts - the DOCTORS collection: professional profile of a doctor.
 *
 * Relationship: one User (role "doctor") <-> one Doctor profile (`user` is unique).
 * Login details live in User; medical details (speciality, fee, qualification, photo,
 * registration details, verification document) live here. Photos and documents are stored as
 * base64 data URLs.
 * Each model file has three parts:
 * 1. an interface (TypeScript type of one document),
 * 2. a Mongoose SCHEMA - field types, required fields, allowed values, defaults and indexes,
 * 3. the MODEL - the object used to query the collection (User.find(), User.create() ...).
 */

import { Schema, model, Document, Types } from "mongoose";

export interface IDoctor extends Document {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  specialty: string;
  consultationFee: number;
  experience: number; // years of experience
  qualification?: string; // e.g. "MBBS, MD (Cardiology)"
  languages?: string[]; // languages spoken
  bio?: string;
  photo?: string;
  medicalRegistrationNumber?: string;
  medicalCouncil?: string;
  registrationYear?: number;
  verificationDocument?: string;
  verificationDocumentName?: string;
  clinicName?: string; // the doctor's own clinic / hospital
  clinicAddress?: string;
  city?: string;
  location?: GeoPoint; // map pin of the clinic (used for "nearby" search)
}

/**
 * A map position in GeoJSON format, which MongoDB's geo queries understand.
 * NOTE: GeoJSON stores [longitude, latitude] - longitude comes FIRST.
 */
export interface GeoPoint {
  type: "Point";
  coordinates: [number, number];
}

/**
 * `specialty` is indexed because patients often filter doctors by speciality. Fee defaults to
 * 500 and cannot be negative.
 */
const doctorSchema = new Schema<IDoctor>({
  user: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true,
  },
  specialty: { type: String, required: true, trim: true, index: true },
  consultationFee: { type: Number, default: 500, min: 0 },
  experience: { type: Number, default: 0, min: 0 },
  qualification: { type: String, trim: true },
  languages: { type: [String], default: [] },
  bio: { type: String, trim: true },
  photo: { type: String },
  medicalRegistrationNumber: { type: String, trim: true },
  medicalCouncil: { type: String, trim: true },
  registrationYear: { type: Number, min: 1900, max: 2100 },
  verificationDocument: { type: String },
  verificationDocumentName: { type: String, trim: true },
  clinicName: { type: String, trim: true },
  clinicAddress: { type: String, trim: true },
  city: { type: String, trim: true, index: true },
  // `default: undefined` keeps doctors without a pin free of an empty location object, which
  // the geo index would reject.
  location: {
    type: {
      type: String,
      enum: ["Point"],
    },
    coordinates: { type: [Number], default: undefined },
  },
});

// GEO INDEX: a "2dsphere" index lets MongoDB find doctors near a point and sort them by
// distance ($geoNear). Doctors without a location are simply skipped by this index.
doctorSchema.index({ location: "2dsphere" });

export const Doctor = model<IDoctor>("Doctor", doctorSchema);
