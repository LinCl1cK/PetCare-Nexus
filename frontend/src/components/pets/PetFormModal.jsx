import { useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import Modal from "../ui/Modal";
import { Field } from "../ui/FormField";
import { btnOutline, btnPrimary, inputClass } from "../ui/FormStyles";
import { createPet, updatePet } from "../../services/petApi";
import { fieldErrorsFromDetails, getApiError } from "../../utils/apiErrors";
import { PETVAX_PATTERN, SPECIES_OPTIONS, isValidBirthDate, todayIso } from "./petUtils";

const FIELDS = ["name", "species", "breed", "birthDate", "weightKg", "healthNotes", "petvaxShareCode"];

const EMPTY_FORM = {
  name: "",
  species: "",
  breed: "",
  birthDate: "",
  weightKg: "",
  healthNotes: "",
  petvaxShareCode: "",
};

function toForm(pet) {
  if (!pet) return EMPTY_FORM;
  return {
    name: pet.name ?? "",
    species: pet.species ?? "",
    breed: pet.breed ?? "",
    birthDate: pet.birthDate ?? "",
    weightKg: pet.weightKg != null ? String(pet.weightKg) : "",
    healthNotes: pet.healthNotes ?? "",
    petvaxShareCode: pet.petvaxShareCode ?? "",
  };
}

function validate(form) {
  const errors = {};
  const name = form.name.trim();
  if (!name) errors.name = "Enter your pet’s name.";
  else if (name.length > 80) errors.name = "Name must be 80 characters or fewer.";

  if (!form.species.trim()) errors.species = "Choose a species.";

  const breed = form.breed.trim();
  if (!breed) errors.breed = "Enter your pet’s breed.";
  else if (breed.length > 80) errors.breed = "Breed must be 80 characters or fewer.";

  if (!isValidBirthDate(form.birthDate)) errors.birthDate = "Enter a valid birth date.";

  const weight = Number(form.weightKg);
  if (form.weightKg.trim() === "" || !Number.isFinite(weight) || weight <= 0) {
    errors.weightKg = "Enter a weight above 0.";
  } else if (weight > 200) {
    errors.weightKg = "Weight must be 200 kg or less.";
  }

  if (form.healthNotes.trim().length > 1000) {
    errors.healthNotes = "Notes must be 1,000 characters or fewer.";
  }

  const code = form.petvaxShareCode.trim().toUpperCase();
  if (code && !PETVAX_PATTERN.test(code)) errors.petvaxShareCode = "Use PV-XXXX-XXXXX";

  return errors;
}

function PetForm({ mode, pet, onClose, onSaved, onBusyChange }) {
  const isEdit = mode === "edit";
  const [form, setForm] = useState(() => toForm(pet));
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);

  const clientErrors = submitted ? validate(form) : {};
  const errors = { ...serverErrors, ...clientErrors };
  const hasFieldErrors = Object.keys(errors).length > 0;

  const speciesOptions =
    form.species && !SPECIES_OPTIONS.includes(form.species)
      ? [...SPECIES_OPTIONS, form.species]
      : SPECIES_OPTIONS;

  const setField = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    setBanner("");
    if (Object.keys(validate(form)).length > 0) return;

    const payload = {
      name: form.name.trim(),
      species: form.species.trim(),
      breed: form.breed.trim(),
      birthDate: form.birthDate,
      weightKg: Number(form.weightKg),
      healthNotes: form.healthNotes.trim(),
      petvaxShareCode: form.petvaxShareCode.trim().toUpperCase(),
    };

    setSaving(true);
    onBusyChange(true);
    try {
      const saved = isEdit ? await updatePet(pet.petId, payload) : await createPet(payload);
      onSaved(saved);
    } catch (error) {
      const apiError = getApiError(error);
      const mapped = {};
      if (apiError.status === 422) {
        const raw = fieldErrorsFromDetails(apiError.details);
        FIELDS.forEach((field) => {
          if (raw[field]) mapped[field] = raw[field];
        });
      }
      setServerErrors(mapped);
      if (Object.keys(mapped).length === 0) setBanner(apiError.message);
      setSaving(false);
      onBusyChange(false);
    }
  };

  const verb = isEdit ? "update" : "add";

  return (
    <form onSubmit={handleSubmit} noValidate>
      {(banner || (hasFieldErrors && (submitted || Object.keys(serverErrors).length > 0))) && (
        <p role="alert" className="mb-5 text-sm text-red-700">
          {banner || `Please fix the highlighted fields to ${verb} your pet.`}
        </p>
      )}

      <div className="space-y-5">
        <Field id="pet-name" label="Pet name" required error={errors.name}>
          <input
            type="text"
            value={form.name}
            onChange={setField("name")}
            placeholder="Enter pet name"
            maxLength={80}
            autoComplete="off"
            data-autofocus
            className={inputClass(Boolean(errors.name))}
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2 sm:gap-x-4">
          <Field id="pet-species" label="Species" required error={errors.species}>
            <div className="relative">
              <select
                value={form.species}
                onChange={setField("species")}
                className={inputClass(Boolean(errors.species), "appearance-none pr-10")}
              >
                <option value="">Select species</option>
                {speciesOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-petcare-heading/70"
                aria-hidden="true"
              />
            </div>
          </Field>

          <Field id="pet-breed" label="Breed" required error={errors.breed}>
            <input
              type="text"
              value={form.breed}
              onChange={setField("breed")}
              placeholder="e.g. Golden retriever"
              maxLength={80}
              className={inputClass(Boolean(errors.breed))}
            />
          </Field>

          <Field id="pet-birth-date" label="Birth date" required error={errors.birthDate}>
            <input
              type="date"
              value={form.birthDate}
              onChange={setField("birthDate")}
              max={todayIso()}
              min="1980-01-01"
              className={inputClass(Boolean(errors.birthDate))}
            />
          </Field>

          <Field id="pet-weight" label="Weight (kg)" required error={errors.weightKg}>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              value={form.weightKg}
              onChange={setField("weightKg")}
              placeholder="e.g. 12.5"
              className={inputClass(Boolean(errors.weightKg))}
            />
          </Field>
        </div>

        <Field id="pet-notes" label="Allergies & health notes" error={errors.healthNotes}>
          <textarea
            rows={isEdit ? 3 : 2}
            value={form.healthNotes}
            onChange={setField("healthNotes")}
            placeholder="List any allergies, or enter “None”."
            maxLength={1000}
            className={inputClass(Boolean(errors.healthNotes), "resize-y")}
          />
        </Field>

        <Field
          id="pet-petvax"
          label="PetVax Share Code"
          optionalLabel="(optional)"
          error={errors.petvaxShareCode}
          hint={isEdit ? "Connect a vaccination record shared through PetVax." : undefined}
        >
          <input
            type="text"
            value={form.petvaxShareCode}
            onChange={setField("petvaxShareCode")}
            placeholder="PV-XXXX-XXXXX"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className={inputClass(Boolean(errors.petvaxShareCode), "uppercase placeholder:normal-case")}
          />
        </Field>
      </div>

      {isEdit ? (
        <p className="mt-5 rounded-lg bg-petcare-sage px-4 py-3 text-xs text-petcare-heading/70">
          Your pet’s information is shared only with the clinic you book.
        </p>
      ) : (
        <p className="mt-5 text-xs text-petcare-heading/60">
          Your pet’s information is shared only with the clinic you book.
        </p>
      )}

      {isEdit ? (
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          <button type="button" onClick={onClose} disabled={saving} className={`${btnOutline} sm:w-40`}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={`${btnPrimary} sm:w-56`}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Save changes
          </button>
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button type="button" onClick={onClose} disabled={saving} className={`${btnOutline} sm:flex-1`}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={`${btnPrimary} sm:flex-1`}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Add Pet
          </button>
        </div>
      )}
    </form>
  );
}

/** Shared Add / Edit pet dialog. `mode` is "create" or "edit" (edit requires `pet`). */
export default function PetFormModal({ open, mode = "create", pet, onClose, onSaved }) {
  const [busy, setBusy] = useState(false);
  const isEdit = mode === "edit";

  const handleClose = () => {
    setBusy(false);
    onClose();
  };
  const handleSaved = (saved) => {
    setBusy(false);
    onSaved(saved);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      dismissible={!busy}
      titleId="pet-form-title"
      title={isEdit ? `Edit ${pet?.name ?? "pet"}’s profile` : "Add a pet"}
      subtitle={isEdit ? "Keep your pet’s health details up to date." : undefined}
    >
      <PetForm
        mode={mode}
        pet={pet}
        onClose={handleClose}
        onSaved={handleSaved}
        onBusyChange={setBusy}
      />
    </Modal>
  );
}
