/**
 * models/Announcement.ts - the ANNOUNCEMENTS collection: clinic notices posted by the admin
 * and shown to every logged-in user. `postedBy` references the admin's User document.
 * Each model file has three parts:
 * 1. an interface (TypeScript type of one document),
 * 2. a Mongoose SCHEMA - field types, required fields, allowed values, defaults and indexes,
 * 3. the MODEL - the object used to query the collection (User.find(), User.create() ...).
 */

import { Schema, model, Document, Types } from "mongoose";

export interface IAnnouncement extends Document {
  _id: Types.ObjectId;
  title: string;
  message: string;
  postedBy: Types.ObjectId;
  createdAt: Date;
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    postedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Announcement = model<IAnnouncement>(
  "Announcement",
  announcementSchema
);
