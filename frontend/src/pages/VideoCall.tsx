/**
 * pages/VideoCall.tsx - the VIDEO CONSULTATION screen (/consult/:appointmentId), used by both
 * the patient and the doctor. Full-screen, outside the normal portal layout.
 *
 * Three stages:
 * 1. LOBBY - camera preview with mic/camera buttons, consultation details and "Join call".
 *    Shows when the call opens, whether the other person is already inside, and helps when
 *    the camera/mic is blocked.
 * 2. CALL  - the other person's video large, your own video small in the corner, a timer,
 *    connection status and controls: mute, camera, share screen, end call.
 * 3. ENDED - call duration; the doctor can mark the consultation as completed right here
 *    (which creates the bill, as for clinic visits).
 * The connection logic itself lives in components/video/useVideoCall.ts.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  PhoneOff,
  ShieldCheck,
  Loader2,
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  CalendarDays,
  Stethoscope,
  SwitchCamera,
  MessageSquare,
  ImagePlus,
  SendHorizontal,
  X,
  Download,
  Smartphone,
  RotateCw,
} from "lucide-react";
import { api, apiError } from "../api/client";
import type { VideoSession } from "../api/types";
import { useVideoCall, resizePhoto, type CallStatus, type ChatMessage } from "../components/video/useVideoCall";
import { clock } from "../components/video/callWindow";
import { formatDate, formatSlotTime } from "../lib/format";
import { doctorPhotoByName } from "../lib/landingImages";
import { useRealtimeConnected } from "../context/RealtimeContext";

export default function VideoCall() {
  const { appointmentId = "" } = useParams();
  const [session, setSession] = useState<VideoSession | null>(null);
  const [error, setError] = useState("");
  const call = useVideoCall(session);
  const online = useRealtimeConnected();

  /** Loads (or refreshes) the consultation details from the server. */
  async function loadSession() {
    try {
      const res = await api.get<VideoSession>(`/video/${appointmentId}`);
      setSession(res.data);
    } catch (err) {
      setError(apiError(err));
    }
  }

  useEffect(() => {
    void loadSession();
  }, [appointmentId]);

  // Turn the camera on for the preview as soon as we know the consultation is valid.
  const mediaStarted = useRef(false);
  useEffect(() => {
    if (session && !mediaStarted.current) {
      mediaStarted.current = true;
      void call.startMedia();
    }
  }, [session]);

  // In the lobby, re-check every 15 s so "Join" unlocks by itself when the call opens or the
  // doctor confirms.
  useEffect(() => {
    if (!session || session.canJoin || call.status !== "lobby") return;
    const timer = setInterval(() => void loadSession(), 15000);
    return () => clearInterval(timer);
  }, [session?.canJoin, call.status]);

  if (error) return <ErrorScreen message={error} />;
  if (!session) {
    return (
      <div className="grid min-h-dvh place-items-center bg-slate-950 text-slate-300">
        <Loader2 className="animate-spin" size={32} />
      </div>
    );
  }

  const peerName = session.role === "doctor" ? session.patient.name : session.doctor.name;

  if (call.status === "lobby") return <Lobby session={session} call={call} peerName={peerName} online={online} />;
  if (call.status === "ended") return <Ended session={session} connectedAt={call.connectedAt} onRejoin={() => window.location.reload()} />;
  return <InCall session={session} call={call} peerName={peerName} />;
}

type Call = ReturnType<typeof useVideoCall>;

/** A <video> element showing a MediaStream (React cannot set srcObject as a prop). */
function StreamVideo({
  stream,
  muted = false,
  mirror = false,
  contain = false,
  className = "",
  onSize,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirror?: boolean;
  contain?: boolean;
  className?: string;
  /** Called with the real picture size (it changes when a phone is rotated). */
  onSize?: (width: number, height: number) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  const report = () => {
    const v = ref.current;
    if (v && onSize && v.videoWidth && v.videoHeight) onSize(v.videoWidth, v.videoHeight);
  };
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      onLoadedMetadata={report}
      onResize={report}
      className={`h-full w-full ${contain ? "object-contain" : "object-cover"} ${mirror ? "-scale-x-100" : ""} ${className}`}
    />
  );
}

