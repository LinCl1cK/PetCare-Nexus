import { DAYS } from "./clinicUtils";

const timeClass = (invalid) =>
  `block w-full min-w-0 rounded-lg border bg-petcare-card px-3 py-2.5 text-center text-sm font-medium text-petcare-heading focus:outline-none focus:ring-2 focus:ring-petcare-secondary/40 disabled:cursor-not-allowed ${
    invalid ? "border-red-600" : "border-petcare-border"
  }`;

function ClosedSwitch({ checked, label, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${label} closed`}
      onClick={() => onChange(!checked)}
      className="flex shrink-0 items-center gap-2 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary/50"
    >
      <span
        className={`relative inline-block h-6 w-11 rounded-full transition-colors ${
          checked ? "bg-petcare-secondary" : "bg-petcare-border"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            checked ? "left-[22px]" : "left-0.5"
          }`}
        />
      </span>
      <span className="text-xs text-petcare-heading/60">Closed</span>
    </button>
  );
}

/** Seven-day opening hours editor with a Closed switch per day. `hours` is keyed by day name. */
export default function OpeningHoursEditor({ hours, onChange, errors = {} }) {
  const update = (key, patch) => {
    const current = hours[key];
    let next = { ...current, ...patch };
    if (patch.closed === false) {
      next = { ...next, open: current.open || "08:00", close: current.close || "17:00" };
    }
    onChange({ ...hours, [key]: next });
  };

  return (
    <div className="space-y-3">
      {DAYS.map(({ key, label, short }) => {
        const day = hours[key];
        const error = errors[key];
        return (
          <div key={key}>
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="w-10 shrink-0 text-sm font-medium text-petcare-heading sm:w-12">
                <span aria-hidden="true">{short}</span>
                <span className="sr-only">{label}</span>
              </span>

              {day.closed ? (
                <div className="flex h-[42px] min-w-0 flex-1 items-center justify-center rounded-lg bg-petcare-sage/70 text-sm font-medium text-petcare-heading/70">
                  Closed
                </div>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <input
                    type="time"
                    value={day.open ?? ""}
                    onChange={(event) => update(key, { open: event.target.value })}
                    aria-label={`${label} opening time`}
                    aria-invalid={error ? true : undefined}
                    className={timeClass(Boolean(error))}
                  />
                  <span className="text-petcare-heading/50" aria-hidden="true">
                    –
                  </span>
                  <input
                    type="time"
                    value={day.close ?? ""}
                    onChange={(event) => update(key, { close: event.target.value })}
                    aria-label={`${label} closing time`}
                    aria-invalid={error ? true : undefined}
                    className={timeClass(Boolean(error))}
                  />
                </div>
              )}

              <ClosedSwitch
                checked={day.closed}
                label={label}
                onChange={(closed) => update(key, { closed })}
              />
            </div>
            {error && (
              <p role="alert" className="ml-12 mt-1 text-xs text-red-700">
                {error}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
