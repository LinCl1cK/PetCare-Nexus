import { useState } from "react";
import { Plus, X } from "lucide-react";
import { MAX_SPECIALTIES } from "./clinicUtils";
import { inputClass } from "../ui/FormStyles";

/** Tag input for up to five specialties (each 1–40 characters). */
export default function SpecialtiesInput({ id, value, onChange, error }) {
  const [draft, setDraft] = useState("");
  const [localError, setLocalError] = useState("");
  const atLimit = value.length >= MAX_SPECIALTIES;

  const add = () => {
    const tag = draft.trim();
    if (!tag) return;
    if (tag.length > 40) {
      setLocalError("Each specialty must be 40 characters or fewer.");
      return;
    }
    if (value.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
      setLocalError("That specialty is already added.");
      return;
    }
    if (atLimit) {
      setLocalError(`You can add up to ${MAX_SPECIALTIES} specialties.`);
      return;
    }
    onChange([...value, tag]);
    setDraft("");
    setLocalError("");
  };

  const message = error || localError;

  return (
    <div>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={draft}
          disabled={atLimit}
          maxLength={40}
          placeholder={atLimit ? "Maximum reached" : "e.g. Dermatology"}
          aria-invalid={message ? true : undefined}
          aria-describedby={`${id}-help`}
          onChange={(event) => {
            setDraft(event.target.value);
            setLocalError("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              add();
            }
          }}
          className={inputClass(Boolean(message))}
        />
        <button
          type="button"
          onClick={add}
          disabled={atLimit || !draft.trim()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-petcare-border bg-petcare-card px-3.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add
        </button>
      </div>

      {value.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Selected specialties">
          {value.map((tag) => (
            <li
              key={tag}
              className="inline-flex items-center gap-1.5 rounded-full bg-petcare-sage py-1 pl-3 pr-1.5 text-xs font-medium text-petcare-heading"
            >
              {tag}
              <button
                type="button"
                onClick={() => onChange(value.filter((item) => item !== tag))}
                aria-label={`Remove ${tag}`}
                className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-petcare-border"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p
        id={`${id}-help`}
        role={message ? "alert" : undefined}
        className={`mt-1.5 text-xs ${message ? "text-red-700" : "text-petcare-heading/60"}`}
      >
        {message || `Optional. Up to ${MAX_SPECIALTIES}; press Enter to add.`}
      </p>
    </div>
  );
}
