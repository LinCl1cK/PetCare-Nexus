import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { Check, Loader2 } from "lucide-react";
import Navbar from "../components/Navbar";
import HoldCountdownBanner from "../components/booking/HoldCountdownBanner";
import { errorCode, errorMessage, formatDate, formatTimeRange } from "../components/booking/bookingUtils";
import { formatPeso } from "../components/clinic/clinicUtils";
import { useAuth } from "../hooks/useAuth";
import { getBooking, verifyBookingPayment } from "../services/bookingApi";

const POLL_INTERVAL_MS = 2000;
const MAX_ATTEMPTS = 15;
const isCapacitorNative =
  typeof window !== "undefined" && Boolean(window.Capacitor?.isNativePlatform?.());
const isTauriDesktop =
  typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
const isNativeApp = isCapacitorNative || isTauriDesktop;

// Codes after which polling can never succeed, so it stops straight away.
const FATAL_CODES = new Set(["BOOKING_NOT_FOUND", "NOT_YOUR_BOOKING", "CHECKOUT_NOT_STARTED", "PAYMENT_NOT_CONFIGURED"]);
// The hold was lost before payment could be confirmed.
const LAPSED_CODES = new Set(["BOOKING_NOT_HELD", "SLOT_UNAVAILABLE"]);

const cardClass =
  "mx-auto mt-8 w-full max-w-2xl rounded-xl border border-petcare-border bg-petcare-card p-6 md:p-8";
const primaryLink =
  "inline-flex w-full items-center justify-center gap-2 rounded-lg bg-petcare-primary px-4 py-3 font-semibold text-white transition hover:bg-petcare-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryLink =
  "inline-flex w-full items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-3 font-semibold text-petcare-heading transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary";

function isConfirmed(booking) {
  return (
    (booking?.status === "CONFIRMED" || booking?.status === "COMPLETED") && booking?.paymentStatus === "PAID"
  );
}

function isDeadEnd(booking) {
  return booking?.status === "EXPIRED" || booking?.status === "CANCELLED";
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-12 md:px-8">{children}</main>
    </div>
  );
}

function Notice({ tone = "warn", title, children }) {
  const toneClass =
    tone === "warn" ? "bg-amber-100 text-amber-800" : tone === "danger" ? "bg-red-100 text-red-700" : "bg-petcare-sage text-petcare-primary";
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`rounded-lg p-4 ${toneClass}`}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className="mt-1 text-sm">{children}</div>}
    </div>
  );
}

function VisitSummary({ booking, showFee = true }) {
  if (!booking) return null;
  return (
    <div className="rounded-lg bg-petcare-sage p-4 text-sm">
      <p className="font-semibold">
        {booking.petName} · {booking.clinicName}
      </p>
      <p className="mt-2">
        {formatDate(booking.slotDate)} · {formatTimeRange(booking.slotStartTime, booking.slotEndTime)} (PHT)
      </p>
      {showFee && (
        <p className="mt-1 font-semibold">Consultation fee · {formatPeso(booking.consultationFee)}</p>
      )}
    </div>
  );
}

function VerifyingCard({ booking }) {
  return (
    <div className={`${cardClass} text-center`} role="status" aria-live="polite">
      <div
        className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-amber-100 border-t-petcare-secondary"
        aria-hidden="true"
      />
      <h1 className="mt-6 text-2xl font-bold md:text-3xl">Verifying your payment with Maya...</h1>
      <p className="mt-3 text-petcare-heading/70">We&rsquo;re waiting for a secure payment confirmation from Maya.</p>
      <div className="mt-6 text-left">
        <Notice title="Please keep this page open.">Do not pay again or refresh your checkout.</Notice>
      </div>
      {booking && (
        <div className="mt-6 space-y-1 text-left text-sm">
          <p className="font-semibold">
            {booking.petName} · {booking.clinicName}
          </p>
          <p className="text-petcare-heading/70">
            {formatDate(booking.slotDate)} · {booking.slotStartTime}
          </p>
          <p className="text-petcare-heading/70">{formatPeso(booking.consultationFee)} · Maya Checkout</p>
        </div>
      )}
      <p className="mt-6 text-left text-xs text-petcare-heading/70">
        Your booking is confirmed only after payment verification.
      </p>
    </div>
  );
}

