import { inputClass } from "../ui/FormStyles";

export function Card({ title, subtitle, className = "", children }) {
  return (
    <section
      className={`rounded-2xl border border-petcare-border bg-petcare-card p-5 md:p-6 ${className}`}
    >
      {title && <h2 className="text-xl font-semibold text-petcare-heading">{title}</h2>}
      {subtitle && <p className="mt-1 text-xs text-petcare-heading/60">{subtitle}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

/** Currency input with a ₱ prefix. Forwards id / aria-* props to the underlying <input>. */
export function FeeInput({ invalid, ...props }) {
  return (
    <div className="relative">
      <span
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-petcare-heading/70"
        aria-hidden="true"
      >
        ₱
      </span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="650.00"
        {...props}
        className={inputClass(invalid, "pl-8")}
      />
    </div>
  );
}
