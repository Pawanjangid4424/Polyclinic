/**
 * components/ui/Modal.tsx - generic POP-UP WINDOW (modal dialog) used across the app
 * for forms like "Add doctor" or "Write prescription".
 *
 * Features:
 * - closes with the Escape key, the X button, or a click on the dark background
 * - clicks inside the box do not close it (e.stopPropagation stops the click reaching the
 *   background)
 * - page scrolling is disabled while the modal is open
 * - three widths (sm / md / lg); long content scrolls inside the box
 */

import { useEffect } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg";
}

/** Maximum width of the box for each size option. */
const SIZES = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = "md",
}: ModalProps) {
  // While open: listen for the Escape key and lock page scrolling. The returned cleanup
  // function undoes both when the modal closes.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  // Render nothing when closed.
  if (!open) return null;

  return (
    <div
      // Dark semi-transparent overlay (bg-slate-900/50) covering the screen below the top bar;
      // z-[100] keeps it above everything.
      className="fixed inset-x-0 bottom-0 top-[72px] z-[100] flex items-start justify-center bg-slate-900/50 p-3 sm:p-4"
      style={{ animation: "var(--animate-fade-in)" }}
      onClick={onClose}
    >
      <div
        className={`relative flex max-h-[calc(100dvh-96px)] w-full flex-col ${SIZES[size]} overflow-hidden rounded-xl bg-white shadow-2xl sm:max-h-[calc(100dvh-104px)] sm:rounded-2xl`}
        style={{ animation: "var(--animate-scale-in)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* No header: show a floating round close button in the corner instead. */}
        {!title && !subtitle && (
          <button
            onClick={onClose}
            className="absolute right-3 top-3 z-20 grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white/95 text-slate-500 shadow-md transition hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X size={19} />
          </button>
        )}
        {/* Header with title, subtitle and close button. */}
        {(title || subtitle) && (
          <div className="flex shrink-0 items-start justify-between border-b border-slate-100 px-4 py-3 sm:px-6 sm:py-4">
            <div>
              {title && (
                <h2 className="text-lg font-bold text-slate-800">{title}</h2>
              )}
              {subtitle && (
                <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
              )}
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        )}
        {/* Body: scrolls on its own when the content is taller than the box. */}
        <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{children}</div>
      </div>
    </div>
  );
}