function ConfirmedCard({ booking }) {
  return (
    <div className={cardClass}>
      <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 text-sm font-semibold text-petcare-primary">
        <Check className="h-4 w-4" aria-hidden="true" />
        Booking Confirmed
      </p>
      <h1 className="mt-6 text-3xl font-bold md:text-4xl">You&rsquo;re all booked.</h1>
      <p className="mt-3 text-petcare-heading/70">Your payment is verified and your visit is confirmed.</p>

      <p className="mt-8 text-xl font-bold">{booking.clinicName}</p>

      <div className="mt-5 rounded-lg bg-petcare-canvas p-4 text-sm">
        <p className="text-base font-semibold">{booking.petName}</p>
        <p className="mt-2">{formatDate(booking.slotDate)}</p>
        <p>{formatTimeRange(booking.slotStartTime, booking.slotEndTime)} (PHT)</p>
        {booking.reason && <p>Reason: {booking.reason}</p>}
      </div>

      <div className="mt-6 text-sm">
        <p className="font-semibold">
          Booking reference · <span className="break-all font-mono">{booking.bookingId}</span>
        </p>
        <p className="mt-2 text-petcare-heading/70">
          {formatPeso(booking.consultationFee)} paid via Maya
          {booking.mayaPaymentId ? (
            <>
              {" "}
              · Payment ID <span className="break-all font-mono">{booking.mayaPaymentId}</span>
            </>
          ) : null}
        </p>
      </div>

      <div className="mt-6 space-y-3">
        <Link to="/dashboard" className={primaryLink}>
          Back to Dashboard
        </Link>
        <Link to="/clinics" className={secondaryLink}>
          Book Another Visit
        </Link>
      </div>
    </div>
  );
}

function FailedCard({ booking, onHoldExpired }) {
  return (
    <div className={cardClass}>
      <Notice title="Failed / Cancelled">Checkout was not completed.</Notice>
      <h1 className="mt-6 text-2xl font-bold md:text-3xl">Payment incomplete &mdash; slot hold still active</h1>
      <p className="mt-3 text-petcare-heading/70">
        You can retry checkout while the original hold remains active. No appointment is confirmed yet.
      </p>
      <div className="mt-5 space-y-4">
        <VisitSummary booking={booking} />
        {booking.status === "HELD" && (
          <HoldCountdownBanner holdExpiresAt={booking.holdExpiresAt} onExpired={onHoldExpired} />
        )}
      </div>
      <div className="mt-6 space-y-3">
        <Link to={`/book/${booking.clinicId}?bookingId=${booking.bookingId}`} className={primaryLink}>
          Return to Booking
        </Link>
        <Link to="/dashboard" className={secondaryLink}>
          My Dashboard
        </Link>
      </div>
    </div>
  );
}

function PendingCard({ booking, onCheckAgain }) {
  return (
    <div className={cardClass}>
      <div className="rounded-lg bg-petcare-sage p-4">
        <p className="font-semibold">Confirmation pending</p>
        <p className="mt-1 text-sm text-petcare-heading/70">We&rsquo;re still waiting for a secure payment update.</p>
      </div>
      <h1 className="mt-6 text-2xl font-bold md:text-3xl">
        Still confirming with Maya&hellip; check your dashboard shortly
      </h1>
      <p className="mt-3 text-petcare-heading/70">
        Your booking is not confirmed yet. Do not pay again while your payment is being checked.
      </p>
      <div className="mt-5">
        <VisitSummary booking={booking} />
      </div>
      <div className="mt-6 space-y-3">
        <button type="button" onClick={onCheckAgain} className={primaryLink}>
          Check Status Again
        </button>
        <Link to="/dashboard" className={secondaryLink}>
          My Dashboard
        </Link>
      </div>
      <p className="mt-4 text-xs text-petcare-heading/70">
        If the hold expires before payment is verified, the clinic will review any received payment.
      </p>
    </div>
  );
}

