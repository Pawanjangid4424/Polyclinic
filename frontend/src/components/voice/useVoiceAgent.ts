/**
 * components/voice/useVoiceAgent.ts - runs ONE live voice conversation with Gemini.
 *
 * start():
 *   1. asks our backend for a short-lived token (POST /voice/session) - the real API key stays
 *      on the server,
 *   2. opens a Gemini Live connection with that token,
 *   3. streams the microphone (16 kHz PCM) and plays the spoken answers (24 kHz PCM),
 *   4. shows live captions of both sides (transcriptions sent by Gemini),
 *   5. runs the assistant's tool calls (find doctors, slots, book, list, cancel) through our API
 *      and sends the results back, so the assistant can continue the conversation.
 * The patient can talk over the assistant: Gemini then sends "interrupted" and playback stops.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveServerMessage, Session } from "@google/genai";
import { api, apiError } from "../../api/client";
import { MicCapture, VoicePlayer } from "./audio";
import { runVoiceTool, type VoiceCard } from "./voiceTools";

export type VoiceStatus = "idle" | "connecting" | "live" | "ended" | "error";

export interface VoiceMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
}

export function useVoiceAgent(onBooked?: () => void) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [messages, setMessages] = useState<VoiceMessage[]>([]);
  // Cards share the caption numbering (id), so the panel can show them in conversation order.
  const [cards, setCards] = useState<{ id: number; card: VoiceCard }[]>([]);
  const [thinking, setThinking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  // True while the assistant is waiting for a visitor to log in (login form shown).
  const [needsLogin, setNeedsLogin] = useState(false);

  const session = useRef<Session | null>(null);
  const mic = useRef<MicCapture | null>(null);
  const player = useRef<VoicePlayer | null>(null);
  // Which caption bubble the next transcription text is appended to (null = start a new one).
  const openBubble = useRef<{ user: number | null; assistant: number | null }>({ user: null, assistant: null });
  const nextId = useRef(1);
  // True when the patient pressed End; any other close is unexpected and gets a message.
  const endedByUser = useRef(false);
  const onBookedRef = useRef(onBooked);
  onBookedRef.current = onBooked;

  /** Appends caption text for one side, creating a new bubble when that side starts talking. */
  const caption = useCallback((role: "user" | "assistant", text: string) => {
    if (!text) return;
    const open = openBubble.current;
    // A new assistant reply closes the patient's bubble, and the other way round.
    if (role === "assistant") open.user = null;
    else open.assistant = null;
    const id = open[role];
    if (id === null) {
      const newId = nextId.current++;
      open[role] = newId;
      setMessages((m) => [...m.slice(-30), { id: newId, role, text: text.trimStart() }]);
    } else {
      setMessages((m) => m.map((x) => (x.id === id ? { ...x, text: x.text + text } : x)));
    }
  }, []);

  /** Turns devices off and closes the connection. */
  const cleanup = useCallback(() => {
    mic.current?.stop();
    mic.current = null;
    player.current?.close();
    player.current = null;
    try { session.current?.close(); } catch { /* already closed */ }
    session.current = null;
  }, []);

  /** Handles every message from Gemini. */
  const onMessage = useCallback(
    async (msg: LiveServerMessage) => {
      const sc = msg.serverContent;
      if (sc?.interrupted) player.current?.interrupt(); // patient talked over the assistant
      for (const part of sc?.modelTurn?.parts ?? []) {
        if (part.inlineData?.data) player.current?.play(part.inlineData.data);
      }
      if (sc?.inputTranscription?.text) caption("user", sc.inputTranscription.text);
      if (sc?.outputTranscription?.text) caption("assistant", sc.outputTranscription.text);
      if (sc?.turnComplete) openBubble.current = { user: null, assistant: null };

      // The assistant wants to use a tool: run each call, show its card, send the results back.
      if (msg.toolCall?.functionCalls?.length) {
        setThinking(true);
        const functionResponses = [];
        for (const call of msg.toolCall.functionCalls) {
          const outcome = await runVoiceTool(call.name ?? "", (call.args ?? {}) as Record<string, unknown>);
          if (outcome.card?.kind === "login") {
            setNeedsLogin(true);
          } else if (outcome.card) {
            const card = outcome.card;
            const id = nextId.current++;
            setCards((c) => [...c.slice(-6), { id, card }]);
            // Text after a card starts a new bubble below it.
            openBubble.current = { user: null, assistant: null };
          }
          if (outcome.card?.kind === "booked" || outcome.card?.kind === "cancelled") onBookedRef.current?.();
          functionResponses.push({ id: call.id, name: call.name, response: outcome.response });
        }
        setThinking(false);
        session.current?.sendToolResponse({ functionResponses });
      }
      if (msg.goAway) caption("assistant", " (This call will end in a moment.)");
    },
    [caption]
  );

  /** Starts a conversation. Must be called from a click (browsers need a gesture for audio). */
  const start = useCallback(async () => {
    setError("");
    setMessages([]);
    setCards([]);
    setStatus("connecting");
    setNeedsLogin(false);
    endedByUser.current = false;
    openBubble.current = { user: null, assistant: null };
    try {
      player.current = new VoicePlayer();
      await player.current.resume();
      const { data } = await api.post<{ token: string; model: string }>("/voice/session");
      // The Gemini SDK is large, so it is downloaded only when a conversation starts.
      const { GoogleGenAI, Modality } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey: data.token, httpOptions: { apiVersion: "v1alpha" } });
      session.current = await ai.live.connect({
        model: data.model,
        // The real instructions and tools are locked inside the token by our server.
        config: { responseModalities: [Modality.AUDIO] },
        callbacks: {
          onmessage: (m) => void onMessage(m),
          onerror: () => {
            setError("The voice connection had a problem. Please try again.");
            setStatus("error");
            cleanup();
          },
          onclose: (e: CloseEvent) => {
            cleanup();
            if (!endedByUser.current) {
              setError(`The voice call was closed by the AI service${e?.reason ? ` (${e.reason})` : ""}. Please start again.`);
            }
            setStatus((s) => (s === "error" ? s : "ended"));
          },
        },
      });
      mic.current = new MicCapture();
      await mic.current.start((chunk) =>
        session.current?.sendRealtimeInput({ audio: { data: chunk, mimeType: "audio/pcm;rate=16000" } })
      );
      setStatus("live");
      // Let Poly speak first with a short greeting.
      session.current.sendClientContent({
        turns: [{ role: "user", parts: [{ text: "(The patient just opened the voice assistant. Greet them briefly and ask how you can help.)" }] }],
        turnComplete: true,
      });
    } catch (err) {
      const name = (err as DOMException)?.name;
      setError(
        name === "NotAllowedError"
          ? "Microphone access is blocked. Allow the microphone in the browser's address bar, then try again."
          : name === "NotFoundError"
            ? "No microphone was found on this device."
            : apiError(err)
      );
      setStatus("error");
      cleanup();
    }
  }, [caption, cleanup, onMessage]);

  /** Ends the conversation. */
  const stop = useCallback(() => {
    endedByUser.current = true;
    cleanup();
    setStatus("ended");
    setThinking(false);
  }, [cleanup]);

  /** Mutes or unmutes the microphone, e.g. while the patient types a password. */
  const setMicMuted = useCallback((value: boolean) => {
    if (!mic.current) return;
    mic.current.muted = value;
    setMuted(value);
  }, []);

  /**
   * Called after the visitor logs in (or signs up) inside the panel: tells the assistant, which
   * then continues the booking where it stopped. The call itself never ended.
   */
  const notifyLoggedIn = useCallback((name: string) => {
    setNeedsLogin(false);
    session.current?.sendClientContent({
      turns: [{
        role: "user",
        parts: [{
          text: `(System note: the visitor has just logged in as ${name}. They are now a logged-in patient, so you may book, list and cancel appointments for them. Greet them by name in one short sentence and continue exactly where you stopped: if they already chose a doctor and a time, read it back and ask "Shall I book it?".)`,
        }],
      }],
      turnComplete: true,
    });
  }, []);

  /** The visitor closed the login form without logging in. */
  const skipLogin = useCallback(() => {
    setNeedsLogin(false);
    session.current?.sendClientContent({
      turns: [{ role: "user", parts: [{ text: "(System note: the visitor closed the login form and does not want to log in right now. Do not book. Offer other help.)" }] }],
      turnComplete: true,
    });
  }, []);

  /** Shows the login form on request (e.g. the visitor taps "Log in to book"). */
  const askLogin = useCallback(() => setNeedsLogin(true), []);

  /** Mute/unmute the microphone (the assistant keeps talking). */
  const toggleMute = useCallback(() => {
    if (!mic.current) return;
    mic.current.muted = !mic.current.muted;
    setMuted(mic.current.muted);
  }, []);

  /** Typed message instead of speaking (useful in a noisy room). */
  const sendText = useCallback(
    (text: string) => {
      const t = text.trim();
      if (!t || !session.current) return;
      openBubble.current = { user: null, assistant: null };
      caption("user", t);
      openBubble.current.user = null;
      session.current.sendClientContent({ turns: [{ role: "user", parts: [{ text: t }] }], turnComplete: true });
    },
    [caption]
  );

  /** Loudness of the microphone and of the assistant's voice, for the animated orb. */
  const levels = useCallback(
    () => ({ mic: mic.current?.level ?? 0, voice: player.current?.level ?? 0, speaking: player.current?.speaking ?? false }),
    []
  );

  // Closing the panel or leaving the page ends the conversation.
  useEffect(() => cleanup, [cleanup]);

  return {
    status, messages, cards, thinking, muted, error, needsLogin,
    start, stop, toggleMute, setMicMuted, sendText, levels, notifyLoggedIn, skipLogin, askLogin,
  };
}
