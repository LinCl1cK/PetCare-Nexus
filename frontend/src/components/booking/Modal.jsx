import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

/** Native modal dialog: the browser supplies the focus trap, inert background and Escape key. */
export default function Modal({ title, description, busy = false, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2.5rem)] max-w-[560px] overflow-y-auto rounded-xl border border-petcare-border bg-petcare-card p-6 text-petcare-heading shadow-xl backdrop:bg-petcare-heading/20"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="text-2xl font-bold text-petcare-primary">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close dialog"
          className="-mr-1 rounded-lg p-1.5 text-petcare-primary transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary disabled:opacity-60"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      {description && <p className="mt-2 text-sm text-petcare-heading/70">{description}</p>}
      {children}
    </dialog>
  );
}
