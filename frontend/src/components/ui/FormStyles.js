export function inputClass(invalid = false, extra = "") {
  return `block w-full rounded-lg border bg-petcare-card px-3.5 py-3 text-sm text-petcare-heading placeholder:text-petcare-heading/50 transition focus:outline-none focus:ring-2 focus:ring-petcare-secondary/40 disabled:cursor-not-allowed disabled:bg-petcare-sage/60 ${
    invalid ? "border-red-600" : "border-petcare-border"
  } ${extra}`;
}

export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-petcare-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-petcare-secondary disabled:cursor-not-allowed disabled:opacity-60";

export const btnOutline =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-5 py-3 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:cursor-not-allowed disabled:opacity-60";

export const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60";
