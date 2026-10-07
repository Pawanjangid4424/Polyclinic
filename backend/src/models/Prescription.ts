/**
 * models/Prescription.ts - the PRESCRIPTIONS collection.
 *
 * Written by the treating doctor after a completed visit: clinical notes plus medicines.
 * `appointment` is unique, so each appointment has at most one prescription (editing replaces
 * it).
 * Each model file has three parts:
 * 1. an interface (TypeScript type of one document),
 * 2. a Mongoose SCHEMA - field types, required fields, allowed values, defaults and indexes,
 * 3. the MODEL - the object used to query the collection (User.find(), User.create() ...).
 */

import { Schema, model, Document, Types } from "mongoose";

export interface IPrescription extends Document {
  _id: Types.ObjectId;
  appointment: Types.ObjectId;
  notes: string;
  medicines: string;
  createdAt: Date;
}

const prescriptionSchema = new Schema<IPrescription>(
  {
    appointment: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      unique: true,
    },
    notes: { type: String, required: true },
    medicines: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Prescription = model<IPrescription>(
  "Prescription",
  prescriptionSchema
);
