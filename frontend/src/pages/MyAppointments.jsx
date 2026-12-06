import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Download, Loader2, MapPin, RefreshCw, X } from "lucide-react";
import Navbar from "../components/Navbar";
import Modal from "../components/booking/Modal";
import { errorCode, errorMessage, manilaToday } from "../components/booking/bookingUtils";
import { cancelOwnerBooking, getOwnerBookings } from "../services/bookingApi";
import { getPets } from "../services/petApi";
import { downloadBookingReceiptPdf } from "../utils/receiptPdf";

const PAST_STATUSES = ["COMPLETED", "CANCELLED", "EXPIRED"];
const EMPTY_BOOKINGS = Object.freeze([]);
const MAX_REASON = 300;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "confirmed", label: "Confirmed" },
  { value: "pending", label: "Pending / Held" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-petcare-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
const btnOutline =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary disabled:cursor-not-allowed disabled:opacity-60";
const btnDanger =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";

/* ---------- formatting helpers ---------- */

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

const formatShortDate = (value) => formatDateWith(value, { day: "numeric", month: "long", year: "numeric" });
const formatLongDate = (value) =>
  formatDateWith(value, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function dateTile(value) {
  const parts = parseYmd(value);
  if (!parts) return { month: "—", day: "" };
  return { month: MONTHS[parts.m - 1], day: String(parts.d).padStart(2, "0") };
}

function to12Hour(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(value || "");
  if (!match) return value || "";
  const hour = Number(match[1]);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${match[2]} ${hour >= 12 ? "PM" : "AM"}`;
}

/** "10:30 – 11:00 AM", or "11:30 AM – 12:00 PM" when the window crosses noon. */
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
  return `₱${safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

function truncate(text, max) {
  const value = (text || "").trim();
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

/* ---------- booking helpers ---------- */

const isCancellable = (booking) => booking.status === "HELD" || booking.status === "CONFIRMED";
const hasReceipt = (booking) => booking.paymentStatus === "PAID" || booking.paymentStatus === "REFUNDED";

function isLapsedHold(booking, now) {
  return booking.status === "HELD" && Boolean(booking.holdExpiresAt) && Date.parse(booking.holdExpiresAt) <= now;
}

function visitTitle(booking) {
  const reason = truncate(booking.reason, 48);
  return reason ? `${booking.petName || "Your pet"} · ${reason}` : booking.petName || "Appointment";
}

function statusMeta(booking, now) {
  switch (booking.status) {
    case "CONFIRMED":
      return { label: "Confirmed", tone: "bg-petcare-sage text-petcare-primary" };
    case "HELD":
      return isLapsedHold(booking, now)
        ? { label: "Hold expired", tone: "bg-amber-100 text-amber-900" }
        : { label: "Pending Payment", tone: "bg-amber-100 text-amber-900" };
    case "COMPLETED":
      return { label: "Completed", tone: "bg-petcare-sage text-petcare-primary" };
    case "CANCELLED":
      return { label: "Cancelled", tone: "bg-petcare-border/60 text-petcare-heading" };
    case "EXPIRED":
      return { label: "Expired", tone: "bg-petcare-border/60 text-petcare-heading" };
    default:
      return { label: booking.status || "Unknown", tone: "bg-petcare-border/60 text-petcare-heading" };
  }
}

function paymentLine(booking) {
  const fee = formatPeso(booking.consultationFee);
  if (booking.paymentStatus === "PAID") return `${fee} · Paid online via Maya`;
  if (booking.paymentStatus === "REFUNDED") return `${fee} · Refunded`;
  if (booking.status === "HELD") return `${fee} · Payment due`;
  if (booking.status === "CANCELLED") return `${fee} · Cancelled before payment`;
  if (booking.status === "EXPIRED") return `${fee} · Unpaid hold expired`;
  return fee;
}

function compareUpcoming(a, b) {
  return (
    (a.slotDate || "").localeCompare(b.slotDate || "") ||
    (a.slotStartTime || "").localeCompare(b.slotStartTime || "")
  );
}

function statusCategory(booking) {
  if (booking.status === "CONFIRMED") return "confirmed";
  if (booking.status === "HELD") return "pending";
  if (booking.status === "COMPLETED") return "completed";
  if (booking.status === "CANCELLED" || booking.status === "EXPIRED") return "cancelled";
  return null;
}

function cancelledByLabel(value) {
  if (value === "OWNER") return "You";
  if (value === "CLINIC_ADMIN") return "The clinic";
  return "—";
}

/* ---------- small components ---------- */

function StatusBadge({ booking, now }) {
  const meta = statusMeta(booking, now);
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium ${meta.tone}`}>
      {meta.label}
    </span>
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

function BookingCard({ booking, now, past, onDetails, onCancel, onDownload }) {
  const tile = dateTile(booking.slotDate);
  const resumable = booking.status === "HELD" && !isLapsedHold(booking, now);

  return (
    <li className="rounded-xl border border-petcare-border bg-petcare-card p-5 md:p-6">
      <div className="flex gap-4">
        <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-lg bg-petcare-sage">
          <span className="text-xs font-semibold text-petcare-heading/70">{tile.month}</span>
          <span className="text-2xl font-semibold text-petcare-heading">{tile.day}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="min-w-0 break-words text-base font-semibold text-petcare-heading md:text-lg">
              {visitTitle(booking)}
            </h3>
            <StatusBadge booking={booking} now={now} />
          </div>
          <p className="mt-1.5 break-words text-sm text-petcare-heading/70">{booking.clinicName}</p>
          <p className="mt-1 text-sm text-petcare-heading/70">
            {formatShortDate(booking.slotDate)} · {formatTimeWindow(booking.slotStartTime, booking.slotEndTime)}
          </p>
          <p className="mt-1 text-sm text-petcare-heading/70">{paymentLine(booking)}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button type="button" onClick={() => onDetails(booking)} className={`${btnPrimary} sm:flex-1`}>
          View Details
        </button>
        {resumable && (
          <Link
            to={`/book/${booking.clinicId}?bookingId=${booking.bookingId}`}
            className={`${btnOutline} sm:flex-1`}
          >
            Complete Payment
          </Link>
        )}
        {hasReceipt(booking) && (
          <button type="button" onClick={() => onDownload(booking)} className={`${btnOutline} sm:flex-1`}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download PDF Receipt
          </button>
        )}
        {isCancellable(booking) && (
          <button
            type="button"
            onClick={() => onCancel(booking)}
            className={`${btnOutline} text-red-700 sm:flex-1`}
          >
            Cancel
          </button>
        )}
        {past && (
          <Link to={`/book/${booking.clinicId}`} className={`${btnOutline} sm:flex-1`}>
            Book Again
          </Link>
        )}
      </div>
      {resumable && (
        <p className="mt-3 text-sm text-petcare-heading/70">Complete payment before the 15-minute hold ends.</p>
      )}
    </li>
  );
}

function DetailsModal({ booking, now, onClose, onCancel, onViewReceipt }) {
  const resumable = booking.status === "HELD" && !isLapsedHold(booking, now);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(booking.clinicName || "")}`;

  return (
    <Modal title="Appointment details" onClose={onClose}>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <StatusBadge booking={booking} now={now} />
      </div>
      <p className="mt-2 break-all text-xs text-petcare-heading/60">Booking {booking.bookingId}</p>

      <h3 className="mt-4 text-xl font-semibold text-petcare-heading">{visitTitle(booking)}</h3>
      <p className="mt-2 font-semibold text-petcare-primary">{booking.clinicName}</p>

      <dl className="mt-4 divide-y divide-petcare-border border-y border-petcare-border">
        <DetailRow label="Date">{formatLongDate(booking.slotDate)}</DetailRow>
        <DetailRow label="Time">
          {formatTimeWindow(booking.slotStartTime, booking.slotEndTime)} (PHT)
        </DetailRow>
        <DetailRow label="Pet">{booking.petName || "—"}</DetailRow>
        <DetailRow label="Reason for visit">{booking.reason || "—"}</DetailRow>
        <DetailRow label="Payment">{paymentLine(booking)}</DetailRow>
      </dl>

      {booking.clinicName && (
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btnPrimary} mt-4 w-full`}
        >
          <MapPin className="h-4 w-4" aria-hidden="true" />
          Google Maps Directions
        </a>
      )}

      {booking.status === "CANCELLED" ? (
        <div className="mt-4 rounded-lg bg-petcare-sage px-4 py-3 text-sm text-petcare-heading">
          <p className="font-semibold">Cancelled by {cancelledByLabel(booking.cancelledBy)}</p>
          {booking.cancelledAt && (
            <p className="mt-1 text-petcare-heading/70">{formatManilaDateTime(booking.cancelledAt)}</p>
          )}
          {booking.cancellationReason && <p className="mt-1">“{booking.cancellationReason}”</p>}
          {booking.paymentStatus === "REFUNDED" && (
            <p className="mt-1 text-petcare-heading/70">
              Your payment is marked as refunded. Contact the clinic for refund assistance.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 rounded-lg bg-petcare-sage px-4 py-3 text-sm">
          <p className="font-semibold text-petcare-heading">Cancellation policy</p>
          <p className="mt-1 text-petcare-heading/70">
            Canceling releases your reserved slot. Refund eligibility follows the clinic’s policy. Contact the
            clinic for changes or refund support.
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3">
        {resumable && (
          <Link to={`/book/${booking.clinicId}?bookingId=${booking.bookingId}`} className={btnPrimary}>
            Complete Payment
          </Link>
        )}
        {hasReceipt(booking) && (
          <button type="button" onClick={() => onViewReceipt(booking)} className={btnOutline}>
            View payment receipt
          </button>
        )}
        {isCancellable(booking) && (
          <button
            type="button"
            onClick={() => onCancel(booking)}
            className="rounded-lg px-4 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50"
          >
            Cancel appointment
          </button>
        )}
      </div>
    </Modal>
  );
}

function ReceiptModal({ booking, onClose, onDownload }) {
  const refunded = booking.paymentStatus === "REFUNDED";
  return (
    <Modal title="Payment receipt" onClose={onClose}>
      <span
        className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
          refunded ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        {refunded ? "Refunded" : "Paid"}
      </span>
      <p className="mt-2 break-all text-xs text-petcare-heading/60">Receipt {booking.bookingId}</p>

      <p className="mt-5 text-4xl font-bold text-petcare-primary">{formatPeso(booking.consultationFee)}</p>
      <p className="mt-2 font-semibold text-petcare-heading">
        {refunded ? "Refund for" : "Paid to"} {booking.clinicName}
      </p>

      <dl className="mt-5 divide-y divide-petcare-border border-y border-petcare-border">
        <DetailRow label="Paid on">{formatManilaDateTime(booking.paidAt)}</DetailRow>
        <DetailRow label="Payment method">Online via Maya</DetailRow>
        <DetailRow label="Transaction ID">
          <span className="break-all">{booking.mayaPaymentId || "—"}</span>
        </DetailRow>
        <DetailRow label="Pet">{booking.petName || "—"}</DetailRow>
        <DetailRow label="Appointment">
          {formatShortDate(booking.slotDate)} · {formatTimeWindow(booking.slotStartTime, booking.slotEndTime)}
        </DetailRow>
        <DetailRow label="Consultation fee">{formatPeso(booking.consultationFee)}</DetailRow>
      </dl>
      <div className="mt-3 flex items-center justify-between text-base font-semibold text-petcare-heading">
        <span>{refunded ? "Total refunded" : "Total paid"}</span>
        <span className="text-xl text-petcare-primary">{formatPeso(booking.consultationFee)}</span>
      </div>

      <p className="mt-4 rounded-lg bg-petcare-sage px-3 py-3 text-sm text-petcare-heading/80">
        {refunded
          ? "This booking was cancelled. Refunds are arranged with the clinic and are not issued automatically."
          : "Payment confirmed securely by Maya."}
      </p>

      <div className="mt-5 flex flex-col gap-3">
        <button type="button" onClick={() => onDownload(booking)} className={btnPrimary}>
          <Download className="h-4 w-4" aria-hidden="true" />
          Download receipt
        </button>
        <button type="button" onClick={onClose} className={btnOutline}>
          Done
        </button>
      </div>
    </Modal>
  );
}

function CancelModal({ booking, onClose, onCancelled, onStale }) {
  const [reason, setReason] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const paid = booking.paymentStatus === "PAID";

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const updated = await cancelOwnerBooking(booking.bookingId, reason);
      onCancelled(updated);
    } catch (err) {
      const code = errorCode(err);
      const message = errorMessage(err, "We couldn’t cancel this appointment. Please try again.");
      if (code === "BOOKING_NOT_CANCELLABLE" || code === "BOOKING_NOT_FOUND") {
        // The booking changed under us (for example the hold lapsed): refresh the list and say why.
        onStale(message);
        return;
      }
      setError(message);
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Cancel appointment?" busy={submitting} onClose={onClose}>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-100 px-3 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      <p className="mt-4 text-lg font-semibold text-petcare-heading">{visitTitle(booking)}</p>
      <p className="mt-1 text-sm text-petcare-heading/70">
        {formatLongDate(booking.slotDate)} · {formatTimeWindow(booking.slotStartTime, booking.slotEndTime)}
      </p>
      <p className="mt-1 text-sm text-petcare-heading/70">{booking.clinicName}</p>

      <div className="mt-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-900">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Your reserved slot will be released.
        </p>
        <p className="mt-1">
          This action cannot be undone. You can book a new appointment if another slot is available.
        </p>
      </div>

      {paid && (
        <div role="note" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="font-semibold">Paid booking · {formatPeso(booking.consultationFee)}</p>
          <p className="mt-1">
            Your payment will be marked as refunded. Refunds are arranged by the clinic and aren’t issued
            automatically, so contact the clinic for refund assistance.
          </p>
        </div>
      )}

      <label className="mt-4 block text-sm font-semibold text-petcare-heading" htmlFor="owner-cancel-reason">
        Reason <span className="font-normal text-petcare-heading/60">(optional)</span>
      </label>
      <textarea
        id="owner-cancel-reason"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        maxLength={MAX_REASON}
        rows={3}
        disabled={submitting}
        className="mt-1 w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2 text-sm focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
      />
      <p className="mt-1 text-right text-xs tabular-nums text-petcare-heading/60">
        {reason.length}/{MAX_REASON}
      </p>

      <h3 className="mt-3 text-base font-semibold text-petcare-heading">Cancellation &amp; refund policy</h3>
      <p className="mt-1 text-sm text-petcare-heading/70">
        Refund eligibility follows the clinic’s cancellation policy. If you have already paid, contact the
        clinic for refund assistance. Your payment receipt stays available on this page.
      </p>
      <label className="mt-3 flex items-start gap-2 text-sm font-medium text-petcare-heading">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          disabled={submitting}
          className="mt-0.5 h-4 w-4 rounded border-petcare-border accent-petcare-primary"
        />
        I have read and understand the cancellation policy.
      </label>

      <div className="mt-5 flex flex-col gap-3">
        <button type="button" onClick={handleConfirm} disabled={!agreed || submitting} className={btnDanger}>
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Yes, cancel appointment
        </button>
        <button type="button" onClick={onClose} disabled={submitting} className={btnOutline}>
          Keep appointment
        </button>
      </div>
    </Modal>
  );
}

/* ---------- page ---------- */

export default function MyAppointments() {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ key: -1, bookings: [], error: null });
  const [pets, setPets] = useState([]);
  const [petsError, setPetsError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [petFilter, setPetFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [now, setNow] = useState(() => Date.now());
  const [modal, setModal] = useState(null); // { type: "details" | "cancel" | "receipt", bookingId }
  const [notice, setNotice] = useState(null); // { tone: "success" | "error", text }

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let cancelled = false;
    getOwnerBookings()
      .then((data) => {
        if (!cancelled) setResult({ key: reloadKey, bookings: Array.isArray(data) ? data : [], error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setResult({
          key: reloadKey,
          bookings: [],
          error: errorMessage(err, "We couldn’t load your appointments. Please try again."),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    getPets()
      .then((data) => {
        if (!cancelled) setPets(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!cancelled) setPetsError(errorMessage(err, "Pet filter options are unavailable."));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loading = result.key !== reloadKey;
  const bookings = loading ? EMPTY_BOOKINGS : result.bookings;
  const error = loading ? null : result.error;
  const hasHold = bookings.some((booking) => booking.status === "HELD");

  // Keep the "hold expired" labels honest while a hold is on screen.
  useEffect(() => {
    if (!hasHold) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [hasHold]);

  const today = manilaToday();
  const petOptions = useMemo(() => {
    const options = new Map();
    pets.forEach((pet) => {
      if (pet.petId != null) options.set(String(pet.petId), { petId: String(pet.petId), name: pet.name || "Your pet" });
    });
    bookings.forEach((booking) => {
      const id = String(booking.petId ?? booking.petName ?? "");
      if (id && !options.has(id)) options.set(id, { petId: id, name: booking.petName || "Your pet" });
    });
    return [...options.values()];
  }, [pets, bookings]);
  const statusCounts = useMemo(() => {
    const counts = { all: bookings.length, confirmed: 0, pending: 0, completed: 0, cancelled: 0 };
    bookings.forEach((booking) => {
      const category = statusCategory(booking);
      if (category) counts[category] += 1;
    });
    return counts;
  }, [bookings]);
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return bookings
      .filter((booking) => {
        const category = statusCategory(booking);
        if (statusFilter !== "all" && category !== statusFilter) return false;
        if (petFilter !== "all" && String(booking.petId ?? booking.petName ?? "") !== petFilter) return false;
        const slotDate = String(booking.slotDate || "").slice(0, 10);
        if (dateFilter === "today" && slotDate !== today) return false;
        if (dateFilter === "upcoming" && (!slotDate || slotDate < today)) return false;
        if (dateFilter === "past" && (!slotDate || slotDate >= today)) return false;
        if (!term) return true;
        return [
          booking.petName,
          booking.clinicName,
          booking.reason,
          booking.bookingId,
          booking.mayaPaymentId,
        ].some((value) => String(value || "").toLowerCase().includes(term));
      })
      .sort((a, b) => {
        const aPast = PAST_STATUSES.includes(a.status) || Boolean(a.slotDate && a.slotDate < today);
        const bPast = PAST_STATUSES.includes(b.status) || Boolean(b.slotDate && b.slotDate < today);
        if (aPast !== bPast) return aPast ? 1 : -1;
        return aPast ? compareUpcoming(b, a) : compareUpcoming(a, b);
      });
  }, [bookings, search, statusFilter, petFilter, dateFilter, today]);
  const hasActiveFilters =
    Boolean(search.trim()) || statusFilter !== "all" || petFilter !== "all" || dateFilter !== "all";
  const selected = modal ? bookings.find((b) => b.bookingId === modal.bookingId) : null;

  const closeModal = () => setModal(null);
  const openModal = (type) => (booking) => setModal({ type, bookingId: booking.bookingId });

  const handleDownload = (booking) => {
    try {
      downloadBookingReceiptPdf(booking);
    } catch (err) {
      setNotice({ tone: "error", text: err?.message || "We couldn’t create the receipt PDF. Please try again." });
    }
  };

  const handleStale = (text) => {
    setModal(null);
    setNotice({ tone: "error", text });
    reload();
  };

  const handleCancelled = (updated) => {
    setResult((current) => ({
      ...current,
      bookings: current.bookings.map((b) => (b.bookingId === updated.bookingId ? updated : b)),
    }));
    setModal(null);
    setNotice({
      tone: "success",
      text:
        updated.paymentStatus === "REFUNDED"
          ? "Appointment cancelled. Your payment is marked as refunded; contact the clinic for refund assistance."
          : "Appointment cancelled.",
    });
  };

  const filterClass = (active) =>
    `rounded-full px-3 py-1.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary ${
      active ? "bg-petcare-primary text-white" : "border border-petcare-border bg-petcare-card text-petcare-heading hover:bg-petcare-sage"
    }`;

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-10">
        <h1 className="text-3xl font-bold tracking-tight text-petcare-heading md:text-4xl">My Appointments</h1>
        <p className="mt-2 text-sm text-petcare-heading/70">Your pet’s care, all in one place.</p>

        <div className="mt-6 flex flex-wrap items-end gap-3">
          <label className="w-full sm:min-w-64 sm:flex-1">
            <span className="mb-1 block text-xs font-medium text-petcare-heading/70">Search appointments</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Pet, clinic, reason, or booking reference"
              className="w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
            />
          </label>
          <label className="w-full sm:w-auto">
            <span className="mb-1 block text-xs font-medium text-petcare-heading/70">Pet</span>
            <select
              value={petFilter}
              onChange={(event) => setPetFilter(event.target.value)}
              className="w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm sm:min-w-40"
            >
              <option value="all">All pets</option>
              {petOptions.map((pet) => (
                <option key={pet.petId} value={pet.petId}>{pet.name}</option>
              ))}
            </select>
          </label>
          <label className="w-full sm:w-auto">
            <span className="mb-1 block text-xs font-medium text-petcare-heading/70">Date</span>
            <select
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              className="w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm sm:min-w-36"
            >
              <option value="all">All dates</option>
              <option value="today">Today</option>
              <option value="upcoming">Upcoming</option>
              <option value="past">Past</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setPetFilter("all");
              setDateFilter("all");
            }}
            disabled={!hasActiveFilters}
            className="rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear filters
          </button>
        </div>
        {petsError && (
          <p role="status" className="mt-2 text-xs text-petcare-heading/60">
            Pet filter list unavailable; showing pets found in your appointments.
          </p>
        )}

        <div role="group" aria-label="Filter appointments by status" className="mt-4 flex flex-wrap gap-2">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              aria-pressed={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
              className={filterClass(statusFilter === filter.value)}
            >
              {filter.label}
              {!loading && !error ? ` ${statusCounts[filter.value]}` : ""}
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

        {loading && (
          <p role="status" className="mt-6 flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading appointments...
          </p>
        )}

        {error && (
          <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
            <p className="font-semibold">{error}</p>
            <button type="button" onClick={reload} className={`${btnOutline} mt-3 !px-3 !py-2`}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
          </div>
        )}

        {!loading && !error && bookings.length === 0 && (
          <div className="mt-6 rounded-xl border border-dashed border-petcare-border bg-petcare-card p-8 text-center">
            <p className="text-base font-semibold text-petcare-heading">No appointments yet</p>
            <p className="mt-1 text-sm text-petcare-heading/70">
              Your completed, upcoming, and cancelled bookings will appear here.
            </p>
            <Link to="/clinics" className={`${btnPrimary} mt-4`}>
              Find a clinic
            </Link>
          </div>
        )}

        {!loading && !error && bookings.length > 0 && visible.length === 0 && (
          <div className="mt-6 rounded-xl border border-dashed border-petcare-border bg-petcare-card p-8 text-center">
            <p className="text-sm text-petcare-heading/70">No records match your current filters</p>
          </div>
        )}

        {visible.length > 0 && (
          <ul className="mt-4 space-y-4">
            {visible.map((booking) => (
              <BookingCard
                key={booking.bookingId}
                booking={booking}
                now={now}
                past={PAST_STATUSES.includes(booking.status) || Boolean(booking.slotDate && booking.slotDate < today)}
                onDetails={openModal("details")}
                onCancel={openModal("cancel")}
                onDownload={handleDownload}
              />
            ))}
          </ul>
        )}

        {!loading && !error && visible.length > 0 && (
          <p className="mt-8 text-sm text-petcare-heading/70">
            Showing {visible.length} appointment{visible.length === 1 ? "" : "s"}.
          </p>
        )}
      </main>

      {selected && modal.type === "details" && (
        <DetailsModal
          booking={selected}
          now={now}
          onClose={closeModal}
          onCancel={openModal("cancel")}
          onViewReceipt={openModal("receipt")}
        />
      )}
      {selected && modal.type === "receipt" && (
        <ReceiptModal booking={selected} onClose={closeModal} onDownload={handleDownload} />
      )}
      {selected && modal.type === "cancel" && (
        <CancelModal booking={selected} onClose={closeModal} onCancelled={handleCancelled} onStale={handleStale} />
      )}
    </div>
  );
}
