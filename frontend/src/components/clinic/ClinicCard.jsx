import { Clock, MapPin } from "lucide-react";
import { formatDistance, formatPeso, todayHoursLabel } from "./clinicUtils";

export function OpenPill({ isOpenNow }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
        isOpenNow ? "bg-emerald-100 text-emerald-800" : "bg-petcare-border text-petcare-heading/70"
      }`}
    >
      {isOpenNow ? "Open now" : "Closed"}
    </span>
  );
}

export default function ClinicCard({ clinic, selected = false, onSelect }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect?.(clinic)}
        aria-pressed={selected}
        className={`w-full rounded-xl border bg-petcare-card p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary ${
          selected
            ? "border-petcare-secondary bg-petcare-sage/40 shadow-sm ring-1 ring-petcare-secondary"
            : "border-petcare-border hover:border-petcare-secondary/60"
        }`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
              selected ? "bg-petcare-primary text-white" : "bg-petcare-sage text-petcare-secondary"
            }`}
            aria-hidden="true"
          >
            <MapPin className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold leading-snug text-petcare-heading">{clinic.name}</h3>
            <p className="mt-0.5 text-sm text-petcare-heading/60">{formatDistance(clinic.distanceKm)} away</p>
          </div>
          <span className="shrink-0 text-sm font-semibold text-petcare-primary">
            {formatPeso(clinic.consultationFee)}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <OpenPill isOpenNow={clinic.isOpenNow} />
          <span className="inline-flex items-center gap-1.5 text-xs text-petcare-heading/70">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {todayHoursLabel(clinic.openingHours)}
          </span>
        </div>

        <p className="mt-3 text-sm text-petcare-heading/80">{clinic.address}</p>

        {clinic.specialties?.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {clinic.specialties.map((specialty) => (
              <li
                key={specialty}
                className="rounded-full bg-petcare-sage px-3 py-1 text-xs font-medium text-petcare-heading"
              >
                {specialty}
              </li>
            ))}
          </ul>
        )}
      </button>
    </li>
  );
}
