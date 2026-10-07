/**
 * routes/ai.routes.ts - ARTIFICIAL INTELLIGENCE API (mounted at /api/ai), powered by Google
 * Gemini.
 *
 *   POST /symptom-check       AI Symptom Checker: symptoms -> speciality, conditions, urgency,
 *                             advice + matching doctors from OUR database   (no login needed)
 *   POST /chat                "Poly" chatbot; answers depend on the user's role (login
 * optional)
 *   POST /dashboard-insights  summary + recommendations from clinic statistics (admin only)
 *   POST /wellness-tip        one short daily health tip (patient home page)
 *
 * Design and safety decisions:
 * - Only the backend talks to Gemini, so the API key (GEMINI_API_KEY) never reaches the
 *   browser.
 * - A strict rate limit (30 requests / 10 min per IP, see app.ts) protects the paid AI quota.
 * - Prompts tell the model never to give a definitive diagnosis; results include a disclaimer.
 * - The model's answer is never trusted blindly: JSON answers are parsed and checked, unknown
 *   specialities are mapped to General Medicine, and failures return friendly errors or
 * fallbacks.
 * - The dashboard insights send only aggregate numbers - no personal patient data.
 */

import { Router } from "express";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { Doctor } from "../models/Doctor";
import { Appointment } from "../models/Appointment";
import { Bill } from "../models/Bill";
import { User } from "../models/User";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { validateBody } from "../middleware/validate";
import { authenticate, authorize } from "../middleware/auth";
import { optionalAuth } from "../middleware/optionalAuth";
import { env } from "../config/env";
import { listDoctors } from "../utils/doctorDirectory";

const router = Router();

/** The specialities the AI may choose from; must match the clinic's doctors' specialities. */
const KNOWN_SPECIALTIES = [
  "Cardiology",
  "Dermatology",
  "Orthopedics",
  "Pediatrics",
  "Neurology",
  "Ophthalmology",
  "General Medicine",
  "Dentistry",
  "ENT",
  "Gynecology",
  "Psychiatry",
  "Gastroenterology",
  "Pulmonology",
  "Urology",
  "Endocrinology",
];

/** Request body for the symptom checker: 3 to 2000 characters of symptom text. */
const symptomSchema = z.object({
  symptoms: z.string().min(3).max(2000),
});

/** The structured answer we ask Gemini to return for a symptom check. */
interface Triage {
  specialty: string;
  possibleConditions: string[];
  urgency: "low" | "medium" | "high";
  advice: string;
}

/** One chat message in a conversation (system = instructions, user, assistant). */
interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/** Calls the configured LLM (non-streaming) with a message array. */
async function callLLMMessages(messages: LLMMessage[]): Promise<string> {
  if (!env.GEMINI_API_KEY) {
    throw new ApiError(503, "Gemini API key is not configured");
  }
  
  // Gemini expects system instructions separately from the conversation, and calls the
  // assistant role "model" - so the messages are converted below. The request times out after
  // 30 seconds.
  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  let systemInstruction = "";
  const geminiContents = [];
  
  for (const m of messages) {
    if (m.role === "system") {
      systemInstruction = (systemInstruction ? systemInstruction + "\n" : "") + m.content;
    } else {
      geminiContents.push({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }]
      });
    }
  }

  try {
    const response = await ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: geminiContents,
        config: { systemInstruction: systemInstruction || undefined, httpOptions: { timeout: 30000 } }
    });
    return response.text ?? "";
  } catch (err) {
    // Log only the status/model, never provider payloads or credentials.
    // Translate provider errors into clear messages: 429 = quota/rate limit reached,
    // 400/401/403 = key or access problem, 404 = model name not available. Provider details and
    // keys are never logged or returned.
    const status = typeof err === "object" && err !== null && "status" in err
      ? Number(err.status) : undefined;
    console.error("Gemini request failed", { status, model: env.GEMINI_MODEL });
    if (status === 429) {
      throw new ApiError(503, "The AI service quota or rate limit has been reached. Please try later; the clinic administrator may need to check Gemini quota and billing.");
    }
    if (status === 400 || status === 401 || status === 403) {
      throw new ApiError(503, "The AI service rejected the request. Please ask the clinic administrator to check the Gemini API key and access settings.");
    }
    if (status === 404) {
      throw new ApiError(503, "The configured AI model is unavailable. Please ask the clinic administrator to update GEMINI_MODEL.");
    }
    throw new ApiError(502, "Could not reach the AI service. Please try again.");
  }
}

