import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import TriageResultCard from "./TriageResultCard";

/** Read-only view of a past triage session: full result card plus a Close action. */
export default function TriageDetailModal({ session, onClose }) {
  const closeRef = useRef(null);

  useEffect(() => {
    if (!session) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [session, onClose]);

  if (!session) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-petcare-heading/50 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="triage-detail-title"
        className="max-h-[90dvh] w-full min-w-0 overflow-y-auto rounded-t-2xl bg-petcare-card p-6 shadow-2xl sm:max-w-xl sm:rounded-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id="triage-detail-title" className="text-2xl font-bold text-petcare-primary">
            Triage history
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close triage details"
            className="-mr-1.5 -mt-1.5 rounded-lg p-2 text-petcare-heading transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <TriageResultCard result={session} showSymptoms bare />

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full rounded-lg border border-petcare-border bg-petcare-card px-5 py-3 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary"
        >
          Close
        </button>
      </div>
    </div>
  );
}
