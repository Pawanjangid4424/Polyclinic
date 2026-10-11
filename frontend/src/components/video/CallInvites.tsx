/**
 * components/video/CallInvites.tsx - "Dr. X has joined your video consultation - Join now"
 * pop-up.
 *
 * Mounted once in the portal Layout. When the other participant enters a video call (they send
 * a "ready" signal) while you are on any other page, this shows a pop-up with a Join button.
 * On the call page itself nothing is shown (the call screen handles it).
 */

import toast from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { Video, X } from "lucide-react";
import { useSignal } from "../../context/RealtimeContext";

export function CallInvites() {
  const navigate = useNavigate();
  const location = useLocation();

  useSignal((signal) => {
    if (signal.type !== "ready" || location.pathname.startsWith("/consult/")) return;
    // A "reply" means the call already knows about us - only fresh joins create a pop-up.
    if ((signal.data as { reply?: boolean } | null)?.reply) return;

    // The same id replaces an earlier pop-up for this call instead of stacking several.
    toast.custom(
      (t) => (
        <div className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-slate-900 p-4 text-white shadow-2xl ring-1 ring-white/10" style={{ animation: "var(--animate-slide-up)" }}>
          <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-violet-600">
            <span className="absolute inset-0 animate-ping rounded-full bg-violet-500/50" />
            <Video size={20} className="relative" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{signal.fromName}</p>
            <p className="text-sm text-slate-300">has joined your video consultation</p>
          </div>
          <button
            type="button"
            onClick={() => {
              toast.dismiss(t.id);
              navigate(`/consult/${signal.appointmentId}`);
            }}
            className="rounded-xl bg-violet-600 px-3 py-2 text-sm font-semibold transition hover:bg-violet-500"
          >
            Join
          </button>
          <button type="button" onClick={() => toast.dismiss(t.id)} className="rounded-lg p-1 text-slate-400 hover:text-white" aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      ),
      { id: `call-${signal.appointmentId}`, duration: 60000 }
    );
  });

  return null;
}
