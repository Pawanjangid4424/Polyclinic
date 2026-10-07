/**
 * models/Review.ts - the REVIEWS collection: patient testimonials (rating 1-5 + comment).
 *
 * `patient` links to the author's account; it is optional so the seeded demo testimonials can
 * exist without an account. The display name is copied from the account when a review is
 * posted.
 * Each model file has three parts:
 * 1. an interface (TypeScript type of one document),
 * 2. a Mongoose SCHEMA - field types, required fields, allowed values, defaults and indexes,
 * 3. the MODEL - the object used to query the collection (User.find(), User.create() ...).
 */

import { Schema, model, Document, Types } from "mongoose";

export interface IReview extends Document {
  _id: Types.ObjectId;
  patient?: Types.ObjectId | null;
  name: string; // display name
  rating: number; // 1..5
  comment: string;
  treatmentFor?: string; // e.g. "Cardiology consultation"
  createdAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    patient: { type: Schema.Types.ObjectId, ref: "User", default: null },
    name: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true },
    treatmentFor: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Review = model<IReview>("Review", reviewSchema);
