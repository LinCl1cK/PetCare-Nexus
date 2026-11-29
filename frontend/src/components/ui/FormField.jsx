import { cloneElement } from "react";

/**
 * Label + control + inline error/hint. `children` must be a single form control element;
 * id, aria-invalid and aria-describedby are injected.
 */
export function Field({ id, label, required = false, optionalLabel, error, hint, children }) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-petcare-heading">
        {label}
        {required && <span aria-hidden="true"> *</span>}
        {optionalLabel && (
          <span className="font-normal text-petcare-heading/60"> {optionalLabel}</span>
        )}
      </label>
      {cloneElement(children, {
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
      })}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-petcare-heading/60">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
