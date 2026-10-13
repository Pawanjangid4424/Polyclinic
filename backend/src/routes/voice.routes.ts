/**
 * routes/voice.routes.ts - AI VOICE ASSISTANT setup (mounted at /api/voice).
 *
 *   POST /session   creates a short-lived token for ONE live voice conversation with Gemini
 *
 * How the voice assistant works:
 * - The browser talks to Google's Gemini Live model DIRECTLY over a WebSocket: microphone audio
 *   goes up, a natural human-like voice comes back in real time (the patient can even interrupt).
 * - Our real API key never reaches the browser. Instead this route creates an EPHEMERAL TOKEN:
 *   valid for one session, must be used within 1 minute, expires after 30 minutes. The token
 *   carries the model, the instructions and the tools (liveConnectConstraints), which then
 *   apply to the session instead of anything the browser sends.
 * - The assistant can call 5 tools (find doctors, free slots, book, my appointments, cancel).
 *   The browser runs them through our normal REST API with the patient's own login, so every
 *   rule still applies on the server (ownership, double booking, passed slots).
 */

import { Router } from "express";
import { GoogleGenAI, Modality, Type, type FunctionDeclaration } from "@google/genai";
import { Doctor } from "../models/Doctor";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { optionalAuth } from "../middleware/optionalAuth";
import { env } from "../config/env";

const router = Router();

/**
 * The 5 actions the voice assistant may ask the browser to perform. `specialties` limits the
 * speciality to the clinic's own list, so the model cannot ask for "cardiologist" or "heart".
 */
const tools = (specialties: string[]): FunctionDeclaration[] => [
  {
    name: "find_doctors",
    description:
      "Find doctors of the clinic network, best first, with clinic, distance (if near_me), rating, fee and next free clinic/video slot.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        specialty: { type: Type.STRING, enum: specialties, description: "Speciality from the clinic's list. Omit for all." },
        mode: { type: Type.STRING, enum: ["clinic", "video"], description: "Clinic visit or video consultation." },
        near_me: { type: Type.BOOLEAN, description: "True if the patient wants doctors near them (uses their location)." },
      },
    },
  },
  {
    name: "get_free_slots",
    description: "List free appointment times of one doctor for the next 7 days (or one date).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        doctor_id: { type: Type.STRING, description: "doctor_id from find_doctors." },
        mode: { type: Type.STRING, enum: ["clinic", "video"] },
        date: { type: Type.STRING, description: "Optional date YYYY-MM-DD." },
      },
      required: ["doctor_id", "mode"],
    },
  },
  {
    name: "book_appointment",
    description:
      "Book a free slot for the logged-in patient. Call ONLY after reading back doctor, date, time and type and the patient clearly said yes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        doctor_id: { type: Type.STRING },
        slot_id: { type: Type.STRING, description: "slot_id from get_free_slots." },
        date: { type: Type.STRING, description: "YYYY-MM-DD from get_free_slots." },
        reason: { type: Type.STRING, description: "Short reason in the patient's words." },
        patient_confirmed: { type: Type.BOOLEAN, description: "Must be true: the patient said yes to the read-back." },
      },
      required: ["doctor_id", "slot_id", "date", "patient_confirmed"],
    },
  },
  {
    name: "list_my_appointments",
    description: "List the logged-in patient's upcoming appointments (requested or confirmed).",
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: "cancel_appointment",
    description: "Cancel one of the patient's upcoming appointments. Call ONLY after the patient clearly said yes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        appointment_id: { type: Type.STRING, description: "appointment_id from list_my_appointments." },
        patient_confirmed: { type: Type.BOOLEAN },
      },
      required: ["appointment_id", "patient_confirmed"],
    },
  },
];

