/**
 * utils/notify.ts - creates IN-APP NOTIFICATIONS (e.g. "Appointment confirmed").
 *
 * Called by the appointment routes after every status change. It saves the notification in
 * MongoDB and immediately pushes a live "notifications" event to the recipient (see
 * utils/realtime.ts), so their notification bell updates without refreshing.
 */

import { Types } from "mongoose";
import { Notification, NotificationType } from "../models/Notification";
import { publish } from "./realtime";

/** What a notification contains; `appointment` links it to the related appointment. */
interface NotifyData {
  type: NotificationType;
  title: string;
  message: string;
  appointment?: Types.ObjectId | string | null;
}

/** Creates a notification for a recipient. Never throws into the request flow. */
export async function notify(
  userId: Types.ObjectId | string,
  data: NotifyData
): Promise<void> {
  try {
    await Notification.create({
      user: userId,
      type: data.type,
      title: data.title,
      message: data.message,
      appointment: data.appointment ?? null,
    });
    publish(["notifications"], { users: [userId] });
  } catch (err) {
    console.error("Failed to create notification:", err);
  }
}