function RecoveryCard({ booking, title, message }) {
  return (
    <div className={cardClass}>
      <Notice tone="danger" title={title}>
        {message}
      </Notice>
      {booking && (
        <div className="mt-5">
          <VisitSummary booking={booking} />
        </div>
      )}
      <p className="mt-5 text-sm text-petcare-heading/70">
        The appointment is not confirmed.
        {booking?.clinicName
          ? ` If you were charged, contact ${booking.clinicName} to discuss the payment; a refund is not automatic.`
          : " If you were charged, contact the clinic to discuss the payment; a refund is not automatic."}
      </p>
      <div className="mt-6 space-y-3">
        <Link to="/clinics" className={primaryLink}>
          Choose Another Time Slot
        </Link>
        <Link to="/dashboard" className={secondaryLink}>
          My Dashboard
        </Link>
      </div>
    </div>
  );
}

function ErrorCard({ message, onRetry }) {
  return (
    <div className={cardClass}>
      <Notice tone="danger" title="We couldn&rsquo;t check this booking">
        {message}
      </Notice>
      <div className="mt-6 space-y-3">
        {onRetry && (
          <button type="button" onClick={onRetry} className={primaryLink}>
            Try again
          </button>
        )}
        <Link to="/dashboard" className={onRetry ? secondaryLink : primaryLink}>
          My Dashboard
        </Link>
      </div>
    </div>
  );
}