/** Convenience for a single-prompt call. */
async function callLLM(prompt: string): Promise<string> {
  return callLLMMessages([{ role: "user", content: prompt }]);
}

/** Extracts a JSON object from a model response that may be wrapped in prose/markdown. */
function parseTriage(text: string): Triage | null {
  let raw = text.trim();
  // strip ```json ... ``` fences if present
  raw = raw.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  try {
    const obj = JSON.parse(raw.slice(start, end + 1));
    return {
      specialty: String(obj.specialty ?? ""),
      possibleConditions: Array.isArray(obj.possibleConditions)
        ? obj.possibleConditions.map((c: unknown) => String(c)).slice(0, 4)
        : [],
      urgency: ["low", "medium", "high"].includes(obj.urgency) ? obj.urgency : "medium",
      advice: String(obj.advice ?? ""),
    };
  } catch {
    return null;
  }
}

// POST /api/ai/symptom-check  (public — usable on the landing page and portal)
router.post(
  "/symptom-check",
  validateBody(symptomSchema),
  asyncHandler(async (req, res) => {
    const { symptoms } = req.body as { symptoms: string };

    // PROMPT ENGINEERING: the prompt lists the allowed specialities, demands ONLY a JSON object
    // with fixed keys, and forbids a definitive diagnosis. This makes the answer
    // machine-readable and safer.
    const prompt = `You are a careful medical triage assistant for a clinic. The clinic has these specialties: ${KNOWN_SPECIALTIES.join(
      ", "
    )}. Given the patient's symptoms, respond with ONLY a valid minified JSON object (no markdown, no commentary) using exactly these keys: "specialty" (choose the single best match from the list), "possibleConditions" (array of 2-3 short layperson condition names), "urgency" (one of "low", "medium", "high"), "advice" (one short, reassuring sentence; never a definitive diagnosis). Patient symptoms: "${symptoms}".`;

    const text = await callLLM(prompt);
    const triage = parseTriage(text);

    if (!triage) {
      throw new ApiError(502, "The AI returned an unexpected response. Please rephrase your symptoms.");
    }

    // Normalise the specialty to one we actually offer.
    let specialty =
      KNOWN_SPECIALTIES.find(
        (s) => s.toLowerCase() === triage.specialty.toLowerCase()
      ) ?? "General Medicine";

    // Find matching doctors; fall back to General Medicine, then any.
    // Link AI to real data: fetch doctors of the suggested speciality. If none exist, fall back
    // to General Medicine, then to any 3 doctors, so the patient always gets someone to book.
    let doctors = await Doctor.find({ specialty })
      .populate("user", "name")
      .select("specialty experience consultationFee qualification photo user")
      .lean();

    if (doctors.length === 0 && specialty !== "General Medicine") {
      const fallback = await Doctor.find({ specialty: "General Medicine" })
        .populate("user", "name")
        .lean();
      if (fallback.length) {
        doctors = fallback;
      }
    }
    if (doctors.length === 0) {
      doctors = await Doctor.find().populate("user", "name").limit(3).lean();
      if (doctors.length) specialty = doctors[0].specialty;
    }

    // Add clinic, rating, patients treated and next free slot to each suggested doctor
    // (utils/doctorDirectory.ts). The AI chose only the speciality; this ranking (top rated
    // first) is done by our own rules.
    const rankedDoctors = await listDoctors({ ids: doctors.map((d) => d._id), sort: "rating" });

    res.json({
      specialty,
      possibleConditions: triage.possibleConditions,
      urgency: triage.urgency,
      advice: triage.advice,
      disclaimer:
        "This is an AI-generated suggestion for guidance only and is not a medical diagnosis. Please consult a qualified doctor.",
      doctors: rankedDoctors,
    });
  })
);

// ---------------------------------------------------------------------------
/**
 * optionalAuth: guests can chat too; when a valid token is present the bot knows the user's
 * role and name. The answer is plain text, which the frontend escapes before displaying.
 */
// POST /api/ai/chat  -> role-aware assistant (works for guests and all roles)
// ---------------------------------------------------------------------------
/** Chat request: the recent conversation (1-20 messages, each up to 2000 characters). */
const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(2000),
      })
    )
    .min(1)
    .max(20),
});

