import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

const SIZES = {
  sm: "max-w-[520px]",
  md: "max-w-[640px]",
};

/**
 * Accessible modal dialog: portal, scroll lock, Escape to close, focus trap and focus restore.
 * Children are only mounted while `open` is true, so form state resets on every open.
 */
export default function Modal({
  open,
  onClose,
  title,
  titleId,
  subtitle,
  size = "md",
  dismissible = true,
  children,
}) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;

    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const node = dialogRef.current;
    const preferred = node?.querySelector("[data-autofocus]");
    (preferred ?? node)?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && dismissible) {
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const items = Array.from(node.querySelectorAll(FOCUSABLE));
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused && typeof previouslyFocused.focus === "function") {
        previouslyFocused.focus();
      }
    };
  }, [open, dismissible]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-petcare-heading/40"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onCloseRef.current?.();
      }}
    >
      <div
        className="flex min-h-full items-start justify-center px-4 py-24 md:py-[40px]"
        onMouseDown={(event) => {
          if (dismissible && event.target === event.currentTarget) onCloseRef.current?.();
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={`relative w-full ${SIZES[size] ?? SIZES.md} rounded-2xl border border-petcare-border bg-petcare-card p-5 text-petcare-heading shadow-xl outline-none md:p-8`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-2xl font-semibold tracking-tight md:text-[28px]">
                {title}
              </h2>
              {subtitle && <p className="mt-1 text-sm text-petcare-heading/70">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={() => onCloseRef.current?.()}
              disabled={!dismissible}
              aria-label="Close dialog"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-petcare-border bg-petcare-card text-petcare-heading transition hover:bg-petcare-sage disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
