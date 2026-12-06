import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CalendarDays, Clock, Copy, Loader2, RefreshCw, X } from "lucide-react";
import Navbar from "../components/Navbar";
import Modal from "../components/booking/Modal";
import { errorCode, errorMessage } from "../components/booking/bookingUtils";
import { useAuth } from "../hooks/useAuth";
import { cancelAdminBooking, completeAdminBooking, getAdminBookings } from "../services/adminBookingApi";
import { getAdminClinic } from "../services/adminClinicApi";
import { getApiError } from "../utils/apiErrors";

const STATUS_FILTERS = [
  { value: "ALL", label: "All" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "HELD", label: "Held" },
  { value: "EXPIRED", label: "Expired" },
];
const MIN_REASON = 3;
const MAX_REASON = 300;
const EMPTY_BOOKINGS = Object.freeze([]);

const CARD = "rounded-2xl border border-[#E2E1D9] bg-white";
const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary";

const btnPrimary = `inline-flex items-center justify-center gap-2 rounded-lg bg-petcare-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary ${FOCUS} focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60`;
const btnOutline = `inline-flex items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage ${FOCUS} disabled:cursor-not-allowed disabled:opacity-60`;
const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
// Compact variants for the queue (table cells and mobile cards).
const btnSmPrimary = `inline-flex items-center justify-center gap-1.5 rounded-lg bg-petcare-primary px-3 py-2 text-xs font-semibold text-white transition hover:bg-petcare-secondary ${FOCUS} focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60`;
const btnSmOutline = `inline-flex items-center justify-center gap-1.5 rounded-lg border border-petcare-border bg-white px-3 py-2 text-xs font-semibold text-petcare-heading transition hover:bg-petcare-sage ${FOCUS} disabled:cursor-not-allowed disabled:opacity-60`;

/* ---------- formatting helpers ---------- */

function manilaToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

function parseYmd(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  return match ? { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) } : null;
}

function formatDateWith(value, options) {
  const parts = parseYmd(value);
  if (!parts) return value || "—";
  return new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).toLocaleDateString("en-US", {
    ...options,
    timeZone: "UTC",
  });
}