function ReturnFlow({ bookingId, failedFlag }) {
  const [view, setView] = useState({
    phase: failedFlag ? "loading" : "verifying",
    booking: null,
    message: null,
  });
  const [runId, setRunId] = useState(0);
  const [holdLapsed, setHoldLapsed] = useState(false);

  // Failed redirect: no payment to verify, only context to show.
  useEffect(() => {
    if (!failedFlag) return undefined;
    let cancelled = false;
    getBooking(bookingId)
      .then((booking) => {
        if (cancelled) return;
        if (isConfirmed(booking)) setView({ phase: "confirmed", booking, message: null });
        else if (isDeadEnd(booking)) setView({ phase: "expired", booking, message: null });
        else setView({ phase: "failed", booking, message: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setView({
          phase: "error",
          booking: null,
          message: errorMessage(err, "We couldn't load your booking. Please try again."),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [failedFlag, bookingId, runId]);

  // Success redirect: poll the backend, which asks Maya directly.
  useEffect(() => {
    if (failedFlag) return undefined;
    let cancelled = false;
    let inFlight = false;
    let attempts = 0;
    let timer = null;

    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    const tick = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      attempts += 1;
      try {
        const booking = await verifyBookingPayment(bookingId);
        if (cancelled) return;
        if (isConfirmed(booking)) {
          stop();
          setView({ phase: "confirmed", booking, message: null });
        } else if (isDeadEnd(booking)) {
          stop();
          setView({ phase: "expired", booking, message: null });
        } else if (attempts >= MAX_ATTEMPTS) {
          stop();
          setView({ phase: "timeout", booking, message: null });
        } else {
          setView((prev) => ({ ...prev, booking }));
        }
      } catch (err) {
        if (cancelled) return;
        const code = errorCode(err);
        if (LAPSED_CODES.has(code)) {
          stop();
          setView((prev) => ({ phase: "expired", booking: prev.booking, message: errorMessage(err, null) }));
        } else if (FATAL_CODES.has(code)) {
          stop();
          setView({
            phase: "error",
            booking: null,
            message: errorMessage(err, "We couldn't verify this payment."),
          });
        } else if (attempts >= MAX_ATTEMPTS) {
          stop();
          setView((prev) => ({ ...prev, phase: "timeout" }));
        }
      } finally {
        inFlight = false;
      }
    };

    tick();
    timer = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, [failedFlag, bookingId, runId]);

  const handleCheckAgain = () => {
    setView((prev) => ({ phase: failedFlag ? "loading" : "verifying", booking: prev.booking, message: null }));
    setRunId((value) => value + 1);
  };

  const { phase, booking, message } = view;
  let content;
  if (phase === "confirmed") {
    content = <ConfirmedCard booking={booking} />;
  } else if (phase === "failed" && holdLapsed) {
    content = (
      <RecoveryCard
        booking={booking}
        title="Your hold has expired"
        message="The 15-minute window ended and the slot is open to others again."
      />
    );
  } else if (phase === "failed") {
    content = <FailedCard booking={booking} onHoldExpired={() => setHoldLapsed(true)} />;
  } else if (phase === "timeout") {
    content = <PendingCard booking={booking} onCheckAgain={handleCheckAgain} />;
  } else if (phase === "expired") {
    const cancelled = booking?.status === "CANCELLED";
    content = (
      <RecoveryCard
        booking={booking}
        title={cancelled ? "This booking was cancelled" : "Slot expired before payment"}
        message={
          message ||
          (cancelled
            ? "The hold was released before your payment was verified."
            : "The 15-minute hold ended before your payment could be verified.")
        }
      />
    );
  } else if (phase === "error") {
    content = <ErrorCard message={message} onRetry={failedFlag ? handleCheckAgain : null} />;
  } else if (phase === "loading") {
    content = (
      <p role="status" className="mt-8 flex items-center justify-center gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Loading your booking...
      </p>
    );
  } else {
    content = <VerifyingCard booking={booking} />;
  }

  return <Shell>{content}</Shell>;
}

export default function BookingReturn() {
  const { bookingId } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { firebaseUser, loading } = useAuth();
  const failedFlag = searchParams.get("status") === "failed";
  const returnPath = `/bookings/${encodeURIComponent(bookingId)}/return`;
  const returnSearch = location.search;
  const deepLink = `petcarenexus://bookings/${encodeURIComponent(bookingId)}/return${returnSearch}`;
  const redirectedToApp = useRef(false);

  useEffect(() => {
    if (loading || firebaseUser || isNativeApp || redirectedToApp.current) return;
    redirectedToApp.current = true;
    window.location.href = deepLink;
  }, [deepLink, firebaseUser, loading]);

  if (loading) {
    return (
      <Shell>
        <p role="status" className="mt-8 flex items-center justify-center gap-2 text-sm text-petcare-heading/70">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Preparing your payment return...
        </p>
      </Shell>
    );
  }

  if (!firebaseUser) {
    return (
      <Shell>
        <div className={`${cardClass} text-center`}>
          <h1 className="text-2xl font-bold md:text-3xl">
            {isNativeApp ? "Sign in to confirm your payment" : "Return to PetCare Nexus"}
          </h1>
          <p className="mt-3 text-sm text-petcare-heading/70">
            {isNativeApp
              ? "Sign in to securely verify your booking payment."
              : "Open the PetCare Nexus app to securely verify your booking payment."}
          </p>
          {!isNativeApp && (
            <a href={deepLink} className={`${primaryLink} mt-6`}>
              Open PetCare Nexus App
            </a>
          )}
          <Link
            to="/login"
            state={{ from: { pathname: returnPath, search: returnSearch } }}
            className={`${isNativeApp ? primaryLink : secondaryLink} mt-3`}
          >
            {isNativeApp ? "Sign in to continue" : "Sign in on web instead"}
          </Link>
        </div>
      </Shell>
    );
  }

  // Keyed so each booking/outcome starts from its own initial phase.
  return <ReturnFlow key={`${bookingId}:${failedFlag}`} bookingId={bookingId} failedFlag={failedFlag} />;
}
