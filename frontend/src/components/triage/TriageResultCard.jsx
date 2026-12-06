import { Link } from "react-router-dom";
import { AlertTriangle, Stethoscope } from "lucide-react";
import { URGENCY_META, clinicLinkFor, formatTriageDate, petDisplayName } from "./triageUtils";

function BulletSection({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className="mt-5">
      <h3 className="text-sm font-semibold text-petcare-heading">{title}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-petcare-heading/80 marker:text-petcare-secondary">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Full triage guidance for one session.
 *
 * `showSymptoms` adds the pet, date and the owner's reported symptoms (used for history).
 * `bare` drops the outer border and padding so the card can sit inside a modal.
 */
export default function TriageResultCard({ result, showSymptoms = false, bare = false }) {
  const meta = URGENCY_META[result.urgency] ?? URGENCY_META.ROUTINE;
  const Icon = meta.icon;
  const name = petDisplayName(result);
  const heading = result.petName ? `${result.petName}’s triage guidance` : `${result.species} triage guidance`;

  return (
    <article
      aria-label={heading}
      className={bare ? "" : `rounded-xl border bg-petcare-card p-5 md:p-6 ${meta.border}`}
    >
      {showSymptoms && (
        <header className="mb-4">
          <p className="text-base font-semibold text-petcare-heading">
            {name}
            {result.petName && result.species ? ` · ${result.species}` : ""}
          </p>
          <p className="mt-1 text-sm text-petcare-heading/60">{formatTriageDate(result.createdAt)}</p>
        </header>
      )}

      {!showSymptoms && (
        <p className="text-xs font-medium uppercase tracking-wide text-petcare-heading/60">{heading}</p>
      )}

      <span
        className={`mt-2 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-bold ${meta.badge}`}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
        {meta.label}
      </span>

      <h2 className="mt-4 text-2xl font-bold leading-tight text-petcare-heading">{meta.headline}</h2>
      <p className="mt-3 text-base leading-relaxed text-petcare-heading/80">{result.summary}</p>

      {showSymptoms && (
        <section className="mt-5">
          <h3 className="text-sm font-semibold text-petcare-heading">Reported symptoms</h3>
          <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-petcare-heading/80">
            {result.symptoms}
          </p>
          {result.duration && (
            <p className="mt-1 text-xs text-petcare-heading/60">Duration: {result.duration}</p>
          )}
        </section>
      )}

      <BulletSection title="What may be going on" items={result.possibleCauses} />
      <BulletSection title="What you can do now" items={result.immediateActions} />

      {result.redFlags?.length > 0 && (
        <section className="mt-5 rounded-lg bg-triage-emergency-bg/60 p-4" aria-label="Warning signs">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-triage-emergency-text">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Go to an emergency clinic right away if you see
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-triage-emergency-text marker:text-triage-emergency-text">
            {result.redFlags.map((flag) => (
              <li key={flag}>{flag}</li>
            ))}
          </ul>
        </section>
      )}

      {result.recommendedSpecialty && (
        <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-petcare-sage px-3 py-1.5 text-xs font-medium text-petcare-heading">
          <Stethoscope className="h-3.5 w-3.5 text-petcare-secondary" aria-hidden="true" />
          Suggested care: {result.recommendedSpecialty}
        </p>
      )}

      <Link
        to={clinicLinkFor(result)}
        className="mt-5 flex w-full items-center justify-center rounded-lg bg-petcare-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-petcare-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2"
      >
        {meta.ctaLabel}
      </Link>

      {result.disclaimer && (
        <p className="mt-4 rounded-lg bg-petcare-sage px-4 py-3 text-xs leading-relaxed text-petcare-heading/80">
          {result.disclaimer}
        </p>
      )}
    </article>
  );
}
