/**
 * models/Slot.ts - the SLOTS collection: a doctor's weekly availability.
 *
 * A slot repeats every week, e.g. dayOfWeek 1 (Monday) 09:00-09:30. One doctor has many slots.
 * Patients book a slot for a specific DATE; the appointment stores that date. Inactive slots
 * (isActive = false) cannot be booked.
 * Each model file has three parts:
 * 1. an interface (TypeScript type of one document),
 * 2. a Mongoose SCHEMA - field types, required fields, allowed values, defaults and indexes,
 * 3. the MODEL - the object used to query the collection (User.find(), User.create() ...).
 */

import { Schema, model, Document, Types } from "mongoose";

export interface ISlot extends Document {
  _id: Types.ObjectId;
  doctor: Types.ObjectId;
  dayOfWeek: number; // 0 = Sunday ... 6 = Saturday
  startTime: string; // "09:00"
  endTime: string; // "09:30"
  isActive: boolean;
  /** "clinic" = visit at the clinic, "video" = online video consultation. */
  mode: "clinic" | "video";
}

const slotSchema = new Schema<ISlot>({
  doctor: {
    type: Schema.Types.ObjectId,
    ref: "Doctor",
    required: true,
    index: true,
  },
  dayOfWeek: { type: Number, required: true, min: 0, max: 6 },
  startTime: { type: String, required: true }, // "HH:mm"
  endTime: { type: String, required: true },
  isActive: { type: Boolean, default: true },
  // Older slots have no mode saved; they are clinic visits (the default).
  mode: { type: String, enum: ["clinic", "video"], default: "clinic" },
});

export const Slot = model<ISlot>("Slot", slotSchema);