/**
 * Fixed clinic information given to the chatbot so it answers questions about timings, contact
 * and processes correctly instead of inventing them.
 */
const CLINIC_FACTS = `Clinic: Polyclinic, a modern multi-specialty clinic. Hours: Mon-Sat 9:00 AM - 8:00 PM. Phone: +91 98765 43210. Email: care@polyclinic.com. Address: 123 Health Avenue, MG Road, Bengaluru. Booking is online: choose a doctor and an available slot. Payment is after the consultation (bill generated when the doctor completes the visit). Patients can cancel from 'My Appointments'. Digital prescriptions are provided after visits. There is also an AI Symptom Checker that suggests the right specialty.`;

/**
 * Builds the chatbot's instructions: personality and safety rules + clinic facts + live list of
 * doctors/specialities + role-specific guidance (guest, patient, doctor, admin).
 */
function systemPromptFor(role: string, name: string | undefined, context: string): string {
  const base = `You are "Poly", the friendly virtual assistant for Polyclinic. Be concise, warm and helpful. Use short paragraphs or bullet points. Never give a definitive medical diagnosis — for medical concerns, suggest the AI Symptom Checker or booking a doctor. ${CLINIC_FACTS} ${context}`;

  switch (role) {
    case "patient":
      return `${base}\nThe user is a logged-in PATIENT named ${name}. Help them: book/cancel appointments, understand bills & payments, view prescriptions, use the Symptom Checker, and navigate their portal (tabs: Book Appointment, Symptom Checker, My Appointments, Bills, Patient Corner, Notices).`;
    case "doctor":
      return `${base}\nThe user is a logged-in DOCTOR (${name}). Help them manage their work: confirming/completing/cancelling appointments, adding availability slots, writing prescriptions, and reading notices. Do not help with patient-only billing actions.`;
    case "admin":
      return `${base}\nThe user is a logged-in ADMIN (${name}). Help them with the admin console: the analytics dashboard, adding/removing doctors, viewing all appointments, and posting announcements.`;
    default:
      return `${base}\nThe user is a GUEST visitor on the public website. Encourage them to explore specialities, find a doctor, try the Symptom Checker, and create a free patient account to book. Answer questions about services, timings, location and how booking works.`;
  }
}

router.post(
  "/chat",
  optionalAuth,
  validateBody(chatSchema),
  asyncHandler(async (req, res) => {
    const role = req.user?.role ?? "guest";
    const name = req.user?.name;

    // Light, live context so the bot can answer "which doctors/specialities".
    const specialties = await Doctor.distinct("specialty");
    const docs = await Doctor.find().populate("user", "name").limit(12).lean();
    const docList = docs
      .map((d) => `${(d.user as { name?: string })?.name} (${d.specialty})`)
      .join(", ");
    const context = `Specialities offered: ${specialties.join(", ")}. Doctors: ${docList}.`;

    const messages = [
      { role: "system" as const, content: systemPromptFor(role, name, context) },
      ...(req.body.messages as { role: "user" | "assistant"; content: string }[]),
    ];

    const reply = await callLLMMessages(messages);
    res.json({ reply: reply.trim() || "Sorry, I couldn't generate a reply. Please try again." });
  })
);

// ---------------------------------------------------------------------------
// POST /api/ai/dashboard-insights -> AI-written, data-driven admin insights
// ---------------------------------------------------------------------------
/** Weekday names used to find the busiest day. */
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

