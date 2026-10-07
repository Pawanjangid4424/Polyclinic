/**
 * models/Notification.ts - the NOTIFICATIONS collection (in-app alerts).
 *
 * Created by utils/notify.ts when an appointment is requested, confirmed, completed or
 * cancelled.
 * `user` is the recipient (indexed, because each user loads only their own notifications);
 * `read` becomes true when the user opens the notification bell.
 * Each model file has three parts:
 * 1. an interface (TypeScript type of one document),
 * 2. a Mongoose SCHEMA - field types, required fields, allowed values, defaults and indexes,
 * 3. the MODEL - the object used to query the collection (User.find(), User.create() ...).
 */

import { Schema, model, Document, Types } from "mongoose";

/** "reminder" items are generated on the fly by the notifications route and are not stored. */
export type NotificationType =
  | "request"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "reminder";

export interface INotification extends Document {
  _id: Types.ObjectId;
  user: Types.ObjectId; // recipient
  type: NotificationType;
  title: string;
  message: string;
  appointment?: Types.ObjectId | null;
  read: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    appointment: { type: Schema.Types.ObjectId, ref: "Appointment", default: null },
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const Notification = model<INotification>("Notification", notificationSchema);
