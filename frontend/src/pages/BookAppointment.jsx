import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Info, Loader2 } from "lucide-react";
import Navbar from "../components/Navbar";
import HoldCountdownBanner from "../components/booking/HoldCountdownBanner";
import {
  addDays,
  errorCode,
  errorMessage,
  formatDate,
  formatTimeRange,
  manilaToday,
} from "../components/booking/bookingUtils";
import { formatPeso } from "../components/clinic/clinicUtils";
import { createCheckoutSession, getBooking, holdBooking, releaseBooking } from "../services/bookingApi";
import { getPets } from "../services/petApi";
import { getPublicClinicSlots } from "../services/slotApi";

const cardClass = "rounded-xl border border-petcare-border bg-petcare-card p-5 md:p-6";
const primaryButton =
  "inline-flex w-full items-center justify-center gap-2 rounded-lg bg-petcare-primary px-4 py-3 font-semibold text-white transition hover:bg-petcare-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-petcare-border disabled:text-petcare-heading/60";
const secondaryButton =
  "inline-flex w-full items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-3 font-semibold text-petcare-heading transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary disabled:opacity-60";
const fieldClass =
  "mt-2 w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-3 text-sm text-petcare-heading focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30";
const isTauriDesktop =
  typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);

function SummaryCard({ clinicName, clinicAddress, petName, date, startTime, endTime, fee, children }) {
  const rows = [
    ["Pet", petName],
    ["Date", date ? formatDate(date) : null],
    ["Time", startTime ? `${formatTimeRange(startTime, endTime)} PHT` : null],
    ["Consultation fee", fee == null ? null : formatPeso(fee)],
  ];
  return (
    <section aria-label="Your appointment" className={cardClass}>
      <h2 className="text-2xl font-bold">Your appointment</h2>
      <p className="mt-4 text-lg font-semibold">{clinicName}</p>
      {clinicAddress && <p className="mt-1 text-xs text-petcare-heading/70">{clinicAddress}</p>}
      <dl className="mt-4 space-y-3 border-t border-petcare-border pt-4 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-petcare-heading/70">{label}</dt>
            <dd className="text-right font-semibold">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex items-center justify-between border-t border-petcare-border pt-4">
        <span className="font-semibold">Total due</span>
        <span className="text-3xl font-bold">{fee == null ? "—" : formatPeso(fee)}</span>
      </div>
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function RecoveryCard({ title, message, tone = "danger", onReset }) {
  const toneClass = tone === "danger" ? "bg-red-100 text-red-700" : "bg-petcare-sage text-petcare-primary";
  return (
    <div className={`${cardClass} mt-6 max-w-xl`}>
      <div role="alert" className={`rounded-lg p-4 ${toneClass}`}>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm">{message}</p>
      </div>
      <button type="button" onClick={onReset} className={`${primaryButton} mt-4`}>
        Choose Another Time Slot
      </button>
    </div>
  );
}

function usePets() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ attempt: -1, pets: [], error: null });
  useEffect(() => {
    let cancelled = false;
    getPets()
      .then((data) => {
        if (!cancelled) setState({ attempt, pets: Array.isArray(data) ? data : [], error: null });
      })
      .catch((err) => {
        if (!cancelled) setState({ attempt, pets: [], error: errorMessage(err, "We couldn't load your pets.") });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  return {
    ...state,
    loading: state.attempt !== attempt,
    retry: () => setAttempt((value) => value + 1),
  };
}

function SelectStep({ clinicId, clinic, triageSessionId, form, onFormChange, onHeld }) {
  const today = manilaToday();
  const [date, setDate] = useState(today);
  const [refreshKey, setRefreshKey] = useState(0);
  const [slotState, setSlotState] = useState({ date: null, slots: [], error: null });
  const [selected, setSelected] = useState(null);
  const [lostSlot, setLostSlot] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const pets = usePets();

  useEffect(() => {
    let cancelled = false;
    getPublicClinicSlots(clinicId, date)
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        setSlotState({ date, slots: list, error: null });
        setSelected((prev) => list.find((slot) => slot.slotId === prev?.slotId) || null);
      })
      .catch((err) => {
        if (cancelled) return;
        setSlotState({ date, slots: [], error: errorMessage(err, "We couldn't load time slots.") });
        setSelected(null);
      });
    return () => {
      cancelled = true;
    };
  }, [clinicId, date, refreshKey]);

  const loadingSlots = slotState.date !== date;
  const slotError = loadingSlots ? null : slotState.error;
  const openSlots = loadingSlots ? [] : slotState.slots;
  // The slot that was just lost stays visible, disabled, so the owner can see which one it was.
  const showLost =
    !loadingSlots && lostSlot?.date === date && !openSlots.some((slot) => slot.slotId === lostSlot.slotId);
  const visibleSlots = showLost
    ? [...openSlots, { ...lostSlot, taken: true }].sort((a, b) => a.startTime.localeCompare(b.startTime))
    : openSlots;

  const pet = pets.pets.find((item) => item.petId === form.petId) || null;
  const reasonLength = form.reason.trim().length;
  const reasonValid = reasonLength >= 3 && reasonLength <= 300;
  const canSubmit = Boolean(selected && pet && reasonValid) && !submitting;
  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index));

  const changeDate = (next) => {
    setDate(next);
    setSelected(null);
    setSubmitError(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const booking = await holdBooking({
        clinicId,
        slotId: selected.slotId,
        petId: pet.petId,
        reason: form.reason.trim(),
        triageSessionId,
      });
      onHeld(booking);
    } catch (err) {
      const code = errorCode(err);
      if (code === "SLOT_UNAVAILABLE" || code === "SLOT_NOT_FOUND") {
        setLostSlot(selected);
        setSelected(null);
        setRefreshKey((key) => key + 1);
      } else {
        setSubmitError(errorMessage(err, "We couldn't hold this slot. Please try again."));
      }
      setSubmitting(false);
    }
  };

  const needsNewSlot = Boolean(lostSlot) && !selected;
  let ctaLabel = "Hold Slot for 15 Minutes";
  if (needsNewSlot) ctaLabel = "Select a new slot first";

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-6 grid items-start gap-6 lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1fr)_34rem] xl:grid-cols-[minmax(0,744px)_minmax(0,1fr)]">
      {needsNewSlot && (
        <div role="alert" className="rounded-xl bg-red-100 p-5 text-red-700 lg:col-start-2 lg:row-start-1">
          <h2 className="text-lg font-semibold">Slot no longer available</h2>
          <p className="mt-1 text-sm">
            Another owner booked or held this slot. Choose another available time. No payment has been taken.
          </p>
        </div>
      )}

      <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <div className={`${cardClass} space-y-4`}>
          <label className="block text-sm font-medium">
            Pet
            <select
              value={pet ? pet.petId : ""}
              onChange={(event) => onFormChange({ petId: event.target.value })}
              disabled={pets.loading}
              className={fieldClass}
            >
              <option value="">{pets.loading ? "Loading pets..." : "Select a pet"}</option>
              {pets.pets.map((item) => (
                <option key={item.petId} value={item.petId}>
                  {item.name} · {item.breed || item.species}
                </option>
              ))}
            </select>
          </label>
          {pets.error && !pets.loading && (
            <p role="alert" className="text-sm text-red-700">
              {pets.error}{" "}
              <button type="button" onClick={pets.retry} className="font-semibold underline">
                Try again
              </button>
            </p>
          )}
          {!pets.loading && !pets.error && pets.pets.length === 0 && (
            <p className="break-words text-sm">
              You have no pets yet.{" "}
              <Link to="/pets" className="font-semibold underline">
                Add a pet
              </Link>{" "}
              before booking.
            </p>
          )}
          {pet?.petvaxShareCode && (
            <p className="flex gap-2 rounded-lg bg-petcare-sage p-3 text-xs">
              <Info className="h-4 w-4 shrink-0 text-petcare-secondary" aria-hidden="true" />
              PetVax Share Code {pet.petvaxShareCode} will be attached to this booking.
            </p>
          )}
          <label className="block text-sm font-medium">
            Reason for visit
            <textarea
              value={form.reason}
              onChange={(event) => onFormChange({ reason: event.target.value })}
              rows={3}
              maxLength={300}
              placeholder="e.g. Loss of appetite and low energy"
              aria-describedby="reason-help"
              className={fieldClass}
            />
          </label>
          <p id="reason-help" className="text-xs text-petcare-heading/70">
            {reasonLength > 0 && reasonLength < 3 ? "Enter at least 3 characters. " : ""}
            {reasonLength}/300
          </p>
        </div>

        <section className={cardClass}>
          <h2 className="text-xl font-bold">1. Choose a date</h2>
          <p className="mt-1 text-sm text-petcare-heading/70">
            {formatDate(date, { month: "long", year: "numeric" })}
          </p>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 md:gap-3">
            {days.map((day) => (
              <button
                key={day}
                type="button"
                onClick={() => changeDate(day)}
                aria-pressed={day === date}
                aria-label={formatDate(day)}
                className={`min-w-[3.5rem] flex-1 rounded-lg border px-2 py-3 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-petcare-secondary ${
                  day === date
                    ? "border-petcare-primary bg-petcare-primary text-white"
                    : "border-petcare-border bg-petcare-card hover:bg-petcare-sage"
                }`}
              >
                <span className="block text-xs">{formatDate(day, { weekday: "short" })}</span>
                <span className="mt-1 block text-xl font-bold">{formatDate(day, { day: "numeric" })}</span>
              </button>
            ))}
          </div>
          <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            Another date
            <input
              type="date"
              min={today}
              value={date}
              onChange={(event) => event.target.value && changeDate(event.target.value)}
              className="rounded-lg border border-petcare-border bg-petcare-card px-3 py-2 text-sm"
            />
          </label>
        </section>

        <section className={cardClass}>
          <h2 className="text-xl font-bold">2. Choose a time</h2>
          <p className="mt-1 text-sm text-petcare-heading/70">Philippine time (PHT)</p>
          {loadingSlots && (
            <p role="status" className="mt-4 flex items-center gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading time slots...
            </p>
          )}
          {slotError && (
            <p role="alert" className="mt-4 text-sm text-red-700">
              {slotError}{" "}
              <button
                type="button"
                onClick={() => {
                  setSlotState({ date: null, slots: [], error: null });
                  setRefreshKey((key) => key + 1);
                }}
                className="font-semibold underline"
              >
                Try again
              </button>
            </p>
          )}
          {!loadingSlots && !slotError && visibleSlots.length === 0 && (
            <p className="mt-4 text-sm">No available times on this date. Try another day.</p>
          )}
          {visibleSlots.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
              {visibleSlots.map((slot) => {
                const active = selected?.slotId === slot.slotId;
                let tone = "border-petcare-secondary bg-petcare-card hover:bg-petcare-sage";
                if (active) tone = "border-petcare-primary bg-petcare-primary text-white";
                if (slot.taken) tone = "cursor-not-allowed border-petcare-border bg-petcare-border/50 text-petcare-heading/60";
                return (
                  <button
                    key={slot.slotId}
                    type="button"
                    disabled={slot.taken || submitting}
                    aria-pressed={active}
                    onClick={() => {
                      setSelected(slot);
                      setSubmitError(null);
                    }}
                    className={`rounded-lg border px-2 py-3 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2 ${tone}`}
                  >
                    {slot.startTime} · {slot.taken ? "Taken" : active ? "Selected" : "Available"}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className={`lg:col-start-2 ${needsNewSlot ? "lg:row-start-2" : "lg:row-start-1"}`}>
        <SummaryCard
          clinicName={clinic.name}
          clinicAddress={clinic.address}
          petName={pet?.name}
          date={selected?.date}
          startTime={selected?.startTime}
          endTime={selected?.endTime}
          fee={clinic.consultationFee}
        >
          {submitError && (
            <p role="alert" className="rounded-lg bg-red-100 px-3 py-2.5 text-sm text-red-700">
              {submitError}
            </p>
          )}
          <button type="submit" disabled={!canSubmit} className={primaryButton}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {ctaLabel}
          </button>
          <p className="text-xs text-petcare-heading/70">
            Select a time, a pet and a reason. No payment is taken at this step.
          </p>
        </SummaryCard>
      </div>
    </form>
  );
}

function HeldStep({ booking, clinic, onExpired, onReleased, onStale }) {
  const navigate = useNavigate();
  const [releasing, setReleasing] = useState(false);
  const [error, setError] = useState(null);
  const [redirecting, setRedirecting] = useState(false);
  const [checkoutOpened, setCheckoutOpened] = useState(false);

  const handleRelease = async () => {
    setReleasing(true);
    setError(null);
    try {
      await releaseBooking(booking.bookingId);
      onReleased();
    } catch (err) {
      setReleasing(false);
      if (errorCode(err) === "BOOKING_NOT_HELD") {
        onStale();
      } else {
        setError(errorMessage(err, "We couldn't release this hold. Please try again."));
      }
    }
  };

  const handleCheckout = async () => {
    setRedirecting(true);
    setError(null);
    try {
      const res = await createCheckoutSession(booking.bookingId);
      if (!res?.checkoutUrl) {
        throw new Error("Missing checkout URL");
      }
      if (isTauriDesktop) {
        const { openUrl } = await import("@tauri-apps/plugin-opener");
        await openUrl(res.checkoutUrl);
        setCheckoutOpened(true);
        setRedirecting(false);
        return;
      }
      window.location.assign(res.checkoutUrl);
    } catch (err) {
      const code = errorCode(err);
      if (code === "HOLD_EXPIRED") {
        onExpired();
        return;
      }
      if (code === "BOOKING_NOT_HELD") {
        onStale();
        return;
      }
      setRedirecting(false);
      setError(errorMessage(err, "We couldn't open Maya Checkout. Please try again."));
    }
  };

  return (
    <div className="mx-auto mt-6 max-w-xl space-y-4">
      <HoldCountdownBanner holdExpiresAt={booking.holdExpiresAt} onExpired={onExpired} />
      <SummaryCard
        clinicName={booking.clinicName}
        clinicAddress={clinic.address}
        petName={booking.petName}
        date={booking.slotDate}
        startTime={booking.slotStartTime}
        endTime={booking.slotEndTime}
        fee={booking.consultationFee}
      >
        <p className="text-sm">
          <span className="text-petcare-heading/70">Reason for visit: </span>
          {booking.reason}
        </p>
        {error && (
          <p role="alert" className="rounded-lg bg-red-100 px-3 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={handleCheckout}
          disabled={releasing || redirecting || (isTauriDesktop && checkoutOpened)}
          className={primaryButton}
        >
          {redirecting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {redirecting
            ? isTauriDesktop
              ? "Opening Maya Checkout..."
              : "Redirecting to Maya Checkout..."
            : checkoutOpened
              ? "Maya Checkout Opened"
              : "Proceed to Payment"}
        </button>
        {isTauriDesktop && checkoutOpened && (
          <button
            type="button"
            onClick={() => navigate(`/bookings/${encodeURIComponent(booking.bookingId)}/return`)}
            className={secondaryButton}
          >
            Check Payment Status
          </button>
        )}
        <button
          type="button"
          onClick={handleRelease}
          disabled={releasing || redirecting || (isTauriDesktop && checkoutOpened)}
          className={secondaryButton}
        >
          {releasing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Release Hold
        </button>
      </SummaryCard>
    </div>
  );
}

function BookingFlow({ clinicId }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const bookingId = searchParams.get("bookingId");
  const triageSessionId = searchParams.get("triageSessionId") || null;

  const [loaded, setLoaded] = useState({ id: null, booking: null, error: null, code: null });
  const [attempt, setAttempt] = useState(0);
  const [expiredId, setExpiredId] = useState(null);
  const [form, setForm] = useState({ petId: "", reason: "" });

  const current = bookingId && loaded.id === bookingId ? loaded : null;
  const booking = current?.booking || null;
  const needsFetch = Boolean(bookingId) && !current;

  // Restores the hold after a refresh. Skipped when the booking is already in memory.
  useEffect(() => {
    if (!needsFetch) return undefined;
    let cancelled = false;
    getBooking(bookingId)
      .then((data) => {
        if (!cancelled) setLoaded({ id: bookingId, booking: data, error: null, code: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setLoaded({
          id: bookingId,
          booking: null,
          error: errorMessage(err, "We couldn't load your booking. Please try again."),
          code: errorCode(err),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [needsFetch, bookingId, attempt]);

  // A booking id paired with the wrong clinic in the URL is moved to the right one.
  const wrongClinic = booking && booking.clinicId !== clinicId;
  useEffect(() => {
    if (wrongClinic) {
      navigate(`/book/${booking.clinicId}?bookingId=${booking.bookingId}`, { replace: true });
    }
  }, [wrongClinic, booking, navigate]);

  // Router state survives a reload but not a pasted link, so every field has a fallback.
  const passed = location.state?.clinic?.clinicId === clinicId ? location.state.clinic : null;
  const clinic = {
    name: passed?.name || booking?.clinicName || "Selected clinic",
    address: passed?.address || null,
    consultationFee: passed?.consultationFee ?? booking?.consultationFee ?? null,
  };

  const writeBookingParam = useCallback(
    (id) => {
      const next = new URLSearchParams(searchParams);
      if (id) next.set("bookingId", id);
      else next.delete("bookingId");
      // Keep the clinic details when the URL changes, including ones learned from the booking.
      const state = passed || booking
        ? {
            ...location.state,
            clinic: passed || { clinicId, name: booking.clinicName, consultationFee: booking.consultationFee },
          }
        : location.state;
      setSearchParams(next, { replace: true, state });
    },
    [searchParams, passed, booking, clinicId, location.state, setSearchParams],
  );

  const reset = () => {
    setExpiredId(null);
    setLoaded({ id: null, booking: null, error: null, code: null });
    writeBookingParam(null);
  };

  const refetch = () => {
    setLoaded({ id: null, booking: null, error: null, code: null });
    setAttempt((value) => value + 1);
  };

  let content;
  if (!bookingId) {
    content = (
      <SelectStep
        clinicId={clinicId}
        clinic={clinic}
        triageSessionId={triageSessionId}
        form={form}
        onFormChange={(changes) => setForm((prev) => ({ ...prev, ...changes }))}
        onHeld={(created) => {
          setLoaded({ id: created.bookingId, booking: created, error: null, code: null });
          writeBookingParam(created.bookingId);
        }}
      />
    );
  } else if (!current || wrongClinic) {
    content = (
      <p role="status" className="mt-6 flex items-center gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Restoring your booking...
      </p>
    );
  } else if (current.error) {
    const permanent = current.code === "BOOKING_NOT_FOUND" || current.code === "NOT_YOUR_BOOKING";
    content = permanent ? (
      <RecoveryCard title="Booking unavailable" message={current.error} onReset={reset} />
    ) : (
      <div role="alert" className={`${cardClass} mt-6 max-w-xl space-y-3`}>
        <p className="text-sm text-red-700">{current.error}</p>
        <button type="button" onClick={refetch} className={primaryButton}>
          Try again
        </button>
        <button type="button" onClick={reset} className={secondaryButton}>
          Choose Another Time Slot
        </button>
      </div>
    );
  } else if (booking.status === "EXPIRED" || (booking.status === "HELD" && expiredId === booking.bookingId)) {
    content = (
      <RecoveryCard
        title="Your hold has expired"
        message="The 15-minute window ended and the slot is open to others again. No payment has been taken."
        onReset={reset}
      />
    );
  } else if (booking.status === "CANCELLED") {
    content = (
      <RecoveryCard tone="info" title="Hold released" message="This booking was cancelled." onReset={reset} />
    );
  } else if (booking.status === "HELD") {
    content = (
      <HeldStep
        key={booking.bookingId}
        booking={booking}
        clinic={clinic}
        onExpired={() => setExpiredId(booking.bookingId)}
        onReleased={reset}
        onStale={refetch}
      />
    );
  } else {
    content = (
      <RecoveryCard
        tone="info"
        title={booking.status === "COMPLETED" ? "Visit completed" : "Booking confirmed"}
        message={`${booking.petName} · ${formatDate(booking.slotDate)} · ${formatTimeRange(booking.slotStartTime, booking.slotEndTime)} PHT`}
        onReset={reset}
      />
    );
  }

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <h1 className="text-3xl font-bold md:text-4xl">Book a vet visit</h1>
        <p className="mt-2 break-words text-petcare-heading/70">{clinic.name} · One step closer to feeling better.</p>
        <p className="mt-4 flex gap-2 text-sm text-petcare-secondary">
          <Link to="/clinics" className="hover:underline">
            Clinic
          </Link>
          <span aria-hidden="true">/</span>
          <span aria-current="step" className="font-semibold">
            Appointment
          </span>
          <span aria-hidden="true">/</span>
          <span>Payment</span>
        </p>
        {content}
      </main>
    </div>
  );
}

export default function BookAppointment() {
  const { clinicId } = useParams();
  return <BookingFlow key={clinicId} clinicId={clinicId} />;
}
