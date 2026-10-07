/**
 * models/Bill.ts - the BILLS collection: consultation charges.
 *
 * A bill is created automatically when a doctor marks an appointment Completed. `appointment`
 * is unique (at most one bill per appointment) and `invoiceNo` is unique. Payment is simulated:
 * paying sets status to "paid" and records paidAt.
 * Each model file has three parts:
 * 1. an interface (TypeScript type of one document),
 * 2. a Mongoose SCHEMA - field types, required fields, allowed values, defaults and indexes,
 * 3. the MODEL - the object used to query the collection (User.find(), User.create() ...).
 */

import { Schema, model, Document, Types } from "mongoose";
import { BILL_STATUSES } from "../config/constants";

export interface IBill extends Document {
  _id: Types.ObjectId;
  appointment: Types.ObjectId;
  amount: number;
  status: "unpaid" | "paid";
  invoiceNo: string;
  paidAt?: Date | null;
  createdAt: Date;
}

const billSchema = new Schema<IBill>(
  {
    appointment: {
      type: Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      unique: true,
    },
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: BILL_STATUSES, default: "unpaid" },
    invoiceNo: { type: String, required: true, unique: true },
    paidAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Bill = model<IBill>("Bill", billSchema);
