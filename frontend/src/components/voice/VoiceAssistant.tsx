/**
 * components/voice/VoiceAssistant.tsx - "Talk to Poly": the AI VOICE ASSISTANT.
 *
 * The Poly mascot button (with a small microphone badge) floats just above the chat button. It opens a panel where the
 * patient talks naturally (Hindi, English or Hinglish) with a human-sounding AI voice that can:
 * - ask about symptoms and suggest the right speciality (guidance only, never a diagnosis),
 * - find doctors (nearby if the patient allows location) and their free times,
 * - book a clinic visit or a video consultation after the patient says "yes",
 * - read out and cancel upcoming appointments.
 * The panel shows live captions of both sides and cards for what the assistant found, and the
 * patient can also type, mute the microphone or end the call.
 *
 * Shown to patients in the portal and to visitors on the landing page. A visitor who wants to
 * book logs in (or signs up) right inside the panel, the call keeps running, and Poly then
 * continues the booking. Hidden for doctors and admins.
 */

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Mic,
  MicOff,
  PhoneOff,
  X,
  Send,
  Loader2,
  Star,
  MapPin,
  CalendarCheck2,
  CalendarX2,
  Clock,
  Video,
  Building2,
  AlertTriangle,
  Keyboard,
  LogIn,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { VoiceLogin } from "./VoiceLogin";
import { useVoiceAgent } from "./useVoiceAgent";
import type { VoiceCard } from "./voiceTools";
import { formatDistance, formatNextSlot } from "../../lib/geo";