router.post(
  "/dashboard-insights",
  authenticate,
  authorize("admin"),
  asyncHandler(async (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);

    const [appts, bills, doctors, patientCount] = await Promise.all([
      Appointment.find().lean(),
      Bill.find().lean(),
      Doctor.find().lean(),
      User.countDocuments({ role: "patient" }),
    ]);

    // Status breakdown
    const status: Record<string, number> = { Requested: 0, Confirmed: 0, Completed: 0, Cancelled: 0 };
    appts.forEach((a) => { status[a.status] = (status[a.status] ?? 0) + 1; });

    // Appointments per weekday (find the busiest day)
    const byWeekday: Record<string, number> = {};
    appts.forEach((a) => {
      const d = WEEKDAYS[new Date(`${a.date}T00:00:00`).getDay()];
      byWeekday[d] = (byWeekday[d] ?? 0) + 1;
    });
    const busiestDay = Object.entries(byWeekday).sort((x, y) => y[1] - x[1])[0]?.[0] ?? "N/A";

    // Top specialties by demand
    const specCount: Record<string, number> = {};
    const docSpec = new Map(doctors.map((d) => [String(d._id), d.specialty]));
    appts.forEach((a) => {
      const sp = docSpec.get(String(a.doctor));
      if (sp) specCount[sp] = (specCount[sp] ?? 0) + 1;
    });
    const topSpecialties = Object.entries(specCount)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 3)
      .map(([specialty, count]) => ({ specialty, count }));

    // Revenue
    const revenue = bills.filter((b) => b.status === "paid").reduce((s, b) => s + b.amount, 0);
    const pending = bills.filter((b) => b.status === "unpaid").reduce((s, b) => s + b.amount, 0);

    // Today's load
    const appointmentsToday = appts.filter((a) => a.date === today && a.status !== "Cancelled").length;

    const totalDecided = status.Completed + status.Cancelled;
    const cancellationRate = totalDecided ? Math.round((status.Cancelled / totalDecided) * 100) : 0;

    // PRIVACY: only these aggregate numbers are sent to Gemini - no names, phones or medical
    // details.
    const metrics = {
      totalPatients: patientCount,
      totalDoctors: doctors.length,
      totalAppointments: appts.length,
      appointmentsToday,
      statusBreakdown: status,
      busiestDay,
      appointmentsByWeekday: byWeekday,
      topSpecialties,
      revenueCollected: revenue,
      pendingDues: pending,
      cancellationRatePercent: cancellationRate,
    };

    const prompt = `You are a senior clinic operations analyst. Based on the following metrics for a multi-specialty clinic, respond with ONLY a valid minified JSON object (no markdown) with keys: "summary" (a 2-3 sentence data-driven narrative highlighting the most important trends, citing specific numbers) and "recommendations" (array of 2-4 short, concrete, actionable operational recommendations). Reference real numbers from the data. Metrics: ${JSON.stringify(metrics)}.`;

    let parsed: { summary: string; recommendations: string[] } | null = null;
    try {
      const text = await callLLM(prompt);
      const raw = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
      const start = raw.indexOf("{");
      const end = raw.lastIndexOf("}");
      if (start !== -1 && end !== -1) {
        const obj = JSON.parse(raw.slice(start, end + 1));
        parsed = {
          summary: String(obj.summary ?? ""),
          recommendations: Array.isArray(obj.recommendations)
            ? obj.recommendations.map((r: unknown) => String(r)).slice(0, 4)
            : [],
        };
      }
    } catch {
      parsed = null;
    }

    if (!parsed || !parsed.summary) {
      // Graceful fallback so the dashboard never breaks.
      parsed = {
        summary: `You have ${metrics.totalAppointments} appointments across ${metrics.totalDoctors} doctors, with ${metrics.statusBreakdown.Completed} completed and ${metrics.appointmentsToday} scheduled today. ${busiestDay} is your busiest day. Collected revenue is ₹${revenue} with ₹${pending} pending.`,
        recommendations: [
          pending > 0 ? `Follow up on ₹${pending} in pending dues.` : "Keep collections on track.",
          topSpecialties[0] ? `${topSpecialties[0].specialty} is in highest demand — ensure adequate slots.` : "Monitor specialty demand.",
          cancellationRate > 20 ? `Cancellation rate is ${cancellationRate}% — consider reminders.` : "Cancellation rate is healthy.",
        ],
      };
    }

    res.json({ ...parsed, metrics, generatedAt: new Date().toISOString() });
  })
);

/** If Gemini fails, a fixed tip is returned, so the patient home page never shows an error. */
// POST /api/ai/wellness-tip -> one short, friendly wellness tip (for patient home)
router.post(
  "/wellness-tip",
  optionalAuth,
  asyncHandler(async (_req, res) => {
    try {
      const tip = await callLLM(
        "Give ONE short, friendly, general wellness or healthy-habit tip in under 18 words. No medical diagnosis, no preamble, just the tip."
      );
      res.json({ tip: tip.trim().replace(/^["']|["']$/g, "") });
    } catch {
      res.json({ tip: "Drink a glass of water and take a short walk — small habits add up!" });
    }
  })
);

export default router;