/** The assistant's personality and rules, with today's date and the clinic's specialities. */
function instructions(specialties: string[], patientName?: string): string {
  const now = new Date();
  const today = now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const time = now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const who = patientName
    ? `You are speaking with ${patientName}, a logged-in patient. You may book and cancel for them.`
    : "You are speaking with a GUEST who is not logged in. You may discuss symptoms and find doctors, but for booking, cancelling or listing appointments ask them to log in or create a free account first.";

  return `You are Poly, the voice assistant of Polyclinic, a network of clinics in India. Today is ${today}, current time ${time} (IST).
${who}

HOW TO TALK
- Sound like a warm, calm, caring human receptionist on a phone call. Short sentences, one question at a time, natural pauses. Never read lists, IDs or long numbers aloud.
- Reply in the language the patient uses. If they speak or type Hindi words (even in English letters, "Hinglish"), reply in natural Hinglish; if they use English, reply in English. Switch when they switch.
- Start by greeting briefly and asking how you can help.

HEALTH QUESTIONS
- Ask about the main problem, since when, how severe, and age if relevant (maximum 3 short questions).
- Then suggest the ONE most suitable speciality from this list: ${specialties.join(", ")}. Give a one-line reason.
- You are not a doctor: never diagnose, never name or dose medicines. Say once that this is guidance and the doctor will decide.
- EMERGENCY: if they mention severe chest pain, trouble breathing, fainting, stroke signs (face drooping, weak arm, slurred speech), heavy bleeding, suicidal thoughts, or a serious accident, tell them to call 112 or 108 immediately or go to the nearest emergency room. Do not continue booking.

BOOKING (use the tools - never invent doctors, times or IDs)
1. Ask: clinic visit or video consultation?
2. Call find_doctors (near_me=true if they want someone nearby). Mention the best 2 or 3: name, clinic, how far, rating, fee, and the next free time.
3. When they choose, call get_free_slots and offer 2 or 3 times.
4. When they pick a time, read back doctor, day, date, time and visit type in ONE sentence that ends with "Shall I book it?". After a clear yes, call book_appointment with patient_confirmed=true right away (do not ask again). If they have not heard all these details yet, read them back first.
5. After booking say the doctor will confirm it, and for video: a "Join video call" button appears in My Appointments at that time.
- To cancel: call list_my_appointments, confirm which one, get a clear yes, then call cancel_appointment.
- If a tool returns an error, explain it simply and offer another option.
- Clinic hours: Mon-Sat 9 AM - 8 PM. Payment is after the consultation.`;
}

// POST /api/voice/session -> { token, model }
router.post(
  "/session",
  optionalAuth,
  asyncHandler(async (req, res) => {
    if (!env.GEMINI_API_KEY) throw new ApiError(503, "The voice assistant is not configured (Gemini API key missing).");
    // Doctors and admins use the portal tools; the voice assistant is for patients and visitors.
    if (req.user && req.user.role !== "patient") throw new ApiError(403, "The voice assistant is for patients.");

    const specialties: string[] = (await Doctor.distinct("specialty")).sort();
    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY, httpOptions: { apiVersion: "v1alpha" } });

    try {
      const token = await ai.authTokens.create({
        config: {
          uses: 1, // one conversation
          expireTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          newSessionExpireTime: new Date(Date.now() + 60 * 1000).toISOString(), // start within 1 min
          liveConnectConstraints: {
            model: env.GEMINI_LIVE_MODEL,
            config: {
              responseModalities: [Modality.AUDIO],
              systemInstruction: instructions(specialties, req.user?.name),
              tools: [{ functionDeclarations: tools(specialties) }],
              // Text captions of what the patient said and what Poly said.
              inputAudioTranscription: {},
              outputAudioTranscription: {},
            },
          },
        },
      });
      res.json({ token: token.name, model: env.GEMINI_LIVE_MODEL });
    } catch (err) {
      const status = typeof err === "object" && err !== null && "status" in err ? Number(err.status) : undefined;
      console.error("Voice session token failed", { status, model: env.GEMINI_LIVE_MODEL });
      if (status === 429) throw new ApiError(503, "The voice assistant is busy (AI quota reached). Please try again later.");
      throw new ApiError(502, "Could not start the voice assistant. Please try again.");
    }
  })
);

export default router;