const formatShortDate = (value) => formatDateWith(value, { day: "numeric", month: "short", year: "numeric" });
const formatLongDate = (value) =>
  formatDateWith(value, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function to12Hour(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(value || "");
  if (!match) return value || "";
  const hour = Number(match[1]);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${match[2]} ${hour >= 12 ? "PM" : "AM"}`;
}

function formatTimeWindow(start, end) {
  if (!start) return "—";
  const from = to12Hour(start);
  if (!end) return from;
  const to = to12Hour(end);
  const shared = from.slice(-2) === to.slice(-2);
  return `${shared ? from.slice(0, -3) : from} – ${to}`;
}

function formatPeso(amount) {
  const value = Number(amount);
  const safe = Number.isFinite(value) ? value : 0;
  const digits = Number.isInteger(safe) ? 0 : 2;
  return `₱${safe.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

function formatManilaDateTime(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toLocaleString("en-US", {
    timeZone: "Asia/Manila",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} PHT`;
}

function shortId(value) {
  if (!value) return "";
  return value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-6)}` : value;
}

/* ---------- booking helpers ---------- */

const isCancellable = (booking) => booking.status === "HELD" || booking.status === "CONFIRMED";

function statusMeta(status) {
  switch (status) {
    case "CONFIRMED":
      return { label: "Confirmed", tone: "bg-petcare-sage text-petcare-primary" };
    case "COMPLETED":
      return { label: "Completed", tone: "bg-petcare-sage text-petcare-primary" };
    case "HELD":
      return { label: "Held", tone: "bg-amber-100 text-amber-900" };
    case "CANCELLED":
      return { label: "Cancelled", tone: "bg-petcare-border/60 text-petcare-heading" };
    case "EXPIRED":
      return { label: "Expired", tone: "bg-petcare-border/60 text-petcare-heading" };
    default:
      return { label: status || "Unknown", tone: "bg-petcare-border/60 text-petcare-heading" };
  }
}

function paymentMeta(paymentStatus) {
  switch (paymentStatus) {
    case "PAID":
      return { label: "Paid", tone: "bg-emerald-100 text-emerald-800", text: "text-emerald-700" };
    case "REFUNDED":
      return { label: "Refunded", tone: "bg-amber-100 text-amber-900", text: "text-amber-800" };
    default:
      return { label: "Unpaid", tone: "bg-petcare-border/60 text-petcare-heading", text: "text-petcare-heading/70" };
  }
}

function cancelledByLabel(value) {
  if (value === "OWNER") return "the pet owner";
  if (value === "CLINIC_ADMIN") return "the clinic";
  return "unknown";
}

function matchesSearch(booking, term) {
  if (!term) return true;
  return [
    booking.bookingId,
    booking.petName,
    booking.reason,
    booking.ownerName,
    booking.ownerEmail,
    booking.petvaxShareCode,
  ]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(term));
}

/* ---------- small components ---------- */

function StatusBadge({ status }) {
  const meta = statusMeta(status);
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium ${meta.tone}`}>
      {meta.label}
    </span>
  );
}

/** Full payment pill (used in modals). */
function PaymentPill({ booking }) {
  const meta = paymentMeta(booking.paymentStatus);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={`rounded-full px-3 py-1 text-xs font-medium ${meta.tone}`}>
        {meta.label} · {formatPeso(booking.consultationFee)}
      </span>
      {booking.mayaPaymentId && (
        <span
          title={`Maya payment ID: ${booking.mayaPaymentId}`}
          className="rounded-full border border-petcare-border px-3 py-1 text-xs font-medium text-petcare-heading/70"
        >
          Maya {shortId(booking.mayaPaymentId)}
        </span>
      )}
    </span>
  );
}

/** Compact "₱650 · Paid" text indicator (queue table and mobile cards). */
function PaymentText({ booking }) {
  const meta = paymentMeta(booking.paymentStatus);
  return (
    <span className={`whitespace-nowrap text-sm font-semibold ${meta.text}`}>
      {formatPeso(booking.consultationFee)} · {meta.label}
    </span>
  );
}

/** PV-XXXX-XXXXX pill with a Copy button and a floating "Copied!" tooltip. */
function CopyCodePill({ code, fullWidth = false }) {
  const [state, setState] = useState("idle"); // "idle" | "copied" | "failed"
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!code) {
    return <span className="text-sm text-petcare-heading/50">Not shared</span>;
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setState("copied");
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  };

  return (
    <div className={`relative ${fullWidth ? "w-full" : "w-full max-w-[16rem]"}`}>
      {state !== "idle" && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-9 right-0 z-10 rounded-md px-2.5 py-1 text-xs font-semibold text-white shadow-md ${
            state === "copied" ? "bg-petcare-primary" : "bg-red-700"
          }`}
        >
          {state === "copied" ? "Copied!" : "Copy failed"}
        </span>
      )}
      <div className="flex items-center justify-between gap-2 rounded-full bg-petcare-sage py-1 pl-4 pr-1">
        <span className="min-w-0 truncate font-mono text-xs font-medium tracking-wide text-petcare-primary sm:text-sm">
          {code}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy PetVax code ${code}`}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-petcare-primary shadow-sm transition hover:bg-petcare-card ${FOCUS}`}
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          Copy
        </button>
      </div>
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied" ? "Copied!" : state === "failed" ? "Copy failed" : ""}
      </span>
    </div>
  );
}

function KpiCard({ value, label, hint }) {
  return (
    <div className={`${CARD} min-w-0 p-3 md:flex md:items-center md:gap-6 md:p-6`}>
      <p className="text-2xl font-bold tabular-nums text-petcare-primary md:text-4xl">{value}</p>
      <div className="mt-1 min-w-0 md:mt-0">
        <p className="text-xs font-medium leading-tight text-petcare-heading/70 md:text-sm md:font-semibold md:text-petcare-heading">
          {label}
        </p>
        <p className="mt-1 hidden text-xs text-petcare-heading/60 md:block">{hint}</p>
      </div>
    </div>
  );
}

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-petcare-heading/60">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-petcare-heading">{children}</dd>
    </div>
  );
}

