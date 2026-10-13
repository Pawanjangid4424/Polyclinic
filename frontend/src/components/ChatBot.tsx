/**
 * components/ChatBot.tsx - "Poly", the floating AI CHAT ASSISTANT.
 *
 * - A round chat-bot icon button in the bottom-right corner opens/closes a chat panel. (The
 *   Poly mascot picture is used by the voice assistant button just above it.)
 * - The greeting and suggested questions depend on the user's role (guest, patient, doctor,
 *   admin).
 * - Messages are sent to the backend (POST /ai/chat). The backend adds clinic information and
 *   calls Google Gemini, then returns the reply. The Gemini API key never reaches the browser.
 * - The conversation lives only in this component's state; it is not saved anywhere.
 */

import { useEffect, useRef, useState } from "react";
import { X, Send } from "lucide-react";
import { api, apiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { Role } from "../api/types";
import { ChatBotIcon } from "./ui/ChatBotIcon";

/** One chat message: written by the user or by the assistant. */
interface Msg {
  role: "user" | "assistant";
  content: string;
}

// Change these Tailwind classes to adjust the closed chat button (green circle) size.
// h-12/w-12 = 48px, h-14/w-14 = 56px, h-16/w-16 = 64px. "sm:" = tablets and computers.
const POLY_LAUNCHER_SIZE = "h-12 w-12 sm:h-14 sm:w-14";

/** First message shown when the chat opens, different for each role. */
const GREETING: Record<string, string> = {
  guest: "Hi! I'm **Poly** 👋 your Polyclinic assistant. Ask me about our doctors, specialities, timings or how to book an appointment.",
  patient: "Hi! I'm **Poly** 👋 I can help you book or cancel appointments, understand your bills, prescriptions and more.",
  doctor: "Hello Doctor! I'm **Poly** 👋 I can help with managing appointments, slots, prescriptions and notices.",
  admin: "Hello! I'm **Poly** 👋 I can help you manage doctors, appointments, announcements and the dashboard.",
};

/** Suggested questions shown as clickable buttons before the first message. */
const QUICK: Record<string, string[]> = {
  guest: ["What specialities do you offer?", "How do I book an appointment?", "What are your timings?", "Where are you located?"],
  patient: ["How do I book an appointment?", "When do I pay my bill?", "How do I cancel?", "Where are my prescriptions?"],
  doctor: ["How do I add an availability slot?", "How do I write a prescription?", "How do I confirm an appointment?"],
  admin: ["How do I add a doctor?", "How do I post an announcement?", "What's on the dashboard?"],
};

// SECURITY: the text is HTML-escaped FIRST (& < > become &amp; &lt; &gt;), so any HTML or
// script inside an AI reply is shown as plain text and can never run (prevents XSS attacks).
// Only then are **bold** and list bullets converted.
// Minimal + safe markdown: escape HTML, then **bold** and line breaks.
function formatHtml(text: string): string {
  const esc = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return esc
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/^\s*[-*]\s+/gm, "• ");
}

/** The chat widget. Visitors who are not logged in are treated as the "guest" role. */
export function ChatBot() {
  const { user } = useAuth();
  const role: Role | "guest" = user?.role ?? "guest";

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // Reference to the message list, used to scroll to the newest message.
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-scroll to the bottom whenever a message arrives, the typing dots appear, or the
    // panel opens.
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy, open]);

  /**
   * Sends a message: shows it immediately, clears the input, shows the typing dots while
   * waiting, then appends the AI reply (or the error text if the request failed).
   */
  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      // Only the last 12 messages are sent, to keep each request small and within the backend's
      // limits.
      // send only the recent turns
      const res = await api.post<{ reply: string }>("/ai/chat", {
        messages: next.slice(-12),
      });
      setMessages((m) => [...m, { role: "assistant", content: res.data.reply }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", content: apiError(err) }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Closed: round green button with the chat-bot icon. Open: becomes a round X button. */}
      {/* Floating button */}
      <button
        onClick={() => setOpen((v) => !v)}
        className={`group fixed bottom-3 right-3 z-50 flex cursor-pointer items-center justify-center text-white transition-transform duration-200 hover:scale-105 sm:bottom-5 sm:right-5 ${open ? "h-12 w-12 rounded-full bg-brand-600 shadow-lg shadow-brand-600/25 sm:h-12 sm:w-12" : `${POLY_LAUNCHER_SIZE} rounded-full bg-brand-600 shadow-lg shadow-brand-600/30 hover:bg-brand-700`}`}
        aria-label="Chat with Poly"
      >
        {open ? (
          <X size={24} />
        ) : (
          <ChatBotIcon size={24} />
        )}
        {/* Hover label (computers only), same style as the voice button's "Talk to Poly". */}
        {!open && (
          <span className="pointer-events-none absolute right-16 top-1/2 hidden -translate-y-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white opacity-0 shadow transition group-hover:opacity-100 sm:block">
            Chat with Poly
          </span>
        )}
      </button>

      {/*
        Chat window. On phones it spans the screen width; from sm: it becomes a fixed-width
        box in the corner. h-[min(70vh,560px)] = 70% of the screen height but never taller
        than 560px.
      */}
      {/* Panel */}
      {open && (
        <div
          className="fixed bottom-20 left-3 right-3 z-50 flex h-[min(70vh,560px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:bottom-24 sm:left-auto sm:right-5 sm:w-[calc(100vw-2.5rem)] sm:max-w-sm"
          style={{ animation: "var(--animate-scale-in)" }}
        >
          {/* Header */}
          <div className="flex items-center gap-3 bg-brand-600 px-4 py-3 text-white">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-brand-600">
              <ChatBotIcon size={22} />
            </span>
            <div className="flex-1">
              <p className="font-bold leading-tight">Poly Assistant</p>
              <p className="flex items-center gap-1 text-xs text-brand-50/80">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Online · AI powered
              </p>
            </div>
            <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 hover:bg-white/15">
              <X size={18} />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {/* Greeting */}
            <Bubble role="assistant" html={formatHtml(GREETING[role])} />

            {/* Suggested questions are shown only before the conversation starts. */}
            {messages.length === 0 && (
              <div className="space-y-2">
                <p className="text-center text-xs text-slate-400">Try asking…</p>
                {QUICK[role].map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m, i) => (
              <Bubble key={i} role={m.role} html={formatHtml(m.content)} />
            ))}

            {/*
              "Typing" indicator: three bouncing dots; different animation delays make them
              bounce one after another.
            */}
            {busy && (
              <div className="flex items-center gap-1.5 px-1">
                <span className="h-2 w-2 animate-bounce rounded-full bg-brand-400 [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-brand-400 [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-brand-400" />
              </div>
            )}
          </div>

          {/*
            e.preventDefault() stops the browser from reloading the page when the form is
            submitted.
          */}
          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex items-center gap-2 border-t border-slate-100 p-3"
          >
            <input
              className="input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message…"
              disabled={busy}
            />
            <button type="submit" className="btn-primary shrink-0 px-3" disabled={busy || !input.trim()}>
              <Send size={17} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

/**
 * One message bubble: user messages on the right in the brand colour, assistant messages on the
 * left in white. dangerouslySetInnerHTML is safe here because formatHtml() has already escaped
 * the text.
 */
function Bubble({ role, html }: { role: "user" | "assistant"; html: string }) {
  const isUser = role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
          isUser
            ? "rounded-br-sm bg-brand-600 text-white"
            : "rounded-bl-sm border border-slate-200 bg-white text-slate-700"
        }`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