export function VoiceAssistant() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const agent = useVoiceAgent(() => toast.success("Done - check My Appointments."));
  const orb = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // The orb grows with the loudness of whoever is speaking (about 60 times per second).
  useEffect(() => {
    if (agent.status !== "live") return;
    let frame = 0;
    const tick = () => {
      const { mic, voice, speaking } = agent.levels();
      const level = speaking ? voice : mic;
      if (orb.current) {
        orb.current.style.transform = `scale(${1 + Math.min(level, 1) * 0.55})`;
        orb.current.dataset.speaking = speaking ? "1" : "0";
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [agent.status, agent.levels]);

  // While the login form is open the microphone is muted (typing a password should not be
  // heard); it is switched back on when the form closes.
  const showLogin = agent.needsLogin && !user && agent.status === "live";
  useEffect(() => {
    if (agent.status !== "live") return;
    agent.setMicMuted(showLogin);
  }, [showLogin]);

  // Keep the newest caption in view.
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [agent.messages, agent.cards, agent.thinking]);

  // Hidden for doctors and admins (kept while open, so a wrong login inside the panel can be
  // undone without losing the call).
  if (user && user.role !== "patient" && !open) return null;

  const live = agent.status === "live";
  const connecting = agent.status === "connecting";

  function close() {
    if (live || connecting) agent.stop();
    setOpen(false);
  }

  /** Patients can open a suggested doctor's full profile on the booking page. */
  function openDoctor(id: string) {
    sessionStorage.setItem("pendingDoctorId", id);
    navigate("/patient/book");
  }

  // Captions and cards in the order they happened.
  const timeline = [
    ...agent.messages.map((m) => ({ id: m.id, el: <Bubble key={`m${m.id}`} role={m.role} text={m.text} /> })),
    ...agent.cards.map((c) => ({ id: c.id, el: <Card key={`c${c.id}`} card={c.card} onOpen={user ? openDoctor : undefined} /> })),
  ].sort((a, b) => a.id - b.id);

  return (
    <>
      {/* Launcher: the Poly mascot with a microphone badge, right above the chat button. */}
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={open ? "Close voice assistant" : "Talk to Poly (voice assistant)"}
        title="Talk to Poly"
        className="group fixed bottom-[4.25rem] right-3 z-40 h-12 w-12 transition-transform duration-200 hover:scale-105 sm:bottom-[5.5rem] sm:right-5 sm:h-14 sm:w-14"
      >
        {/* A pulsing red ring while a voice call is running. */}
        {live && <span className="absolute inset-1 animate-ping rounded-full bg-rose-400/40" />}
        {/* Solid green circle, so the button is clearly visible even before the picture loads.
            The picture is a small (8 KB) crop of Poly's face, so it appears almost instantly. */}
        <span className="relative block h-full w-full overflow-hidden rounded-full bg-brand-600 shadow-lg shadow-brand-600/30 ring-2 ring-white">
          <img src="/images/poly-launcher.webp" alt="" className="h-full w-full object-cover" draggable={false} />
        </span>
        <span
          className={`absolute -bottom-0.5 -left-0.5 grid h-6 w-6 place-items-center rounded-full text-white shadow ring-2 ring-white ${
            live ? "bg-rose-500" : "bg-brand-600"
          }`}
        >
          {open && !live ? <X size={13} /> : <Mic size={13} />}
        </span>
        <span className="pointer-events-none absolute right-16 top-1/2 hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white opacity-0 shadow transition group-hover:opacity-100 sm:block">
          {live ? "Voice call on" : "Talk to Poly"}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Poly voice assistant"
          className="fixed bottom-[7.75rem] left-3 right-3 z-50 flex h-[min(68vh,540px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:bottom-[9.5rem] sm:left-auto sm:right-5 sm:w-[calc(100vw-2.5rem)] sm:max-w-sm"
          style={{ animation: "var(--animate-slide-up)" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 bg-brand-600 px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-white">
                <img src="/images/poly-chatbot-small.webp" alt="Poly" className="h-full w-full object-contain" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight">Poly Voice</p>
                <p className="text-[11px] text-white/80">
                  {connecting ? "Connecting…" : live ? (agent.thinking ? "Checking…" : "Live · Hindi & English") : "AI voice assistant"}
                </p>
              </div>
            </div>
            <button type="button" onClick={close} className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white" aria-label="Close">
              <X size={18} />
            </button>
          </div>

          {live || connecting ? (
            <div className="relative flex min-h-0 flex-1 flex-col">
              {showLogin && (
                <VoiceLogin
                  onDone={(u) => {
                    toast.success(`Welcome, ${u.name.split(" ")[0]}! Poly will continue your booking.`);
                    agent.notifyLoggedIn(u.name);
                  }}
                  onCancel={agent.skipLogin}
                />
              )}
              {/* Orb */}
              <div className="flex flex-col items-center gap-2 border-b border-slate-100 py-4">
                <div className="relative grid h-20 w-20 place-items-center">
                  <div
                    ref={orb}
                    className="absolute inset-2 rounded-full bg-brand-500 opacity-90 shadow-[0_0_30px_rgba(5,150,105,0.35)] transition-transform duration-75 data-[speaking='1']:bg-brand-600"
                  />
                  {connecting ? <Loader2 size={22} className="relative animate-spin text-white" /> : agent.muted ? <MicOff size={22} className="relative text-white" /> : <Mic size={22} className="relative text-white" />}
                </div>
                <p className="text-xs font-medium text-slate-500">
                  {connecting ? "Starting Poly…" : agent.muted ? "Microphone muted" : agent.thinking ? "Looking that up…" : "Speak naturally - you can interrupt anytime"}
                </p>
              </div>

              {/* Captions + cards */}
              <div ref={scroller} className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50/60 px-3 py-3">
                {timeline.map((t) => t.el)}
                {agent.thinking && (
                  <p className="flex items-center gap-2 text-xs text-slate-400"><Loader2 size={13} className="animate-spin" /> Checking the clinic's system…</p>
                )}
              </div>

              {/* Controls */}
              <div className="border-t border-slate-100 p-3">
                {typing && (
                  <form
                    className="mb-2 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      agent.sendText(text);
                      setText("");
                    }}
                  >
                    <input
                      id="voice-type"
                      className="input h-10 flex-1 text-sm"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Type a message…"
                      autoFocus
                    />
                    <button className="btn-primary h-10 px-3" aria-label="Send" disabled={!text.trim() || !live}><Send size={16} /></button>
                  </form>
                )}
                {/* Visitors can open the login form themselves at any time. */}
                {!user && !showLogin && (
                  <button type="button" onClick={agent.askLogin} className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-50 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100">
                    <LogIn size={13} /> Log in to book appointments
                  </button>
                )}
                <div className="flex items-center justify-center gap-3">
                  <RoundButton label={agent.muted ? "Unmute" : "Mute"} onClick={agent.toggleMute} active={!agent.muted} disabled={!live}>
                    {agent.muted ? <MicOff size={18} /> : <Mic size={18} />}
                  </RoundButton>
                  <RoundButton label="Type instead" onClick={() => setTyping((t) => !t)} active={!typing} disabled={!live}>
                    <Keyboard size={18} />
                  </RoundButton>
                  <button
                    type="button"
                    onClick={agent.stop}
                    className="flex h-11 items-center gap-2 rounded-full bg-rose-600 px-5 text-sm font-semibold text-white transition hover:bg-rose-500"
                  >
                    <PhoneOff size={17} /> End
                  </button>
                </div>
              </div>
            </div>
          ) : (
            // Intro / ended / error screen
            <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 sm:p-5">
              {agent.status === "ended" && agent.messages.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-bold text-slate-800">Call ended</p>
                  <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">{timeline.map((t) => t.el)}</div>
                </div>
              ) : (
                <>
                  {/* Mascot beside the title keeps the intro short enough to fit without scrolling. */}
                  <div className="flex items-center gap-3">
                    <img src="/images/poly-chatbot-small.webp" alt="Poly" className="h-14 w-14 shrink-0 object-contain drop-shadow-[0_6px_10px_rgba(5,150,105,0.25)]" />
                    <div className="min-w-0">
                      <h3 className="text-lg font-bold text-slate-900">Talk to Poly</h3>
                      <p className="text-sm leading-5 text-slate-500">Speak in Hindi, English or Hinglish - like calling the clinic.</p>
                    </div>
                  </div>
                  <ul className="space-y-1.5 text-sm leading-5 text-slate-600">
                    <li className="flex gap-2"><span className="text-brand-600">•</span> Describe how you feel - Poly suggests the right specialist</li>
                    <li className="flex gap-2"><span className="text-brand-600">•</span> Find doctors near you with ratings and free times</li>
                    <li className="flex gap-2"><span className="text-brand-600">•</span> Book a clinic visit or video consult, check or cancel bookings</li>
                  </ul>
                  {!user && (
                    <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700">You can talk and find doctors now. Log in to book appointments.</p>
                  )}
                </>
              )}

              {agent.error && (
                <p className="flex gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {agent.error}</p>
              )}

              <div className="mt-auto space-y-2">
                <button type="button" onClick={() => void agent.start()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 font-semibold text-white shadow-lg shadow-brand-600/20 transition hover:bg-brand-700">
                  <Mic size={18} /> {agent.status === "ended" || agent.status === "error" ? "Start again" : "Start talking"}
                </button>
                <p className="text-center text-[11px] leading-4 text-slate-400">
                  Poly gives guidance, not a diagnosis. In an emergency call 112 or 108. Your voice is processed by Google Gemini and is not recorded by Polyclinic. Headphones give the best result.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** One caption bubble. */
function Bubble({ role, text }: { role: "user" | "assistant"; text: string }) {
  if (!text.trim()) return null;
  return (
    <div className={`flex ${role === "user" ? "justify-end" : "justify-start"}`}>
      <p className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-5 ${role === "user" ? "rounded-br-sm bg-brand-600 text-white" : "rounded-bl-sm bg-white text-slate-700 ring-1 ring-slate-200"}`}>
        {text}
      </p>
    </div>
  );
}

/** What the assistant found or did, shown as a small card in the conversation. */
function Card({ card, onOpen }: { card: VoiceCard; onOpen?: (doctorId: string) => void }) {
  if (card.kind === "login") return null; // handled by the login form, not shown as a card
  if (card.kind === "doctors") {
    return (
      <div className="space-y-1.5">
        {card.doctors.map((d) => (
          <div key={d._id} className="rounded-xl bg-white p-2.5 text-xs ring-1 ring-slate-200">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">{d.user.name}</p>
                <p className="truncate text-slate-500">{d.specialty}{d.clinicName ? ` · ${d.clinicName}` : ""}</p>
              </div>
              {onOpen && (
                <button type="button" onClick={() => onOpen(d._id)} className="shrink-0 rounded-lg bg-brand-50 px-2 py-1 font-semibold text-brand-700 hover:bg-brand-100">Open</button>
              )}
            </div>
            <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-slate-600">
              {d.rating.count > 0 && <span className="flex items-center gap-1"><Star size={11} className="fill-amber-400 text-amber-400" />{d.rating.average?.toFixed(1)}</span>}
              {d.distanceKm !== null && <span className="flex items-center gap-1"><MapPin size={11} />{formatDistance(d.distanceKm)}</span>}
              <span>₹{d.consultationFee}</span>
              {d.nextAvailable && <span className="flex items-center gap-1"><Building2 size={11} />{formatNextSlot(d.nextAvailable)}</span>}
              {d.nextVideo && <span className="flex items-center gap-1 text-violet-700"><Video size={11} />{formatNextSlot(d.nextVideo)}</span>}
            </p>
          </div>
        ))}
      </div>
    );
  }
  if (card.kind === "slots") {
    return (
      <div className="rounded-xl bg-white p-2.5 text-xs ring-1 ring-slate-200">
        <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-700"><Clock size={12} /> Free times · {card.doctor}</p>
        <div className="flex flex-wrap gap-1.5">
          {card.slots.map((s, i) => (
            <span key={i} className="rounded-lg bg-slate-100 px-2 py-1 text-slate-700">{s.day.split(",")[0]} {s.day.split(" ").slice(1).join(" ")} · {s.time.split(" –")[0]}</span>
          ))}
        </div>
      </div>
    );
  }
  if (card.kind === "booked") {
    return (
      <div className="flex gap-2.5 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 ring-1 ring-emerald-200">
        <CalendarCheck2 size={18} className="shrink-0" />
        <div>
          <p className="text-sm font-semibold">Booked with {card.doctor}</p>
          <p>{card.when} · {card.mode === "video" ? "Video consult" : "Clinic visit"} · waiting for doctor to confirm</p>
        </div>
      </div>
    );
  }
  if (card.kind === "cancelled") {
    return (
      <div className="flex gap-2.5 rounded-xl bg-slate-100 p-3 text-xs text-slate-700">
        <CalendarX2 size={18} className="shrink-0" />
        <p><span className="font-semibold">Cancelled:</span> {card.doctor}, {card.when}</p>
      </div>
    );
  }
  if (card.kind === "appointments") {
    return (
      <div className="rounded-xl bg-white p-2.5 text-xs ring-1 ring-slate-200">
        <p className="mb-1 font-semibold text-slate-700">Your upcoming appointments</p>
        {card.items.length === 0 ? (
          <p className="text-slate-500">None</p>
        ) : (
          card.items.map((a, i) => (
            <p key={i} className="text-slate-600">{a.doctor} · {a.when} · {a.status}</p>
          ))
        )}
      </div>
    );
  }
  return (
    <p className="flex gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700"><AlertTriangle size={14} className="shrink-0" /> {card.message}</p>
  );
}

/** Round control button. */
function RoundButton({ label, onClick, active, disabled, children }: { label: string; onClick: () => void; active: boolean; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`grid h-11 w-11 place-items-center rounded-full transition disabled:opacity-40 ${active ? "bg-slate-100 text-slate-700 hover:bg-slate-200" : "bg-slate-800 text-white"}`}
    >
      {children}
    </button>
  );
}