function RowActions({ booking, busy, onDetails, onComplete, onCancel, stretch = false }) {
  const grow = stretch ? "flex-1 min-w-[6.5rem]" : "";
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => onDetails(booking)} className={`${btnSmOutline} ${grow}`}>
        Details
      </button>
      {booking.status === "CONFIRMED" && (
        <button
          type="button"
          onClick={() => onComplete(booking)}
          disabled={busy}
          className={`${btnSmPrimary} ${grow}`}
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          Mark Completed
        </button>
      )}
      {isCancellable(booking) && (
        <button
          type="button"
          onClick={() => onCancel(booking)}
          disabled={busy}
          className={`${btnSmOutline} text-red-700 ${grow}`}
        >
          Cancel
        </button>
      )}
    </div>
  );
}

/** >= md: structured table row. */
function QueueTableRow({ booking, busy, ...actions }) {
  return (
    <tr className="border-t border-[#E2E1D9] align-top">
      <td className="px-4 py-4">
        <p className="font-semibold text-petcare-heading">{booking.petName || "Unknown pet"}</p>
        {(booking.petSpecies || booking.reason) && (
          <p className="mt-0.5 max-w-[10rem] truncate text-xs text-petcare-heading/60" title={booking.reason || ""}>
            {booking.petSpecies || booking.reason}
          </p>
        )}
      </td>
      <td className="px-4 py-4">
        <p className="font-medium text-petcare-heading">{booking.ownerName || "Unknown owner"}</p>
        <p className="mt-0.5 max-w-[11rem] truncate text-xs text-petcare-heading/60" title={booking.ownerEmail || ""}>
          {booking.ownerEmail || "No email on file"}
        </p>
      </td>
      <td className="px-4 py-4">
        <p className="whitespace-nowrap font-semibold text-petcare-heading">
          {formatTimeWindow(booking.slotStartTime, booking.slotEndTime)}
        </p>
        <p className="mt-0.5 whitespace-nowrap text-xs text-petcare-heading/60">{formatShortDate(booking.slotDate)}</p>
      </td>
      <td className="px-4 py-4">
        <StatusBadge status={booking.status} />
      </td>
      <td className="px-4 py-4">
        <PaymentText booking={booking} />
      </td>
      <td className="px-4 py-4">
        <CopyCodePill code={booking.petvaxShareCode} />
      </td>
      <td className="px-4 py-4">
        <div className="max-w-[14rem]">
          <RowActions booking={booking} busy={busy} {...actions} />
        </div>
      </td>
    </tr>
  );
}

