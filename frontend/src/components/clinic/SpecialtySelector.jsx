import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { inputClass } from "../ui/FormStyles";

const CANONICAL_SPECIALTIES = [
  "General Practice",
  "Emergency Care",
  "Internal Medicine",
  "Dermatology",
  "Orthopedics",
  "Ophthalmology",
  "Surgery",
  "Dentistry",
  "Vaccination & Preventive Care",
  "Exotic Pets",
  "Cardiology",
  "Diagnostics & Imaging",
];

const SPECIALTY_ALIASES = {
  "Emergency Care": ["emergency", "er", "urgent care", "critical care", "24/7 emergency", "trauma"],
  "General Practice": ["general", "gp", "checkup", "check-up", "wellness", "primary care", "consultation"],
  Dermatology: ["skin", "skin care", "allergy", "allergies", "coat", "fur", "itch"],
  Dentistry: ["dental", "teeth", "oral", "oral care", "tooth"],
  "Vaccination & Preventive Care": [
    "vaccine",
    "vaccines",
    "vaccination",
    "vaccinations",
    "deworming",
    "immunization",
    "preventive",
    "shots",
  ],
  Surgery: ["surgical", "spay", "neuter", "spay and neuter", "operation"],
  "Internal Medicine": ["internal", "gastro", "gastroenterology", "chronic care"],
  Orthopedics: ["orthopedic", "bone", "bones", "joint", "joints", "fracture", "lameness"],
  Ophthalmology: ["eye", "eyes", "vision", "ocular"],
  Cardiology: ["heart", "cardiac"],
  "Exotic Pets": ["exotic", "exotics", "avian", "bird", "birds", "rabbit", "reptile", "pocket pets"],
  "Diagnostics & Imaging": [
    "diagnostic",
    "diagnostics",
    "xray",
    "x-ray",
    "ultrasound",
    "lab",
    "laboratory",
    "blood test",
  ],
};

const FILLER_WORDS = new Set([
  "pet",
  "pets",
  "care",
  "clinic",
  "vet",
  "veterinary",
  "medicine",
  "service",
  "services",
]);
const CANONICAL_BY_KEY = new Map();

