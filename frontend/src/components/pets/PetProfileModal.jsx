import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import Modal from "../ui/Modal";
import { btnOutline, btnPrimary } from "../ui/FormStyles";
import PetAvatar from "./PetAvatar";
import { formatAge, formatBirthDate, formatWeight } from "./petUtils";

function PetProfileBody({ pet, onEdit }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleCopy = async () => {
    clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(pet.petvaxShareCode);
      setCopied(true);
      setCopyFailed(false);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };

  const hasCode = Boolean(pet.petvaxShareCode);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <PetAvatar species={pet.species} />
        <div className="min-w-0">
          <p className="text-xl font-semibold">{pet.name}</p>
          <p className="mt-0.5 text-sm text-petcare-heading/70">
            {pet.species} · {pet.breed}
          </p>
          <p className="text-sm text-petcare-heading/70">
            {formatAge(pet.birthDate)} · {formatWeight(pet.weightKg)}
          </p>
        </div>
      </div>

      <section className="rounded-xl bg-petcare-sage p-5" aria-labelledby="pet-health-summary">
        <h3 id="pet-health-summary" className="text-lg font-semibold">
          Health summary
        </h3>
        <p className="mt-3 text-sm font-medium">
          {hasCode ? "PetVax code added" : "No PetVax code yet"}
        </p>
        <p className="mt-2 text-sm text-petcare-heading/70">
          Born {formatBirthDate(pet.birthDate)}
        </p>
      </section>

      <section aria-labelledby="pet-allergies">
        <h3 id="pet-allergies" className="text-lg font-semibold">
          Allergies &amp; health notes
        </h3>
        <p className="mt-3 whitespace-pre-line text-sm text-petcare-heading/70">
          {pet.healthNotes || "No allergies or health notes recorded yet."}
        </p>
      </section>

      <section
        className="rounded-xl border border-petcare-border bg-petcare-canvas p-4"
        aria-labelledby="pet-petvax"
      >
        <p id="pet-petvax" className="text-xs text-petcare-heading/60">
          PetVax code
        </p>
        {hasCode ? (
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="break-all text-lg font-semibold tracking-wide">{pet.petvaxShareCode}</p>
            <button
              type="button"
              onClick={handleCopy}
              className={`${btnOutline} !px-4 !py-2.5 sm:min-w-[11rem]`}
            >
              {copied ? (
                <Check className="h-4 w-4 text-petcare-secondary" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy code"}
            </button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-petcare-heading/70">
            Add a PetVax share code to connect a vaccination record.
          </p>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {copied ? "PetVax code copied to clipboard" : ""}
        </p>
        {copyFailed && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            Couldn’t copy automatically. Select the code and copy it manually.
          </p>
        )}
      </section>

      <section aria-labelledby="pet-triage">
        <h3 id="pet-triage" className="text-lg font-semibold">
          Recent triage checks
        </h3>
        <p className="mt-3 text-sm text-petcare-heading/70">
          No triage checks yet. Results from AI tele-triage will appear here.
        </p>
        <p className="mt-3 text-xs text-petcare-heading/60">Triage guidance is not a diagnosis.</p>
      </section>

      <button type="button" onClick={onEdit} className={`${btnPrimary} w-full`}>
        Edit Pet
      </button>
    </div>
  );
}

export default function PetProfileModal({ open, pet, onClose, onEdit }) {
  return (
    <Modal
      open={open && Boolean(pet)}
      onClose={onClose}
      titleId="pet-profile-title"
      title={`${pet?.name ?? "Pet"}’s pet profile`}
    >
      {pet && <PetProfileBody pet={pet} onEdit={() => onEdit(pet)} />}
    </Modal>
  );
}