/** < md: compact card. */
function QueueCard({ booking, busy, ...actions }) {
  return (
    <li className={`${CARD} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-petcare-heading">{booking.petName || "Unknown pet"}</p>
          <p className="mt-0.5 truncate text-sm text-petcare-heading/70">
            {booking.ownerName || "Unknown owner"}
            {booking.petSpecies ? ` · ${booking.petSpecies}` : ""}
          </p>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-petcare-heading">
          <Clock className="h-4 w-4 shrink-0 text-petcare-heading/60" aria-hidden="true" />
          <span className="min-w-0">
            {formatTimeWindow(booking.slotStartTime, booking.slotEndTime)}
            <span className="block text-xs font-normal text-petcare-heading/60">
              {formatShortDate(booking.slotDate)}
            </span>
          </span>
        </p>
        <PaymentText booking={booking} />
      </div>

      <div className="mt-3">
        <CopyCodePill code={booking.petvaxShareCode} fullWidth />
      </div>

      <div className="mt-4">
        <RowActions booking={booking} busy={busy} stretch {...actions} />
      </div>
    </li>
  );
}

function DetailsModal({ booking, busy, onClose, onComplete, onCancel }) {
  return (
    <Modal title="Appointment detail" busy={busy} onClose={onClose}>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="break-all text-sm font-semibold text-petcare-primary">{booking.bookingId}</p>
        <StatusBadge status={booking.status} />
      </div>
      <p className="mt-2 text-sm text-petcare-heading/80">
        {formatLongDate(booking.slotDate)} · {formatTimeWindow(booking.slotStartTime, booking.slotEndTime)} PHT
      </p>

      <div className="mt-4 grid gap-4 rounded-lg bg-petcare-sage p-4 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <p className="text-xs text-petcare-heading/60">Owner &amp; contact</p>
          <p className="mt-1 font-medium text-petcare-heading">{booking.ownerName || "Unknown owner"}</p>
          <p className="break-all text-petcare-heading/80">{booking.ownerEmail || "No email on file"}</p>
        </div>
        <div>
          <p className="text-xs text-petcare-heading/60">Pet details</p>
          <p className="mt-1 font-medium text-petcare-heading">{booking.petName || "—"}</p>
        </div>
      </div>

      <div className="mt-4 text-sm">
        <p className="text-xs text-petcare-heading/60">Visit reason</p>
        <p className="mt-1 text-petcare-heading">{booking.reason || "—"}</p>
      </div>

      <div className="mt-4">
        <p className="mb-1.5 text-xs text-petcare-heading/60">PetVax code</p>
        <CopyCodePill code={booking.petvaxShareCode} />
      </div>

      <dl className="mt-4 divide-y divide-petcare-border border-y border-petcare-border">
        <DetailRow label="Payment status">
          <PaymentPill booking={booking} />
        </DetailRow>
        <DetailRow label="Maya payment ID">
          <span className="break-all">{booking.mayaPaymentId || "—"}</span>
        </DetailRow>
        <DetailRow label="Paid on">{formatManilaDateTime(booking.paidAt)}</DetailRow>
        {booking.completedAt && <DetailRow label="Completed on">{formatManilaDateTime(booking.completedAt)}</DetailRow>}
      </dl>

      {booking.status === "CANCELLED" && (
        <div className="mt-4 rounded-lg bg-petcare-sage px-4 py-3 text-sm text-petcare-heading">
          <p className="font-semibold">Cancelled by {cancelledByLabel(booking.cancelledBy)}</p>
          {booking.cancelledAt && (
            <p className="mt-1 text-petcare-heading/70">{formatManilaDateTime(booking.cancelledAt)}</p>
          )}
          {booking.cancellationReason && <p className="mt-1">“{booking.cancellationReason}”</p>}
        </div>
      )}

      {(booking.status === "CONFIRMED" || isCancellable(booking)) && (
        <div className="mt-5 flex flex-wrap gap-3">
          {booking.status === "CONFIRMED" && (
            <button type="button" onClick={() => onComplete(booking)} disabled={busy} className={btnPrimary}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Mark Completed
            </button>
          )}
          {isCancellable(booking) && (
            <button
              type="button"
              onClick={() => onCancel(booking)}
              disabled={busy}
              className={`${btnOutline} text-red-700`}
            >
              Cancel Booking
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}

function CancelModal({ booking, onClose, onCancelled, onStale }) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const trimmedLength = reason.trim().length;
  const valid = trimmedLength >= MIN_REASON && trimmedLength <= MAX_REASON;
  const paid = booking.paymentStatus === "PAID";

  const handleConfirm = async () => {
    if (!valid) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await cancelAdminBooking(booking.bookingId, reason);
      onCancelled(updated);
    } catch (err) {
      const code = errorCode(err);
      const message = errorMessage(err, "We couldn’t cancel this booking. Please try again.");
      if (code === "BOOKING_NOT_CANCELLABLE" || code === "BOOKING_NOT_FOUND") {
        // Someone else changed the booking first: refresh the queue and say why.
        onStale(message);
        return;
      }
      setError(message);
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Cancel booking?" busy={submitting} onClose={onClose}>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-100 px-3 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      <p className="mt-4 break-all text-sm font-semibold text-petcare-primary">{booking.bookingId}</p>
      <p className="mt-3 text-lg font-semibold text-petcare-heading">
        {booking.petName || "Unknown pet"}
        {booking.reason ? ` · ${booking.reason}` : ""}
      </p>
      <p className="mt-2 text-sm text-petcare-heading/80">{booking.ownerName || "Unknown owner"}</p>
      <p className="text-sm text-petcare-heading/80">
        {formatLongDate(booking.slotDate)} · {formatTimeWindow(booking.slotStartTime, booking.slotEndTime)} PHT
      </p>
      <div className="mt-3">
        <PaymentPill booking={booking} />
      </div>

      <div className="mt-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-900">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          The slot will return to Available
        </p>
        <p className="mt-1">
          If the appointment hasn’t started yet, cancelling releases the slot immediately so another owner can
          book it.
        </p>
      </div>

      {paid && (
        <div role="note" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="font-semibold">Paid booking → marked Refunded</p>
          <p className="mt-1">
            This booking’s payment will be marked as refunded. The clinic must arrange the{" "}
            {formatPeso(booking.consultationFee)} refund with the owner; no automatic refund is issued.
          </p>
        </div>
      )}

      <label htmlFor="admin-cancel-reason" className="mt-4 block text-sm font-semibold text-petcare-heading">
        Cancellation reason <span className="font-normal text-red-700">(required)</span>
      </label>
      <textarea
        id="admin-cancel-reason"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={MAX_REASON}
        rows={3}
        disabled={submitting}
        aria-describedby="admin-cancel-reason-help"
        placeholder="Tell the owner why this booking is being cancelled"
        className="mt-1 w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2 text-sm focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
      />
      <p id="admin-cancel-reason-help" className="mt-1 flex justify-between text-xs text-petcare-heading/60">
        <span>
          {trimmedLength > 0 && trimmedLength < MIN_REASON
            ? `Enter at least ${MIN_REASON} characters.`
            : "The owner can see this reason."}
        </span>
        <span className="tabular-nums">
          {reason.length}/{MAX_REASON}
        </span>
      </p>

      <p className="mt-3 text-sm text-petcare-heading/70">This cancellation cannot be undone.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={onClose} disabled={submitting} className={btnOutline}>
          Keep Booking
        </button>
        <button type="button" onClick={handleConfirm} disabled={!valid || submitting} className={btnDanger}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Confirm Cancellation
        </button>
      </div>
    </Modal>
  );
}

/* ---------- page ---------- */

export default function AdminAppointments() {
  const { clinicId } = useAuth();
  const [clinicInfo, setClinicInfo] = useState({ clinicId: null, name: "", error: "" });
  const [allDates, setAllDates] = useState(true);
  const [date, setDate] = useState(manilaToday);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ key: null, bookings: [], error: null, code: null });
  const [modal, setModal] = useState(null); // { type: "details" | "cancel", bookingId }
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null); // { tone: "success" | "error", text }

  const clinicName = clinicInfo.clinicId === clinicId ? clinicInfo.name : "";
  const clinicInfoError = clinicInfo.clinicId === clinicId ? clinicInfo.error : "";
  const dateFilter = allDates ? "" : date;
  const requestKey = `${dateFilter || "all"}#${reloadKey}`;

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    if (!clinicId) return undefined;
    let cancelled = false;
    getAdminClinic()
      .then((clinic) => {
        if (!cancelled) setClinicInfo({ clinicId, name: clinic.name || "", error: "" });
      })
      .catch((error) => {
        if (!cancelled) {
          setClinicInfo({ clinicId, name: "", error: getApiError(error).message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [clinicId]);

  useEffect(() => {
    let cancelled = false;
    getAdminBookings({ date: dateFilter })
      .then((data) => {
        if (!cancelled) setResult({ key: requestKey, bookings: Array.isArray(data) ? data : [], error: null, code: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setResult({
          key: requestKey,
          bookings: [],
          error: errorMessage(err, "We couldn’t load your bookings. Please try again."),
          code: errorCode(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [dateFilter, requestKey]);

  const loading = result.key !== requestKey;
  const bookings = loading ? EMPTY_BOOKINGS : result.bookings;
  const error = loading ? null : result.error;

  // Status pill counts reflect the date filter; the status filter and search narrow the list further.
  const counts = useMemo(() => {
    const tally = { ALL: bookings.length };
    bookings.forEach((booking) => {
      tally[booking.status] = (tally[booking.status] || 0) + 1;
    });
    return tally;
  }, [bookings]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return bookings.filter(
      (booking) =>
        (statusFilter === "ALL" || booking.status === statusFilter) && matchesSearch(booking, term),
    );
  }, [bookings, statusFilter, search]);

  const paidTotal = useMemo(
    () =>
      visible
        .filter((booking) => booking.paymentStatus === "PAID")
        .reduce((sum, booking) => sum + (Number(booking.consultationFee) || 0), 0),
    [visible],
  );
  const paidCount = visible.filter((booking) => booking.paymentStatus === "PAID").length;
  const confirmedCount = visible.filter((booking) => booking.status === "CONFIRMED").length;
  const heldCount = visible.filter((booking) => booking.status === "HELD").length;

  const selected = modal ? bookings.find((booking) => booking.bookingId === modal.bookingId) : null;
  const closeModal = () => setModal(null);
  const openModal = (type) => (booking) => setModal({ type, bookingId: booking.bookingId });

  const replaceBooking = (updated) =>
    setResult((current) => ({
      ...current,
      bookings: current.bookings.map((booking) => (booking.bookingId === updated.bookingId ? updated : booking)),
    }));

  const handleComplete = async (booking) => {
    setBusyId(booking.bookingId);
    setNotice(null);
    try {
      const updated = await completeAdminBooking(booking.bookingId);
      replaceBooking(updated);
      setNotice({ tone: "success", text: `${booking.petName || "Appointment"} was marked as completed.` });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, "We couldn’t mark this booking as completed.") });
      if (errorCode(err) === "INVALID_BOOKING_STATE") reload();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelled = (updated) => {
    replaceBooking(updated);
    setModal(null);
    setNotice({
      tone: "success",
      text:
        updated.paymentStatus === "REFUNDED"
          ? "Booking cancelled and payment marked as refunded. Arrange the refund with the owner offline."
          : "Booking cancelled.",
    });
  };

  const handleStale = (text) => {
    setModal(null);
    setNotice({ tone: "error", text });
    reload();
  };

  const pillClass = (active) =>
    `rounded-full px-4 py-1.5 text-xs font-semibold transition ${FOCUS} ${
      active ? "bg-petcare-primary text-white" : "bg-petcare-sage text-petcare-heading hover:bg-petcare-border/60"
    }`;

  const queueHeading = allDates
    ? "All bookings"
    : date === manilaToday()
      ? "Today’s bookings"
      : `Bookings · ${formatShortDate(date)}`;

  const rowHandlers = {
    onDetails: openModal("details"),
    onComplete: handleComplete,
    onCancel: openModal("cancel"),
  };

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8 lg:pt-10">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2D7A6E]">
              {clinicName || "Clinic Workspace"}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-petcare-primary md:text-4xl">Bookings</h1>
            <p className="mt-2 max-w-2xl text-base text-petcare-heading/70">
              Review scheduled visits, verify PetVax share codes, and update booking statuses.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[#E2E1D9] bg-white px-4 py-2.5 sm:w-auto sm:justify-end">
            <label className="inline-flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={allDates}
                onChange={(event) => setAllDates(event.target.checked)}
                className="h-4 w-4 rounded border-petcare-border accent-petcare-primary"
              />
              All dates
            </label>
            <label className="flex min-w-0 items-center gap-2">
              <CalendarDays className="h-4 w-4 shrink-0 text-petcare-secondary" aria-hidden="true" />
              <span className="sr-only">Appointment date</span>
              <input
                type="date"
                value={date}
                disabled={allDates}
                onChange={(event) => event.target.value && setDate(event.target.value)}
                className="min-w-0 rounded-lg border border-petcare-border bg-white px-3 py-1.5 text-sm font-semibold text-petcare-primary focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30 disabled:opacity-50"
              />
            </label>
          </div>
        </header>
        {clinicInfoError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            We couldn’t load the clinic name: {clinicInfoError}
          </p>
        )}

        {/* KPI summary */}
        <section aria-label="Summary" className="mt-6 grid grid-cols-3 gap-3 md:gap-6">
          <KpiCard
            value={loading || error ? "—" : String(visible.length).padStart(2, "0")}
            label={visible.length === 1 ? "Booking" : "Bookings"}
            hint={loading || error ? "In this view" : `${heldCount} held · ${counts.COMPLETED || 0} completed`}
          />
          <KpiCard
            value={loading || error ? "—" : String(confirmedCount).padStart(2, "0")}
            label="Confirmed"
            hint="Active and upcoming"
          />
          <KpiCard
            value={loading || error ? "—" : formatPeso(paidTotal)}
            label="Payments received"
            hint={loading || error ? "PHP, paid bookings" : `${paidCount} paid · PHP`}
          />
        </section>

        {/* Filters */}
        <div className="mt-8 flex flex-col gap-3 md:flex-row md:items-center">
          <label className="block md:flex-1">
            <span className="sr-only">Search bookings</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search booking ref, pet, or owner"
              className="w-full rounded-lg border border-petcare-border bg-white px-4 py-3 text-sm focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
            />
          </label>
        </div>

        <div role="group" aria-label="Filter by status" className="mt-4 flex flex-wrap gap-2">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              aria-pressed={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
              className={pillClass(statusFilter === filter.value)}
            >
              {filter.label}
              {!loading && !error ? ` ${counts[filter.value] || 0}` : ""}
            </button>
          ))}
        </div>

        {notice && (
          <div
            role={notice.tone === "error" ? "alert" : "status"}
            className={`mt-4 flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
              notice.tone === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-petcare-border bg-petcare-sage text-petcare-heading"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="shrink-0 text-petcare-heading/60 hover:text-petcare-heading"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Queue */}
        <div className="mt-8 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-2xl font-bold text-petcare-primary">{queueHeading}</h2>
          <p className="text-sm text-petcare-heading/60">
            {!loading && !error ? `${visible.length} of ${bookings.length} · ` : ""}All times PHT
          </p>
        </div>

        {loading && (
          <p role="status" className="mt-6 flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading bookings...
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
              <button
                type="button"
                onClick={reload}
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold underline"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try again
              </button>
            )}
          </div>
        )}

        {!loading && !error && visible.length === 0 && (
          <p className={`${CARD} mt-4 p-6 text-sm`}>
            {bookings.length === 0
              ? "No bookings yet for this view. New appointments will appear here as owners book."
              : "No bookings match these filters."}
          </p>
        )}

        {visible.length > 0 && (
          <>
            {/* >= md: table */}
            <div className={`${CARD} mt-4 hidden overflow-x-auto md:block`}>
              <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
                <thead className="bg-[#F1F1EA] text-petcare-heading/70">
                  <tr>
                    {["Pet", "Owner", "Slot", "Status", "Payment", "PetVax record", "Actions"].map((heading) => (
                      <th key={heading} scope="col" className="px-4 py-3.5 text-sm font-medium">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((booking) => (
                    <QueueTableRow
                      key={booking.bookingId}
                      booking={booking}
                      busy={busyId === booking.bookingId}
                      {...rowHandlers}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {/* < md: cards */}
            <ul className="mt-4 space-y-3 md:hidden">
              {visible.map((booking) => (
                <QueueCard
                  key={booking.bookingId}
                  booking={booking}
                  busy={busyId === booking.bookingId}
                  {...rowHandlers}
                />
              ))}
            </ul>
          </>
        )}

        {!loading && !error && (
          <p className="mt-8 text-xs text-petcare-heading/60">
            Showing {visible.length} of {bookings.length} {bookings.length === 1 ? "booking" : "bookings"} ·{" "}
            {allDates ? "All dates" : formatShortDate(date)} · All times in Philippine Time (PHT) · Cancelling a paid
            booking marks it Refunded; refunds are arranged offline.
          </p>
        )}
      </main>

      {selected && modal.type === "details" && (
        <DetailsModal
          booking={selected}
          busy={busyId === selected.bookingId}
          onClose={closeModal}
          onComplete={handleComplete}
          onCancel={openModal("cancel")}
        />
      )}
      {selected && modal.type === "cancel" && (
        <CancelModal booking={selected} onClose={closeModal} onCancelled={handleCancelled} onStale={handleStale} />
      )}
    </div>
  );
}
