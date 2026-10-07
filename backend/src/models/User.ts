/**
 * models/User.ts - the USERS collection: one account per person (admin, doctor or patient).
 *
 * Doctors additionally have a Doctor profile (models/Doctor.ts) that points to their User.
 * Each model file has three parts:
 * 1. an interface (TypeScript type of one document),
 * 2. a Mongoose SCHEMA - field types, required fields, allowed values, defaults and indexes,
 * 3. the MODEL - the object used to query the collection (User.find(), User.create() ...).
 */

import { Schema, model, Document, Types } from "mongoose";
import { ROLES } from "../config/constants";

/** Shape of a user document. Only the bcrypt hash of the password is stored, never the password. */
export interface IUser extends Document {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: "admin" | "doctor" | "patient";
  phone?: string;
  age?: number;
  gender?: "male" | "female" | "other";
  createdAt: Date;
}

/**
 * Schema rules: email is unique (no two accounts with the same email) and stored in lower case;
 * role is limited to the three roles and indexed for fast filtering; age 0-120. `timestamps`
 * adds createdAt automatically.
 */
const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: "patient", index: true },
    phone: { type: String, trim: true },
    age: { type: Number, min: 0, max: 120 },
    gender: { type: String, enum: ["male", "female", "other"] },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Never leak the password hash in JSON responses.
userSchema.set("toJSON", {
  transform(_doc, ret) {
    delete (ret as unknown as Record<string, unknown>).passwordHash;
    return ret;
  },
});

export const User = model<IUser>("User", userSchema);
