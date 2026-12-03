import { useState } from "react";
import { Loader2 } from "lucide-react";
import { createAdminSlots } from "../../services/slotApi";
import { errorCode, errorMessage, manilaToday, toMinutes } from "./bookingUtils";
import Modal from "./Modal";

const DURATIONS = [15, 30, 45, 60, 90, 120];

const fieldClass =
  "mt-2 w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-petcare-primary focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30";

function countSlots(mode, form) {
  const start = toMinutes(mode === "batch" ? form.rangeStart : form.startTime);
  const end = toMinutes(mode === "batch" ? form.rangeEnd : form.endTime);
  if (start === null || end === null || start >= end) return 0;
  return mode === "batch" ? Math.floor((end - start) / form.durationMinutes) : 1;
}

function TimeField({ label, value, onChange }) {
  return (
    <label className="block text-sm font-medium text-petcare-primary">
      {label}
      <input type="time" required value={value} onChange={(e) => onChange(e.target.value)} className={fieldClass} />
    </label>
  );
}

export default function AddSlotsModal({ initialDate, onClose, onCreated }) {
  const today = manilaToday();
  const [mode, setMode] = useState("batch");
  const [form, setForm] = useState({
    date: initialDate < today ? today : initialDate,
    startTime: "09:00",
    endTime: "09:30",
    rangeStart: "09:00",
    rangeEnd: "12:00",
    durationMinutes: 30,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const count = countSlots(mode, form);
  const noun = count === 1 ? "slot" : "slots";

  const update = (field) => (value) => {
    setError(null);
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (count < 1) {
      setError("The end time must be later than the start time and leave room for at least one slot.");
      return;
    }
    setSaving(true);
    setError(null);
    const payload =
      mode === "batch"
        ? {
            date: form.date,
            rangeStart: form.rangeStart,
            rangeEnd: form.rangeEnd,
            durationMinutes: form.durationMinutes,
          }
        : { date: form.date, startTime: form.startTime, endTime: form.endTime };
    try {
      await createAdminSlots(payload);
      onCreated(form.date);
    } catch (err) {
      const code = errorCode(err);
      const message = errorMessage(err, "We couldn't add these slots. Please try again.");
      setError(code ? `${code}: ${message}` : message);
      setSaving(false);
    }
  };

  return (
    <Modal title="Add Slots" description="Create availability in Philippine time (PHT)." busy={saving} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        <div role="group" aria-label="Creation mode" className="grid grid-cols-2 gap-1 rounded-lg bg-petcare-sage p-1">
          {[
            ["batch", "Batch"],
            ["single", "Single"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => {
                setMode(id);
                setError(null);
              }}
              className={`rounded-md px-3 py-2 text-sm font-semibold transition ${
                mode === id ? "bg-petcare-primary text-white" : "text-petcare-primary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-100 px-3 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <label className="block text-sm font-medium text-petcare-primary">
          Date
          <input
            type="date"
            required
            min={today}
            value={form.date}
            onChange={(e) => update("date")(e.target.value)}
            className={fieldClass}
          />
        </label>

        {mode === "batch" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <TimeField label="Range start" value={form.rangeStart} onChange={update("rangeStart")} />
              <TimeField label="Range end" value={form.rangeEnd} onChange={update("rangeEnd")} />
            </div>
            <label className="block text-sm font-medium text-petcare-primary">
              Appointment interval
              <select
                value={form.durationMinutes}
                onChange={(e) => update("durationMinutes")(Number(e.target.value))}
                className={fieldClass}
              >
                {DURATIONS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <TimeField label="Start time" value={form.startTime} onChange={update("startTime")} />
            <TimeField label="End time" value={form.endTime} onChange={update("endTime")} />
          </div>
        )}

        <div className="rounded-lg bg-petcare-sage p-4">
          <p className="font-semibold text-petcare-primary">
            {count} new {noun}
          </p>
          <p className="mt-1 text-xs text-petcare-heading/70">
            If any time overlaps an existing slot, nothing is added.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-petcare-border bg-petcare-card px-4 py-2.5 font-semibold text-petcare-primary transition hover:bg-petcare-sage disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || count < 1 || !form.date}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-petcare-primary px-4 py-2.5 font-semibold text-white transition hover:bg-petcare-secondary disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Add {count} {noun}
          </button>
        </div>
      </form>
    </Modal>
  );
}
