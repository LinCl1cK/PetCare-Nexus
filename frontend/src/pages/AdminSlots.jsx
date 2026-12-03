import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Plus, Trash2 } from "lucide-react";
import Navbar from "../components/Navbar";
import AddSlotsModal from "../components/booking/AddSlotsModal";
import Modal from "../components/booking/Modal";
import {
  errorCode,
  errorMessage,
  formatCountdown,
  formatDate,
  formatTimeRange,
  manilaToday,
  useNow,
} from "../components/booking/bookingUtils";
import { useAuth } from "../hooks/useAuth";
import { deleteAdminSlot, getAdminSlots } from "../services/slotApi";

const STATUS_META = {
  AVAILABLE: { label: "Available", tone: "bg-petcare-sage text-petcare-primary" },
  HELD: { label: "Held", tone: "bg-amber-100 text-amber-900" },
  BOOKED: { label: "Booked", tone: "bg-petcare-border/60 text-petcare-heading" },
};

function SlotCard({ slot, now, onDelete }) {
  const meta = STATUS_META[slot.status] || STATUS_META.BOOKED;
  const deletable = slot.status === "AVAILABLE";
  let detail = "No booking";
  if (slot.status === "HELD") {
    detail = slot.holdExpiresAt
      ? `Expires in ${formatCountdown(Date.parse(slot.holdExpiresAt) - now)}`
      : "Awaiting payment";
  } else if (slot.status === "BOOKED") {
    detail = "Reserved by a pet owner";
  }

  return (
    <li className="flex flex-col rounded-xl border border-petcare-border bg-petcare-card p-4">
      <p className="text-xl font-bold text-petcare-primary">
        {slot.startTime} – {slot.endTime}
      </p>
      <span className={`mt-2 self-start rounded-full px-3 py-1 text-xs font-medium ${meta.tone}`}>{meta.label}</span>
      <p className="mt-3 text-sm tabular-nums text-petcare-heading/70">{detail}</p>
      <button
        type="button"
        onClick={() => onDelete(slot)}
        disabled={!deletable}
        aria-label={`Delete slot ${slot.startTime} to ${slot.endTime}`}
        className="mt-3 inline-flex items-center justify-center gap-2 rounded-lg border border-petcare-border px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary disabled:cursor-not-allowed disabled:text-petcare-heading/40 disabled:hover:bg-transparent"
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        Delete
      </button>
    </li>
  );
}

function DeleteSlotModal({ slot, onClose, onDeleted, onStale }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const [blocked, setBlocked] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await deleteAdminSlot(slot.slotId);
      onDeleted();
    } catch (err) {
      const code = errorCode(err);
      const message = errorMessage(err, "We couldn't delete this slot. Please try again.");
      setError(code ? `${code}: ${message}` : message);
      setDeleting(false);
      if (code === "SLOT_NOT_AVAILABLE" || code === "SLOT_NOT_FOUND") {
        setBlocked(true);
        onStale();
      }
    }
  };

  return (
    <Modal title="Delete Slot?" busy={deleting} onClose={onClose}>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-100 px-3 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      <p className="mt-4 rounded-lg bg-petcare-sage px-3 py-3 text-sm font-medium text-petcare-primary">
        {formatDate(slot.date)} · {formatTimeRange(slot.startTime, slot.endTime)} PHT
      </p>
      <p className="mt-4 text-sm">This removes the slot permanently. This action cannot be undone.</p>
      <p className="mt-3 text-xs text-petcare-heading/70">Only unbooked slots can be deleted.</p>
      <div className="mt-5 flex gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={deleting}
          className="rounded-lg border border-petcare-border bg-petcare-card px-6 py-2.5 text-sm font-semibold transition hover:bg-petcare-sage disabled:opacity-60"
        >
          {blocked ? "Close" : "Cancel"}
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting || blocked}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-60"
        >
          {deleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Delete Slot
        </button>
      </div>
    </Modal>
  );
}