/**
 * Your own small video. It can be dragged anywhere inside the call area (mouse or finger) and
 * takes the shape of your camera: wide on a laptop, tall on a phone held upright.
 */
function DraggablePip({ ratio, children }: { ratio: number; children: React.ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const portrait = ratio < 1;

  // Keeps the box inside the call area (also after the window or phone is rotated).
  const clamp = useCallback((x: number, y: number) => {
    const box = boxRef.current;
    const area = box?.parentElement;
    if (!box || !area) return { x, y };
    const maxX = area.clientWidth - box.offsetWidth - 8;
    const maxY = area.clientHeight - box.offsetHeight - 8;
    return { x: Math.min(Math.max(8, x), Math.max(8, maxX)), y: Math.min(Math.max(8, y), Math.max(8, maxY)) };
  }, []);

  useEffect(() => {
    const onResize = () => setPos((p) => (p ? clamp(p.x, p.y) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clamp]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const box = boxRef.current;
    const area = box?.parentElement;
    if (!box || !area) return;
    const b = box.getBoundingClientRect();
    drag.current = { dx: e.clientX - b.left, dy: e.clientY - b.top };
    box.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const area = boxRef.current?.parentElement;
    if (!drag.current || !area) return;
    const a = area.getBoundingClientRect();
    setPos(clamp(e.clientX - a.left - drag.current.dx, e.clientY - a.top - drag.current.dy));
  }
  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    drag.current = null;
    boxRef.current?.releasePointerCapture(e.pointerId);
  }

  return (
    <div
      ref={boxRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{ aspectRatio: String(ratio), ...(pos ? { left: pos.x, top: pos.y } : {}) }}
      className={`absolute z-10 cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-slate-800 shadow-2xl ring-2 ring-white/15 active:cursor-grabbing ${
        pos ? "" : "bottom-3 right-3"
      } ${portrait ? "w-24 sm:w-36" : "w-32 sm:w-56"}`}
      title="Drag to move"
    >
      {children}
    </div>
  );
}

/** Round initials avatar, used when a camera is off. */
function Avatar({ name, size = "lg" }: { name: string; size?: "lg" | "sm" }) {
  const initials = name.replace(/^Dr\.?\s*/i, "").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span className={`grid place-items-center rounded-full bg-gradient-to-br from-violet-500 to-brand-600 font-bold text-white shadow-xl ${size === "lg" ? "h-24 w-24 text-3xl sm:h-28 sm:w-28" : "h-12 w-12 text-lg"}`}>
      {initials || "?"}
    </span>
  );
}

/** One round control button with a label underneath (desktop) and a tooltip. */
/**
 * Chat during the call: text and photos, seen by both people at once. On a phone it opens as a
 * sheet from the bottom; on a larger screen it sits beside the video. Photos can be opened large
 * and downloaded. Messages are not stored anywhere after the call.
 */
function ChatPanel({
  messages,
  peerName,
  onSend,
  onClose,
}: {
  messages: ChatMessage[];
  peerName: string;
  onSend: (text: string, image?: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Always show the newest message.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    const ok = await onSend(text);
    setBusy(false);
    if (ok) setText("");
    else toast.error("Message could not be sent. Please try again.");
  }

  async function attach(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same photo can be chosen again
    if (!file) return;
    setBusy(true);
    try {
      const image = await resizePhoto(file);
      const ok = await onSend(text, image);
      if (ok) setText("");
      else toast.error("Photo could not be sent. Please try again.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Photo could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  const time = (at: number) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

  return (
    <aside className="fixed inset-x-0 bottom-0 z-40 flex h-[65dvh] flex-col rounded-t-3xl bg-slate-900 shadow-2xl ring-1 ring-white/10 sm:static sm:z-auto sm:h-auto sm:w-80 sm:rounded-3xl lg:w-96">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <p className="font-semibold">Chat</p>
          <p className="text-xs text-slate-400">With {peerName} · not saved after the call</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close chat" className="grid h-9 w-9 place-items-center rounded-full text-slate-300 hover:bg-white/10">
          <X size={18} />
        </button>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <p className="mt-8 text-center text-sm text-slate-500">
            Send a message or a photo – for example a report or a prescription. Both of you see it instantly.
          </p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.mine ? "items-end" : "items-start"}`}>
            <div className={`max-w-[85%] overflow-hidden rounded-2xl text-sm ${m.mine ? "rounded-br-md bg-violet-600 text-white" : "rounded-bl-md bg-white/10 text-slate-100"}`}>
              {m.image && (
                <button type="button" onClick={() => setViewing(m.image!)} className="block" title="Open photo">
                  <img src={m.image} alt={`Photo from ${m.name}`} className="max-h-56 w-full object-cover" />
                </button>
              )}
              {m.text && <p className="whitespace-pre-wrap break-words px-3 py-2">{m.text}</p>}
            </div>
            <span className="mt-1 text-[11px] text-slate-500">{m.mine ? "You" : m.name} · {time(m.at)}</span>
          </div>
        ))}
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/10 p-3">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={attach} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          aria-label="Attach a photo"
          title="Attach a photo"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20 disabled:opacity-40"
        >
          <ImagePlus size={18} />
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          placeholder="Type a message…"
          className="h-10 min-w-0 flex-1 rounded-full bg-white/10 px-4 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          aria-label="Send"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-40"
        >
          {busy ? <Loader2 size={18} className="animate-spin" /> : <SendHorizontal size={18} />}
        </button>
      </form>

      {/* Photo opened large */}
      {viewing && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4" onClick={() => setViewing(null)}>
          <div className="flex justify-end gap-2">
            <a href={viewing} download="consultation-photo.jpg" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-sm hover:bg-white/20">
              <Download size={16} /> Download
            </a>
            <button type="button" aria-label="Close photo" className="grid h-9 w-9 place-items-center rounded-full bg-white/10 hover:bg-white/20">
              <X size={18} />
            </button>
          </div>
          <img src={viewing} alt="Shared photo" className="m-auto max-h-full max-w-full object-contain" />
        </div>
      )}
    </aside>
  );
}

/**
 * Shown when the call starts: a tip for the best picture. On a phone held upright it asks to
 * turn the phone sideways, and it closes by itself as soon as the phone is turned. On a computer
 * it reminds to keep the camera horizontal and at eye level.
 */
function OrientationTip() {
  const [isPhone] = useState(
    () => window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < 768
  );
  const [open, setOpen] = useState(() => (isPhone ? window.matchMedia("(orientation: portrait)").matches : true));

  useEffect(() => {
    if (!isPhone) return;
    const portrait = window.matchMedia("(orientation: portrait)");
    const onChange = () => {
      if (!portrait.matches) setOpen(false);
    };
    portrait.addEventListener("change", onChange);
    return () => portrait.removeEventListener("change", onChange);
  }, [isPhone]);

  if (!open) return null;
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-black/50 p-6 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 p-6 text-center shadow-2xl ring-1 ring-white/10">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-violet-600/20 text-violet-300">
          {isPhone ? <Smartphone size={30} className="rotate-90" /> : <Video size={30} />}
        </div>
        <p className="mt-4 text-lg font-bold">For the best view</p>
        <p className="mt-2 text-sm text-slate-300">
          {isPhone
            ? "Turn your phone sideways (horizontal). The doctor and the patient will then see each other fully on every screen."
            : "Keep your camera horizontal and at eye level, with light falling on your face – not from a window behind you."}
        </p>
        {isPhone && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-400">
            <RotateCw size={13} /> This message closes when you turn the phone.
          </p>
        )}
        <button type="button" onClick={() => setOpen(false)} className="mt-5 h-11 w-full rounded-2xl bg-violet-600 font-semibold text-white hover:bg-violet-500">
          Got it
        </button>
      </div>
    </div>
  );
}

function ControlButton({
  onClick,
  active = true,
  danger = false,
  label,
  children,
  disabled = false,
}: {
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  label: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  const color = danger
    ? "bg-rose-600 text-white hover:bg-rose-500"
    : active
      ? "bg-white/10 text-white hover:bg-white/20"
      : "bg-white text-slate-900 hover:bg-slate-200";
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={label}
        aria-label={label}
        className={`grid h-12 w-12 place-items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 sm:h-14 sm:w-14 ${color} ${danger ? "w-16 sm:w-20" : ""}`}
      >
        {children}
      </button>
      <span className="hidden text-[11px] font-medium text-slate-400 sm:block">{label}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// 1. LOBBY
// ---------------------------------------------------------------------------------------------
function Lobby({ session, call, peerName, online }: { session: VideoSession; call: Call; peerName: string; online: boolean }) {
  const isDoctor = session.role === "doctor";
  const backTo = isDoctor ? "/doctor/appointments" : "/patient/appointments";
  const hasVideo = !!call.localStream?.getVideoTracks().length;

  // Why "Join" may be disabled, in plain words.
  let blocker = "";
  if (session.status === "Requested") blocker = "Waiting for the doctor to confirm this consultation.";
  else if (session.status !== "Confirmed") blocker = `This consultation is ${session.status.toLowerCase()}.`;
  else if (!session.canJoin) {
    blocker =
      new Date(session.opensAt).getTime() > Date.now()
        ? `The call opens at ${clock(new Date(session.opensAt))} on ${formatDate(session.date)}.`
        : "The time for this call has passed.";
  } else if (!online) blocker = "Connecting to the server…";

  return (
    <div className="min-h-dvh bg-slate-950 text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-5 sm:px-6 lg:py-10">
        <Link to={backTo} className="inline-flex w-fit items-center gap-2 text-sm text-slate-400 transition hover:text-white">
          <ArrowLeft size={16} /> Back to appointments
        </Link>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          {/* Camera preview */}
          {/* Upright on phones, wide on larger screens - like the camera itself. */}
          <div className="relative aspect-[3/4] overflow-hidden rounded-3xl bg-slate-900 ring-1 ring-white/10 sm:aspect-video">
            {hasVideo && call.media.video ? (
              <StreamVideo stream={call.localStream} muted mirror={call.facing === "user"} />
            ) : (
              <div className="grid h-full place-items-center">
                <div className="flex flex-col items-center gap-3 text-slate-400">
                  <Avatar name={isDoctor ? session.doctor.name : session.patient.name} />
                  <span className="text-sm">{hasVideo ? "Camera is off" : call.mediaProblem ? "No camera" : "Starting camera…"}</span>
                </div>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex justify-center gap-3 bg-gradient-to-t from-black/60 to-transparent p-4">
              <ControlButton onClick={call.toggleMic} active={call.media.audio} label={call.media.audio ? "Mute" : "Unmute"} disabled={!call.localStream?.getAudioTracks().length}>
                {call.media.audio ? <Mic size={20} /> : <MicOff size={20} />}
              </ControlButton>
              <ControlButton onClick={call.toggleCamera} active={call.media.video} label={call.media.video ? "Camera off" : "Camera on"} disabled={!hasVideo}>
                {call.media.video ? <Video size={20} /> : <VideoOff size={20} />}
              </ControlButton>
              {call.canSwitchCamera && (
                <ControlButton onClick={() => void call.switchCamera()} active label={call.facing === "user" ? "Back camera" : "Front camera"}>
                  <SwitchCamera size={20} />
                </ControlButton>
              )}
            </div>
          </div>

          {/* Details + join */}
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              {isDoctor ? (
                <Avatar name={session.patient.name} size="sm" />
              ) : (
                <img src={doctorPhotoByName(session.doctor.name, session.doctor.id, session.doctor.photo)} alt={session.doctor.name} className="h-14 w-14 rounded-2xl object-cover object-top ring-2 ring-white/10" />
              )}
              <div>
                <p className="text-sm text-slate-400">Video consultation with</p>
                <h1 className="text-2xl font-bold">{peerName}</h1>
                {!isDoctor && <p className="flex items-center gap-1.5 text-sm text-violet-300"><Stethoscope size={14} /> {session.doctor.specialty}</p>}
              </div>
            </div>

            <div className="space-y-2 rounded-2xl bg-white/5 p-4 text-sm text-slate-300 ring-1 ring-white/10">
              <p className="flex items-center gap-2"><CalendarDays size={15} className="text-slate-400" /> {formatDate(session.date)}</p>
              <p className="flex items-center gap-2"><Clock size={15} className="text-slate-400" /> {formatSlotTime(session.startTime, session.endTime)}</p>
              {session.reason && <p className="text-slate-400">Reason: {session.reason}</p>}
            </div>

            {/* Is the other person already inside? */}
            {call.peerPresent && (
              <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-500/20">
                <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" /></span>
                {peerName} is already in the call
              </p>
            )}

            {call.mediaProblem === "blocked" && (
              <div className="flex gap-3 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-200 ring-1 ring-amber-500/20">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">Camera and microphone are blocked</p>
                  <p className="mt-1 text-amber-200/80">Click the camera icon in the address bar, choose “Allow”, then try again. You can also join without them.</p>
                  <button type="button" onClick={() => void call.startMedia()} className="mt-2 inline-flex items-center gap-1.5 font-semibold text-amber-100 underline-offset-2 hover:underline">
                    <RefreshCw size={14} /> Try again
                  </button>
                </div>
              </div>
            )}
            {call.mediaProblem === "no-device" && (
              <p className="flex gap-2 rounded-xl bg-white/5 p-3 text-sm text-slate-300 ring-1 ring-white/10">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-300" />
                {call.localStream ? "No camera found - you will join with audio only." : "No camera or microphone found. You can still see and hear the other person."}
              </p>
            )}

            <button
              type="button"
              onClick={call.join}
              disabled={!!blocker}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 text-base font-bold text-white shadow-lg shadow-violet-600/30 transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-400 disabled:shadow-none"
            >
              <Video size={20} /> Join call
            </button>
            {blocker && <p className="text-center text-sm text-slate-400">{blocker}</p>}

            <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck size={14} /> Private &amp; encrypted - video goes directly between you and {isDoctor ? "your patient" : "your doctor"}. Nothing is recorded.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// 2. IN CALL
// ---------------------------------------------------------------------------------------------
const STATUS_TEXT: Record<CallStatus, string> = {
  lobby: "",
  waiting: "Waiting",
  connecting: "Connecting…",
  connected: "Connected",
  reconnecting: "Reconnecting…",
  ended: "Ended",
};

/** "04:07" or "1:02:09" since the call connected. */
function useTimer(since: number | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!since) return "00:00";
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return hh ? `${hh}:${two(mm)}:${two(ss)}` : `${two(mm)}:${two(ss)}`;
}

function InCall({ session, call, peerName }: { session: VideoSession; call: Call; peerName: string }) {
  const timer = useTimer(call.connectedAt);
  const connected = call.status === "connected";
  const remoteHasVideo = !!call.remoteStream?.getVideoTracks().length;
  const showRemoteVideo = connected && remoteHasVideo && (call.peerMedia.video || call.peerMedia.screen);
  const myName = session.role === "doctor" ? session.doctor.name : session.patient.name;
  // Shape of my own camera picture (16:9 on laptops, upright on phones) for the small view.
  const [selfRatio, setSelfRatio] = useState(16 / 9);
  const onSelfSize = useCallback((w: number, h: number) => setSelfRatio(w / h), []);

  // Shape of the other person's video and of the call area. When both are wide (or both are
  // upright) the video fills the area; when they differ it is shown whole, so no face is cut.
  const [remoteRatio, setRemoteRatio] = useState(16 / 9);
  const onRemoteSize = useCallback((w: number, h: number) => setRemoteRatio(w / h), []);
  const stageRef = useRef<HTMLElement>(null);
  const [stageRatio, setStageRatio] = useState(16 / 9);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => el.clientHeight && setStageRatio(el.clientWidth / el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fillStage = !call.peerMedia.screen && remoteRatio >= 1 === stageRatio >= 1;

  // Chat: panel open/closed, unread messages from the other person, and a pop-up for new ones.
  const [chatOpen, setChatOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const peerCount = call.messages.filter((m) => !m.mine).length;
  const unread = chatOpen ? 0 : peerCount - seen;
  useEffect(() => {
    if (chatOpen) setSeen(peerCount);
  }, [chatOpen, peerCount]);
  const lastPeer = [...call.messages].reverse().find((m) => !m.mine);
  useEffect(() => {
    if (!lastPeer || chatOpen) return;
    toast(`${lastPeer.name}: ${lastPeer.text ?? "sent a photo"}`, { icon: "💬", id: `chat-${lastPeer.id}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastPeer?.id]);

  // Text in the middle of the screen when there is no video to show.
  const centreText =
    call.status === "waiting"
      ? call.peerPresent
        ? `Connecting to ${peerName}…`
        : `Waiting for ${peerName} to join…`
      : call.status === "connecting"
        ? `Connecting to ${peerName}…`
        : call.status === "reconnecting"
          ? "Connection interrupted - reconnecting…"
          : `${peerName}'s camera is off`;

  const dotColor = connected ? "bg-emerald-400" : call.status === "reconnecting" ? "bg-amber-400" : "bg-slate-400";

  return (
    <div className="flex h-dvh flex-col bg-slate-950 text-white">
      {/* Top bar: who, timer, connection state */}
      <header className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="truncate font-semibold">{peerName}</p>
          <p className="flex items-center gap-2 text-xs text-slate-400">
            <span className={`h-2 w-2 rounded-full ${dotColor}`} /> {STATUS_TEXT[call.status]}
            {connected && <span className="font-mono text-slate-300">· {timer}</span>}
          </p>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-xs text-slate-300 ring-1 ring-white/10 sm:inline-flex">
          <ShieldCheck size={14} className="text-emerald-400" /> Encrypted · not recorded
        </span>
      </header>

      {/* Stage */}
      <div className="flex min-h-0 flex-1 gap-3 px-2 pb-2 sm:px-4">
      <main ref={stageRef} className="relative min-w-0 flex-1 overflow-hidden rounded-3xl bg-slate-950 ring-1 ring-white/10">
        <OrientationTip />
        {/* The remote <video> stays mounted so the other person's AUDIO keeps playing even when
            their camera is off (it is just hidden behind the avatar). */}
        {/* Mixed devices are handled without cutting faces:
            - same shape (laptop-laptop, phone-phone): the video FILLS the call area;
            - different shape (a phone held upright, seen on a laptop - or the reverse): the WHOLE
              video is shown, with plain dark space beside it;
            - a shared screen is always shown whole. */}
        {call.remoteStream && (
          <StreamVideo
            stream={call.remoteStream}
            contain={!fillStage}
            onSize={onRemoteSize}
            className={showRemoteVideo ? "" : "invisible"}
          />
        )}

        {!showRemoteVideo && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-4 px-6 text-center">
              <div className="relative">
                {(call.status === "waiting" || call.status === "connecting") && (
                  <span className="absolute inset-0 animate-ping rounded-full bg-violet-500/30" />
                )}
                <Avatar name={peerName} />
              </div>
              <p className="text-base text-slate-300 sm:text-lg">{centreText}</p>
              {call.status === "waiting" && !call.peerPresent && (
                <p className="max-w-sm text-sm text-slate-500">They will see a “Join video call” button. You can keep this screen open.</p>
              )}
            </div>
          </div>
        )}

        {/* The other person is muted / presenting */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          {connected && !call.peerMedia.audio && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs backdrop-blur"><MicOff size={13} className="text-rose-400" /> {peerName} is muted</span>
          )}
          {connected && call.peerMedia.screen && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-600/90 px-3 py-1.5 text-xs font-semibold"><MonitorUp size={13} /> {peerName} is presenting</span>
          )}
        </div>

        {/* You are presenting */}
        {call.media.screen && (
          <div className="absolute inset-x-0 top-3 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold shadow-lg">
              <MonitorUp size={16} /> You are presenting
              <button type="button" onClick={() => void call.stopScreenShare()} className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs hover:bg-white/30">Stop</button>
            </span>
          </div>
        )}

        {/* Self view (picture-in-picture) - drag it anywhere */}
        <DraggablePip ratio={call.media.screen ? 16 / 9 : selfRatio}>
          {call.media.screen ? (
            <StreamVideo stream={call.screenStream} muted contain />
          ) : call.media.video && call.localStream?.getVideoTracks().length ? (
            <StreamVideo stream={call.localStream} muted mirror={call.facing === "user"} onSize={onSelfSize} />
          ) : (
            <div className="grid h-full place-items-center"><Avatar name={myName} size="sm" /></div>
          )}
          <span className="pointer-events-none absolute bottom-1.5 left-2 flex items-center gap-1 text-[11px] font-semibold text-white drop-shadow">
            You {!call.media.audio && <MicOff size={11} className="text-rose-400" />}
          </span>
        </DraggablePip>
      </main>
      {chatOpen && (
        <ChatPanel messages={call.messages} peerName={peerName} onSend={call.sendChat} onClose={() => setChatOpen(false)} />
      )}
      </div>

      {/* Controls */}
      <footer className="flex items-start justify-center gap-3 px-4 pb-5 pt-2 sm:gap-5">
        <ControlButton onClick={call.toggleMic} active={call.media.audio} label={call.media.audio ? "Mute" : "Unmute"} disabled={!call.localStream?.getAudioTracks().length}>
          {call.media.audio ? <Mic size={20} /> : <MicOff size={20} />}
        </ControlButton>
        <ControlButton onClick={call.toggleCamera} active={call.media.video} label={call.media.video ? "Stop video" : "Start video"} disabled={!call.localStream?.getVideoTracks().length}>
          {call.media.video ? <Video size={20} /> : <VideoOff size={20} />}
        </ControlButton>
        {call.canSwitchCamera && (
          <ControlButton onClick={() => void call.switchCamera()} active label={call.facing === "user" ? "Back camera" : "Front camera"} disabled={call.media.screen}>
            <SwitchCamera size={20} />
          </ControlButton>
        )}
        {call.canShareScreen && (
          <ControlButton
            onClick={() => void (call.media.screen ? call.stopScreenShare() : call.startScreenShare())}
            active={!call.media.screen}
            label={call.media.screen ? "Stop sharing" : "Share screen"}
          >
            {call.media.screen ? <MonitorOff size={20} /> : <MonitorUp size={20} />}
          </ControlButton>
        )}
        <div className="relative">
          <ControlButton onClick={() => setChatOpen((o) => !o)} active={!chatOpen} label="Chat">
            <MessageSquare size={20} />
          </ControlButton>
          {unread > 0 && (
            <span className="pointer-events-none absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-bold">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </div>
        <ControlButton onClick={call.leave} danger label="End call">
          <PhoneOff size={22} />
        </ControlButton>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// 3. ENDED
// ---------------------------------------------------------------------------------------------
function Ended({ session, connectedAt, onRejoin }: { session: VideoSession; connectedAt: number | null; onRejoin: () => void }) {
  const navigate = useNavigate();
  const isDoctor = session.role === "doctor";
  const [endedAt] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const minutes = connectedAt ? Math.max(1, Math.round((endedAt - connectedAt) / 60000)) : 0;

  /** Doctor: completing the consultation creates the bill and lets them write the prescription. */
  async function complete() {
    setBusy(true);
    try {
      await api.patch(`/appointments/${session.appointmentId}/status`, { status: "Completed" });
      toast.success("Consultation completed - you can add the prescription now.");
      navigate("/doctor/appointments");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-slate-950 px-4 text-white">
      <div className="w-full max-w-md space-y-6 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white/10"><PhoneOff size={28} /></span>
        <div>
          <h1 className="text-2xl font-bold">Call ended</h1>
          <p className="mt-1 text-slate-400">
            {minutes ? `Duration: about ${minutes} minute${minutes > 1 ? "s" : ""}` : "The call did not connect."}
          </p>
        </div>
        <div className="space-y-3">
          {isDoctor && session.status === "Confirmed" && minutes > 0 && (
            <button type="button" onClick={() => void complete()} disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 font-semibold transition hover:bg-emerald-500 disabled:opacity-60">
              <CheckCircle2 size={18} /> {busy ? "Saving…" : "Mark consultation as completed"}
            </button>
          )}
          {session.canJoin && (
            <button type="button" onClick={onRejoin} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white/10 font-semibold transition hover:bg-white/20">
              <RefreshCw size={18} /> Rejoin call
            </button>
          )}
          <Link to={isDoctor ? "/doctor/appointments" : "/patient/appointments"} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-slate-300 transition hover:bg-white/5">
            <ArrowLeft size={18} /> Back to appointments
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Shown when the consultation cannot be opened (wrong id, not yours, not a video visit...). */
function ErrorScreen({ message }: { message: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-950 px-4 text-white">
      <div className="max-w-sm space-y-4 text-center">
        <AlertTriangle size={36} className="mx-auto text-amber-400" />
        <p className="text-lg font-semibold">{message}</p>
        <Link to="/home" className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white">
          <ArrowLeft size={16} /> Go back
        </Link>
      </div>
    </div>
  );
}
