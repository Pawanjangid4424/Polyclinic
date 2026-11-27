/**
 * routes/video.routes.ts - VIDEO CONSULTATION API (mounted at /api/video).
 *
 *   GET  /:appointmentId          call details: who is who, when the call opens/closes,
 *                                 whether it can be joined now, and the ICE (network) servers
 *   POST /:appointmentId/signal   passes one connection message to the other participant
 *
 * HOW THE CALL WORKS (WebRTC):
 * The video and audio travel DIRECTLY between the doctor's and the patient's browsers
 * (peer-to-peer, encrypted by WebRTC) - they never pass through this server and are never
 * recorded. Before two browsers can connect, they must exchange a few small messages
 * ("signaling"): an OFFER, an ANSWER and network addresses (ICE candidates). This route is that
 * messenger: a browser POSTs a message here, and the server forwards it to the other person's
 * open Server-Sent Events stream (utils/realtime.ts -> sendSignal).
 *
 * Who may join: only the appointment's own patient and own doctor, only for a VIDEO
 * appointment that is CONFIRMED, and only from 10 minutes before the slot starts until 30
 * minutes after it ends (the doctor may run a little late).
 */

import { Router } from "express";
import { z } from "zod";
import { Appointment } from "../models/Appointment";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { authenticate } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { sendSignal } from "../utils/realtime";
import { env } from "../config/env";

const router = Router();

/** The call opens this many minutes before the slot starts... */
const OPEN_BEFORE_MINUTES = 10;
/** ...and stays open this many minutes after the slot ends. */
const CLOSE_AFTER_MINUTES = 30;

/**
 * Network helpers for WebRTC. STUN tells a browser its public address (free Google servers).
 * TURN relays the video when a direct connection is blocked (optional, from .env). TURN_URL may
 * list several comma-separated URLs (e.g. UDP, TCP and TLS variants from the TURN provider).
 */
function iceServers() {
  const servers: { urls: string | string[]; username?: string; credential?: string }[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];
  const turnUrls = env.TURN_URL.split(",").map((u) => u.trim()).filter(Boolean);
  if (turnUrls.length) {
    servers.push({ urls: turnUrls, username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL });
  }
  return servers;
}

/** "2026-10-08" + "09:30" -> Date in the server's local time. */
function at(date: string, time: string): Date {
  return new Date(`${date}T${time}:00`);
}

/**
 * Loads the appointment and checks that the logged-in user is its patient or its doctor.
 * Returns the call details used by both endpoints.
 */
async function loadCall(appointmentId: string, userId: string) {
  if (!/^[a-f\d]{24}$/i.test(appointmentId)) throw new ApiError(404, "Consultation not found");
  const appt = await Appointment.findById(appointmentId)
    .populate("slot")
    .populate("patient", "name")
    .populate({ path: "doctor", select: "specialty photo user", populate: { path: "user", select: "name" } });
  if (!appt) throw new ApiError(404, "Consultation not found");

  const patient = appt.patient as unknown as { _id: string; name: string };
  const doctor = appt.doctor as unknown as { _id: string; specialty: string; photo?: string; user: { _id: string; name: string } };
  const slot = appt.slot as unknown as { startTime: string; endTime: string } | null;

  const isPatient = String(patient?._id) === userId;
  const isDoctor = String(doctor?.user?._id) === userId;
  // Same message as "not found", so other people's appointment ids reveal nothing.
  if (!isPatient && !isDoctor) throw new ApiError(404, "Consultation not found");
  if (appt.mode !== "video") throw new ApiError(400, "This appointment is a clinic visit, not a video consultation");
  if (!slot) throw new ApiError(400, "The time slot of this appointment no longer exists");

  const opensAt = new Date(at(appt.date, slot.startTime).getTime() - OPEN_BEFORE_MINUTES * 60000);
  const closesAt = new Date(at(appt.date, slot.endTime).getTime() + CLOSE_AFTER_MINUTES * 60000);
  const now = Date.now();
  const inWindow = now >= opensAt.getTime() && now <= closesAt.getTime();

  return {
    appt,
    role: isDoctor ? ("doctor" as const) : ("patient" as const),
    // The user id of the OTHER participant - signals are forwarded to them.
    peerUserId: isDoctor ? String(patient._id) : String(doctor.user._id),
    details: {
      appointmentId: String(appt._id),
      role: isDoctor ? "doctor" : "patient",
      status: appt.status,
      date: appt.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      opensAt: opensAt.toISOString(),
      closesAt: closesAt.toISOString(),
      canJoin: appt.status === "Confirmed" && inWindow,
      doctor: { name: doctor.user.name, specialty: doctor.specialty, photo: doctor.photo, id: String(doctor._id) },
      patient: { name: patient.name },
      reason: appt.reason,
      iceServers: iceServers(),
    },
  };
}

// GET /api/video/:appointmentId
router.get(
  "/:appointmentId",
  authenticate,
  asyncHandler(async (req, res) => {
    const call = await loadCall(req.params.appointmentId, req.user!.id);
    res.json(call.details);
  })
);

/**
 * One signaling message:
 *   hello  - "I opened the lobby - are you already in the call?" (answered with ready)
 *   ready  - "I am in the call" (data.reply = true when answering someone else's ready)
 *   offer / answer - WebRTC session descriptions (SDP text)
 *   ice    - one network candidate
 *   media  - my mic / camera / screen-share state, so the other side can show icons
 *   leave  - "I left the call"
 *   chat   - a chat message (text and/or a photo) for the other person
 */
/**
 * chat - one chat message during the call: text and/or one photo (resized in the browser).
 *        Like the video, chat is only passed on to the other person and never stored.
 */
const chatSchema = z
  .object({
    id: z.string().min(1).max(64),
    text: z.string().trim().max(2000).optional(),
    image: z
      .string()
      .max(1_500_000, "Photo is too large")
      .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, "Only JPEG, PNG or WebP photos can be sent")
      .optional(),
  })
  .strict()
  .refine((m) => !!m.text || !!m.image, "Message is empty");

const signalSchema = z
  .object({
    type: z.enum(["hello", "ready", "offer", "answer", "ice", "media", "leave", "chat"]),
    data: z.unknown().optional(),
  })
  .superRefine((body, ctx) => {
    if (body.type !== "chat") return;
    const check = chatSchema.safeParse(body.data);
    if (!check.success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["data"], message: check.error.issues[0]?.message ?? "Invalid message" });
    }
  });

// POST /api/video/:appointmentId/signal
router.post(
  "/:appointmentId/signal",
  authenticate,
  validateBody(signalSchema),
  asyncHandler(async (req, res) => {
    const call = await loadCall(req.params.appointmentId, req.user!.id);
    // Leaving is always allowed; everything else only while the call is open.
    if (req.body.type !== "leave" && !call.details.canJoin) {
      throw new ApiError(403, "This video consultation is not open right now");
    }
    sendSignal(call.peerUserId, {
      appointmentId: call.details.appointmentId,
      from: call.role,
      fromName: call.role === "doctor" ? call.details.doctor.name : call.details.patient.name,
      type: req.body.type,
      data: req.body.data ?? null,
    });
    res.json({ ok: true });
  })
);

export default router;