function ideaKey(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

Object.entries(SPECIALTY_ALIASES).forEach(([canonical, aliases]) => {
  [canonical, ...aliases].forEach((alias) => CANONICAL_BY_KEY.set(ideaKey(alias), canonical));
});

function canonicalFor(value) {
  const key = ideaKey(value);
  const direct = CANONICAL_BY_KEY.get(key);
  if (direct) return direct;
  const withoutFillers = key
    .split(" ")
    .filter((word) => !FILLER_WORDS.has(word))
    .join(" ");
  return CANONICAL_BY_KEY.get(withoutFillers) ?? null;
}

function singularize(word) {
  if (word === "species" || word === "series") return word;
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function customSignature(value) {
  const tokens = ideaKey(value)
    .split(" ")
    .filter((word) => !FILLER_WORDS.has(word))
    .map(singularize)
    .filter(Boolean);
  const uniqueTokens = [...new Set(tokens)].sort();
  return { root: uniqueTokens.join(" "), tokens: uniqueTokens };
}

function sameSignature(left, right) {
  return (
    left.root !== "" &&
    (left.root === right.root ||
      (left.tokens.length === right.tokens.length &&
        left.tokens.every((token, index) => token === right.tokens[index])))
  );
}

function findMatch(draft, selected) {
  const canonical = canonicalFor(draft);
  if (canonical) {
    const existing = selected.find((tag) => canonicalFor(tag) === canonical);
    return {
      tag: existing ?? canonical,
      message: existing
        ? `This is already covered by ${existing}.`
        : `This term matches the canonical specialty ${canonical}.`,
    };
  }

  const signature = customSignature(draft);
  if (!signature.root) {
    return { message: "Enter a specialty name, not only filler words." };
  }
  const existing = selected.find((tag) => sameSignature(signature, customSignature(tag)));
  return existing
    ? { tag: existing, message: `This is too similar to the selected specialty ${existing}.` }
    : null;
}

function formatCustomTag(value) {
  const cleaned = value
    .trim()
    .replace(/[.,!?;:]+/g, " ")
    .replace(/\s+/g, " ");
  return cleaned
    .split(" ")
    .filter(Boolean)
    .map((word) =>
      word
        .split(/([-'])/)
        .map((part) =>
          part === "-" || part === "'"
            ? part
            : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase(),
        )
        .join(""),
    )
    .join(" ");
}

export default function SpecialtySelector({
  value = [],
  onChange,
  max = 5,
  disabled = false,
  id = "clinic-specialties",
  "aria-invalid": fieldInvalid,
  "aria-describedby": fieldDescribedBy,
}) {
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState("");
  const selected = Array.isArray(value) ? value : [];
  const atLimit = selected.length >= max;
  const match = draft.trim() ? findMatch(draft, selected) : null;
  const messageId = match ? `${id}-warning` : localError ? `${id}-local-error` : null;
  const describedBy = [fieldDescribedBy, `${id}-help`, messageId].filter(Boolean).join(" ");
  const matchAlreadySelected =
    match?.tag &&
    selected.some((tag) => {
      const matchCanonical = canonicalFor(match.tag);
      return matchCanonical
        ? canonicalFor(tag) === matchCanonical
        : sameSignature(customSignature(tag), customSignature(match.tag));
    });

  const addCustom = () => {
    if (disabled || atLimit || !draft.trim() || match) return;
    const tag = formatCustomTag(draft);
    if (!tag || tag.length > 40) {
      setLocalError("Each specialty must be between 1 and 40 characters.");
      return;
    }
    onChange([...selected, tag]);
    setDraft("");
    setLocalError("");
  };

  const useMatchedTag = () => {
    if (!match?.tag) return;
    if (!matchAlreadySelected && !atLimit) onChange([...selected, match.tag]);
    setDraft("");
    setLocalError("");
  };

  const toggleCanonical = (canonical) => {
    const selectedIndex = selected.findIndex((tag) => canonicalFor(tag) === canonical);
    if (selectedIndex >= 0) {
      onChange(selected.filter((_, index) => index !== selectedIndex));
    } else if (!atLimit) {
      onChange([...selected, canonical]);
    }
  };

  return (
    <div>
      {selected.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-2" aria-label="Selected specialties">
          {selected.map((tag, index) => (
            <li
              key={`${tag}-${index}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-petcare-sage py-1 pl-3 pr-1.5 text-xs font-medium text-petcare-heading"
            >
              {tag}
              <button
                type="button"
                onClick={() => onChange(selected.filter((_, itemIndex) => itemIndex !== index))}
                disabled={disabled}
                aria-label={`Remove ${tag}`}
                className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-petcare-border disabled:opacity-50"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={draft}
          disabled={disabled || atLimit}
          maxLength={40}
          placeholder={atLimit ? `Maximum of ${max} specialties` : "Add a custom specialty"}
          aria-invalid={fieldInvalid || Boolean(localError || match) ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => {
            setDraft(event.target.value);
            setLocalError("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addCustom();
            }
          }}
          className={inputClass(Boolean(fieldInvalid || localError || match))}
        />
        <button
          type="button"
          onClick={addCustom}
          disabled={disabled || atLimit || !draft.trim() || Boolean(match)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-petcare-border bg-petcare-card px-3.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add
        </button>
      </div>

      {match?.message && (
        <div
          id={messageId}
          role="status"
          className="mt-2 flex flex-wrap items-center gap-2 text-xs text-amber-900"
        >
          <span>{match.message}</span>
          {match.tag && (
            <button
              type="button"
              onClick={useMatchedTag}
              disabled={disabled || (!matchAlreadySelected && atLimit)}
              className="font-semibold underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Use {match.tag}
            </button>
          )}
        </div>
      )}

      {localError && (
        <p id={messageId} role="alert" className="mt-2 text-xs text-red-700">
          {localError}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Common specialties">
        {CANONICAL_SPECIALTIES.map((specialty) => {
          const selectedCanonical = selected.some((tag) => canonicalFor(tag) === specialty);
          const chipDisabled = disabled || (!selectedCanonical && atLimit);
          return (
            <button
              key={specialty}
              type="button"
              aria-pressed={selectedCanonical}
              disabled={chipDisabled}
              onClick={() => toggleCanonical(specialty)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary disabled:cursor-not-allowed disabled:opacity-45 ${
                selectedCanonical
                  ? "border-petcare-primary bg-petcare-primary text-white"
                  : "border-petcare-border bg-petcare-card text-petcare-heading hover:bg-petcare-sage"
              }`}
            >
              {selectedCanonical && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              {specialty}
            </button>
          );
        })}
      </div>

      <p id={`${id}-help`} className="mt-2 text-xs text-petcare-heading/60">
        Choose up to {max} specialties. Synonyms are matched to canonical labels.
      </p>
    </div>
  );
}