export default function AdminSlots() {
  const { clinicId } = useAuth();
  const [date, setDate] = useState(manilaToday);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ date: null, slots: [], error: null, code: null });
  const [adding, setAdding] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const refreshedHolds = useRef(new Set());

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let cancelled = false;
    getAdminSlots(date)
      .then((data) => {
        if (!cancelled) setResult({ date, slots: Array.isArray(data) ? data : [], error: null, code: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setResult({
          date,
          slots: [],
          error: errorMessage(err, "We couldn't load your schedule. Please try again."),
          code: errorCode(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [date, reloadKey]);

  const loading = result.date !== date;
  const slots = loading ? [] : result.slots;
  const error = loading ? null : result.error;
  const hasHolds = slots.some((slot) => slot.status === "HELD");
  const now = useNow(hasHolds);

  // Refresh once when a visible hold runs out. The ref stops a loop if the client clock runs fast.
  useEffect(() => {
    const lapsed = result.slots.filter(
      (slot) =>
        slot.status === "HELD" &&
        Date.parse(slot.holdExpiresAt) <= now &&
        !refreshedHolds.current.has(`${slot.slotId}:${slot.holdExpiresAt}`),
    );
    if (lapsed.length === 0) return;
    lapsed.forEach((slot) => refreshedHolds.current.add(`${slot.slotId}:${slot.holdExpiresAt}`));
    reload();
  }, [now, result.slots, reload]);

  const countOf = (status) => slots.filter((slot) => slot.status === status).length;

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <h1 className="text-3xl font-bold text-petcare-primary md:text-4xl">Clinic operations</h1>
        <nav aria-label="Clinic operations" className="mt-6 flex flex-wrap gap-1">
          <span
            className="cursor-default rounded-lg px-4 py-2.5 text-sm font-medium text-petcare-heading/70"
            title="Coming soon"
            aria-disabled="true"
          >
            Bookings
          </span>
          <span
            aria-current="page"
            className="rounded-lg bg-petcare-sage px-4 py-2.5 text-sm font-semibold text-petcare-heading"
          >
            Slot manager
          </span>
          <Link to="/admin/clinic/settings" className="rounded-lg px-4 py-2.5 text-sm font-medium text-petcare-heading/70 hover:bg-petcare-sage">
            Settings
          </Link>
        </nav>

        <h2 className="mt-6 text-2xl font-bold text-petcare-primary">Slot manager</h2>
        <p className="mt-1 text-sm text-petcare-heading/70">Manage availability · All times PHT</p>

        <div className="mt-4 flex flex-col gap-4 rounded-xl border border-petcare-border bg-petcare-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <label className="block">
              <span className="sr-only">Schedule date</span>
              <input
                type="date"
                value={date}
                onChange={(event) => event.target.value && setDate(event.target.value)}
                className="rounded-lg border border-petcare-border bg-petcare-card px-3 py-2 font-semibold text-petcare-primary focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
              />
            </label>
            <p className="mt-2 text-sm text-petcare-heading/70">
              {formatDate(date, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAdding(true)}
            disabled={!clinicId}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-petcare-primary px-8 py-3 font-semibold text-white transition hover:bg-petcare-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Slots
          </button>
        </div>

        {!loading && !error && (
          <p className="mt-6 rounded-xl bg-petcare-sage p-4 text-sm font-medium text-petcare-primary">
            {slots.length} {slots.length === 1 ? "slot" : "slots"} · {countOf("AVAILABLE")} available ·{" "}
            {countOf("BOOKED")} booked · {countOf("HELD")} held
          </p>
        )}

        {loading && (
          <p role="status" className="mt-6 flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading schedule...
          </p>
        )}

        {error && (
          <div role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-amber-900">{error}</p>
            {result.code === "CLINIC_NOT_FOUND" ? (
              <Link to="/admin/clinic/setup" className="mt-3 inline-block text-sm font-semibold underline">
                Set up your clinic
              </Link>
            ) : (
              <button type="button" onClick={reload} className="mt-3 text-sm font-semibold underline">
                Try again
              </button>
            )}
          </div>
        )}

        {!loading && !error && slots.length === 0 && (
          <p className="mt-4 rounded-xl border border-petcare-border bg-petcare-card p-6 text-sm">
            No slots on this date yet. Use Add Slots to create availability.
          </p>
        )}

        {slots.length > 0 && (
          <>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {slots.map((slot) => (
                <SlotCard key={slot.slotId} slot={slot} now={now} onDelete={setPendingDelete} />
              ))}
            </ul>
            <p className="mt-6 text-sm text-petcare-heading/70">Held and booked slots cannot be deleted.</p>
          </>
        )}
      </main>

      {adding && (
        <AddSlotsModal
          initialDate={date}
          onClose={() => setAdding(false)}
          onCreated={(createdDate) => {
            setAdding(false);
            setDate(createdDate);
            reload();
          }}
        />
      )}

      {pendingDelete && (
        <DeleteSlotModal
          slot={pendingDelete}
          onClose={() => setPendingDelete(null)}
          onDeleted={() => {
            setPendingDelete(null);
            reload();
          }}
          onStale={reload}
        />
      )}
    </div>
  );
}
