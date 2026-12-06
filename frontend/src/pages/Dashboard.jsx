import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { pingAdmin } from "../services/meApi";
import { getPets } from "../services/petApi";
import { getTriageHistory } from "../services/triageApi";
import { getOwnerBookings } from "../services/bookingApi";
import { formatDate, formatTimeRange, manilaToday } from "../components/booking/bookingUtils";
import { formatPeso } from "../components/clinic/clinicUtils";
import { getApiError } from "../utils/apiErrors";
import Navbar from "../components/Navbar";
import PetAvatar from "../components/pets/PetAvatar";
import PetFormModal from "../components/pets/PetFormModal";
import PetProfileModal from "../components/pets/PetProfileModal";
import { formatAge } from "../components/pets/petUtils";
import { formatTriageDate, symptomTitle } from "../components/triage/triageUtils";

const TRIAGE_STYLES = {
  URGENT: { icon: Clock, className: "bg-amber-100 text-amber-700" },
  ROUTINE: { icon: CheckCircle2, className: "bg-emerald-100 text-emerald-700" },
  EMERGENCY: { icon: AlertTriangle, className: "bg-red-100 text-red-700" },
};

function greetingForHour(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function pad(count) {
  return String(count).padStart(2, "0");
}

function isPaymentHistoryBooking(booking) {
  const status = String(booking.status || "").toUpperCase();
  const paymentStatus = String(booking.paymentStatus || "").toUpperCase();
  if (status === "HELD" || status === "EXPIRED") return false;
  if (status === "CANCELLED" && paymentStatus !== "PAID") return false;
  return paymentStatus === "PAID" || status === "CONFIRMED" || status === "COMPLETED";
}

function paymentDateValue(booking) {
  return [booking.paidAt, booking.updatedAt, booking.slotDate, booking.createdAt].find((value) => {
    return value && Number.isFinite(Date.parse(value));
  });
}

function paymentTimestamp(booking) {
  const value = paymentDateValue(booking);
  return value ? Date.parse(value) : 0;
}

function formatPaymentDate(booking) {
  const value = paymentDateValue(booking);
  if (!value) return "Date unavailable";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Manila",
  }).format(new Date(value));
}

function formatPaymentAmount(booking) {
  const amount = booking.amountCentavos != null
    ? Number(booking.amountCentavos) / 100
    : Number(booking.consultationFee);
  return formatPeso(amount);
}

function TriageBadge({ level }) {
  const style = TRIAGE_STYLES[level] ?? TRIAGE_STYLES.ROUTINE;
  const Icon = style.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide ${style.className}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {level}
    </span>
  );
}

function SectionHeading({ children }) {
  return (
    <h2 className="mb-4 text-xl font-semibold text-petcare-heading md:text-2xl">{children}</h2>
  );
}

function StatCard({ value, shortLabel, title, description }) {
  return (
    <div className="flex flex-col items-start gap-1 rounded-xl border border-petcare-border bg-petcare-card p-3 md:flex-row md:items-center md:gap-6 md:p-6">
      <span className="text-2xl font-semibold text-petcare-heading md:text-4xl">{value}</span>
      <div className="min-w-0">
        <p className="text-xs text-petcare-heading/70 md:hidden">{shortLabel}</p>
        <p className="hidden text-base font-semibold text-petcare-heading md:block">{title}</p>
        <p className="mt-1 hidden text-sm text-petcare-heading/70 md:block">{description}</p>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { firebaseUser, profile, role, clinicId, authError, refreshClaims, logout } = useAuth();

  const [notice, setNotice] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState(null);
  const [pinging, setPinging] = useState(false);
  const [pingResult, setPingResult] = useState(null);
  const [signingOut, setSigningOut] = useState(false);

  const [pets, setPets] = useState([]);
  const [petsStatus, setPetsStatus] = useState("loading");
  const [petsError, setPetsError] = useState("");
  const [petModal, setPetModal] = useState(null); // { type: "view" | "edit", pet }

  const [triage, setTriage] = useState([]);
  const [triageStatus, setTriageStatus] = useState("loading");
  const [triageError, setTriageError] = useState("");

  const [appointments, setAppointments] = useState([]);
  const [appointmentsStatus, setAppointmentsStatus] = useState("loading");
  const [appointmentsError, setAppointmentsError] = useState("");

  const loadPets = useCallback(async () => {
    setPetsStatus("loading");
    setPetsError("");
    try {
      const data = await getPets();
      setPets(Array.isArray(data) ? data : []);
      setPetsStatus("ready");
    } catch (error) {
      setPetsError(getApiError(error).message);
      setPetsStatus("error");
    }
  }, []);

  useEffect(() => {
    let active = true;
    getPets()
      .then((data) => {
        if (!active) return;
        setPets(Array.isArray(data) ? data : []);
        setPetsStatus("ready");
      })
      .catch((error) => {
        if (!active) return;
        setPetsError(getApiError(error).message);
        setPetsStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const retryLoadPets = () => {
    loadPets();
  };

  const loadAppointments = useCallback(async () => {
    setAppointmentsStatus("loading");
    setAppointmentsError("");
    try {
      const data = await getOwnerBookings();
      setAppointments(Array.isArray(data) ? data : []);
      setAppointmentsStatus("ready");
    } catch (error) {
      setAppointmentsError(getApiError(error).message);
      setAppointmentsStatus("error");
    }
  }, []);

  useEffect(() => {
    let active = true;
    getOwnerBookings()
      .then((data) => {
        if (!active) return;
        setAppointments(Array.isArray(data) ? data : []);
        setAppointmentsStatus("ready");
      })
      .catch((error) => {
        if (!active) return;
        setAppointmentsError(getApiError(error).message);
        setAppointmentsStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const loadTriage = useCallback(async () => {
    setTriageStatus("loading");
    setTriageError("");
    try {
      const data = await getTriageHistory(3);
      setTriage(Array.isArray(data) ? data : []);
      setTriageStatus("ready");
    } catch (error) {
      setTriageError(getApiError(error).message);
      setTriageStatus("error");
    }
  }, []);

  useEffect(() => {
    let active = true;
    getTriageHistory(3)
      .then((data) => {
        if (!active) return;
        setTriage(Array.isArray(data) ? data : []);
        setTriageStatus("ready");
      })
      .catch((error) => {
        if (!active) return;
        setTriageError(getApiError(error).message);
        setTriageStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePetSaved = async (saved) => {
    const wasCreated = petModal?.type === "create";
    setNotice(wasCreated ? `${saved.name} was added to your pets.` : `${saved.name}’s profile was updated.`);
    setPetModal(null);
    await loadPets();
  };

  const displayName =
    firebaseUser?.displayName?.trim().split(/\s+/)[0] ||
    firebaseUser?.email?.split("@")[0] ||
    "";
  const firstName = profile?.firstName || displayName;
  const greeting = greetingForHour(new Date().getHours());

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshStatus(null);
    try {
      const result = await refreshClaims();
      setRefreshStatus({
        ok: true,
        message: `Claims refreshed. role=${result.role ?? "none"}, clinicId=${
          result.clinicId ?? "none"
        }`,
      });
    } catch (error) {
      setRefreshStatus({
        ok: false,
        message: error?.apiError?.message || error?.message || "Failed to refresh claims.",
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handlePing = async () => {
    setPinging(true);
    setPingResult(null);
    try {
      const data = await pingAdmin();
      setPingResult({ label: "200 OK", body: data });
    } catch (error) {
      const status = error?.response?.status;
      const body =
        error?.apiError ||
        error?.response?.data || {
          status: status ?? null,
          message: error?.message || "Request failed.",
        };
      setPingResult({
        label: status === 403 ? "403 FORBIDDEN" : `${status ?? "ERROR"}`,
        body,
      });
    } finally {
      setPinging(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } catch {
      setSigningOut(false);
    }
  };

  const btnPrimary =
    "inline-flex items-center justify-center gap-2 rounded-lg bg-petcare-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary disabled:cursor-not-allowed disabled:opacity-60";
  const btnOutline =
    "inline-flex items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:cursor-not-allowed disabled:opacity-60";

  const devRows = [
    { label: "UID", value: firebaseUser?.uid },
    { label: "Email", value: firebaseUser?.email || profile?.email },
    { label: "Full Name", value: profile?.fullName },
    { label: "Clinic ID", value: clinicId ?? "none" },
  ];

  const upcomingAppointments = appointments
    .filter((appointment) =>
      ["CONFIRMED", "HELD"].includes(appointment.status) && appointment.slotDate >= manilaToday())
    .sort(
      (a, b) =>
        (a.slotDate || "").localeCompare(b.slotDate || "") ||
        (a.slotStartTime || "").localeCompare(b.slotStartTime || ""),
    )
    .slice(0, 3);
  const paymentHistory = appointments
    .filter(isPaymentHistoryBooking)
    .sort((a, b) => paymentTimestamp(b) - paymentTimestamp(a))
    .slice(0, 5);

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-petcare-heading md:text-4xl">
              {greeting}
              {firstName ? `, ${firstName}.` : "."}
            </h1>
            <p className="mt-2 text-base text-petcare-heading/70">
              A little care goes a long way.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/clinics")}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-petcare-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-petcare-secondary md:w-auto"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Book a visit
          </button>
        </div>

        {authError && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-petcare-border bg-petcare-sage px-4 py-3 text-sm"
          >
            {authError}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mt-6 flex items-start justify-between gap-3 rounded-lg border border-petcare-border bg-petcare-sage px-4 py-3 text-sm"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="shrink-0 text-petcare-heading/60 hover:text-petcare-heading"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="mt-6 grid grid-cols-3 gap-3 md:mt-8 md:gap-6">
          <StatCard
            value={petsStatus === "ready" ? pad(pets.length) : "–"}
            shortLabel="My pets"
            title="Your pets"
            description="Healthy routines, happy companions"
          />
          <StatCard
            value={appointmentsStatus === "ready" ? pad(upcomingAppointments.length) : "–"}
            shortLabel="Upcoming"
            title="Upcoming appointments"
            description="Your next scheduled visits"
          />
          <StatCard
            value={triageStatus === "ready" ? pad(triage.length) : "–"}
            shortLabel="Triage checks"
            title="Recent triage checks"
            description="Guidance when you need it"
          />
        </div>

        <div className="mt-10 grid gap-x-6 gap-y-10 lg:grid-cols-[1.8fr_1fr]">
          <section aria-labelledby="appointments-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <SectionHeading>
                <span id="appointments-heading">Upcoming appointments</span>
              </SectionHeading>
              <Link
                to="/appointments"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-petcare-secondary hover:bg-petcare-sage"
              >
                View all appointments
              </Link>
            </div>
            {appointmentsStatus === "loading" && (
              <p role="status" className="flex items-center gap-3 rounded-xl border border-petcare-border bg-petcare-card p-5 text-sm text-petcare-heading/70">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Loading your appointments...
              </p>
            )}
            {appointmentsStatus === "error" && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                <p className="font-semibold">We couldn’t load your appointments.</p>
                <p className="mt-1 text-red-700">{appointmentsError}</p>
                <button type="button" onClick={loadAppointments} className={`${btnOutline} mt-3 !px-3 !py-2`}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </button>
              </div>
            )}
            {appointmentsStatus === "ready" && upcomingAppointments.length === 0 && (
              <div className="rounded-xl border border-dashed border-petcare-border bg-petcare-card p-5 text-center">
                <p className="text-base font-semibold text-petcare-heading">No upcoming appointments</p>
                <p className="mt-1 text-sm text-petcare-heading/70">
                  Your confirmed visits and active holds will appear here.
                </p>
                <Link to="/clinics" className={`${btnPrimary} mt-4`}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Book a visit
                </Link>
              </div>
            )}
            {appointmentsStatus === "ready" && upcomingAppointments.length > 0 && (
              <div className="space-y-4">
                {upcomingAppointments.map((apt) => (
                <article
                  key={apt.bookingId}
                  className="rounded-xl border border-petcare-border bg-petcare-card p-5"
                >
                  <div className="flex gap-4">
                    <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-lg bg-petcare-sage">
                      <span className="text-xs font-semibold uppercase text-petcare-heading/70">
                        {formatDate(apt.slotDate, { month: "short" })}
                      </span>
                      <span className="text-2xl font-semibold text-petcare-heading">
                        {formatDate(apt.slotDate, { day: "2-digit" })}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-base font-semibold text-petcare-heading md:text-lg">
                          {apt.petName || "Your pet"} · {apt.reason || "Veterinary visit"}
                        </h3>
                        <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-petcare-sage px-3 py-1 text-xs font-medium text-petcare-heading sm:inline-flex">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {apt.status === "HELD" ? "Payment pending" : "Confirmed"}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-petcare-heading/70">{apt.clinicName}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="space-y-1.5 text-sm text-petcare-heading/70">
                      <p>{formatDate(apt.slotDate)} · {formatTimeRange(apt.slotStartTime, apt.slotEndTime)} PHT</p>
                      <p>
                        {apt.paymentStatus === "PAID"
                          ? "Paid via Maya"
                          : `Payment ${apt.status === "HELD" ? "due" : "status"} · ${apt.paymentStatus || "UNPAID"}`}
                      </p>
                    </div>
                    <Link
                      to="/appointments"
                      className={`${btnOutline} w-full sm:w-auto`}
                    >
                      View appointments
                    </Link>
                  </div>
                </article>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="pets-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2
                id="pets-heading"
                className="text-xl font-semibold text-petcare-heading md:text-2xl"
              >
                Your pets
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/pets"
                  className="rounded-lg px-3 py-2 text-sm font-semibold text-petcare-secondary hover:bg-petcare-sage"
                >
                  View all pets
                </Link>
                <button
                  type="button"
                  onClick={() => setPetModal({ type: "create" })}
                  className={`${btnPrimary} !px-3 !py-2`}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add a pet
                </button>
              </div>
            </div>

            {petsStatus === "loading" && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-3 rounded-xl border border-petcare-border bg-petcare-card p-5 text-sm text-petcare-heading/70"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Loading your pets...
              </div>
            )}

            {petsStatus === "error" && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                <p className="font-semibold">We couldn’t load your pets.</p>
                <p className="mt-1 text-red-700">{petsError}</p>
                <button type="button" onClick={retryLoadPets} className={`${btnOutline} mt-3 !px-3 !py-2`}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </button>
              </div>
            )}

            {petsStatus === "ready" && pets.length === 0 && (
              <div className="rounded-xl border border-dashed border-petcare-border bg-petcare-card p-5 text-center">
                <p className="text-base font-semibold text-petcare-heading">No pets yet</p>
                <p className="mt-1 text-sm text-petcare-heading/70">
                  Add a pet to keep health notes and PetVax codes in one place.
                </p>
                <Link to="/pets" className={`${btnPrimary} mt-4`}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add your first pet
                </Link>
              </div>
            )}

            {petsStatus === "ready" && pets.length > 0 && (
              <div className="space-y-4">
                {pets.map((pet) => (
                  <article
                    key={pet.petId}
                    role="button"
                    tabIndex={0}
                    onClick={() => setPetModal({ type: "view", pet })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setPetModal({ type: "view", pet });
                      }
                    }}
                    className="cursor-pointer rounded-xl border border-petcare-border bg-petcare-card p-5 transition hover:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary"
                  >
                    <div className="flex items-center gap-4">
                      <PetAvatar species={pet.species} size="md" />
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-semibold text-petcare-heading">{pet.name}</h3>
                        <p className="mt-1 text-sm text-petcare-heading/70">
                          {pet.breed} · {formatAge(pet.birthDate)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 hidden sm:block">
                      {pet.petvaxShareCode && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-petcare-sage px-3 py-1 text-xs font-medium text-petcare-heading">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          PetVax connected
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="triage-heading">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2
                id="triage-heading"
                className="text-xl font-semibold text-petcare-heading md:text-2xl"
              >
                Recent triage results
              </h2>
              <Link to="/triage" className={`${btnPrimary} !px-3 !py-2`}>
                Start triage
              </Link>
            </div>

            {triageStatus === "loading" && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-3 rounded-xl border border-petcare-border bg-petcare-card p-5 text-sm text-petcare-heading/70"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Loading triage results...
              </div>
            )}

            {triageStatus === "error" && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                <p className="font-semibold">We couldn’t load your triage results.</p>
                <p className="mt-1 text-red-700">{triageError}</p>
                <button type="button" onClick={loadTriage} className={`${btnOutline} mt-3 !px-3 !py-2`}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </button>
              </div>
            )}

            {triageStatus === "ready" && triage.length === 0 && (
              <div className="rounded-xl border border-dashed border-petcare-border bg-petcare-card p-5 text-center">
                <p className="text-base font-semibold text-petcare-heading">No triage checks yet</p>
                <p className="mt-1 text-sm text-petcare-heading/70">
                  Describe your pet’s symptoms to get guidance on how urgently to see a vet.
                </p>
                <Link to="/triage" className={`${btnPrimary} mt-4`}>
                  Start triage
                </Link>
              </div>
            )}

            {triageStatus === "ready" && triage.length > 0 && (
              <div className="divide-y divide-petcare-border overflow-hidden rounded-xl border border-petcare-border bg-petcare-card">
                {triage.map((item) => (
                  <Link
                    key={item.sessionId}
                    to={`/triage?session=${encodeURIComponent(item.sessionId)}`}
                    className="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-petcare-sage/60 focus:outline-none focus-visible:bg-petcare-sage/60 md:grid md:grid-cols-[96px_1fr_72px_auto]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-petcare-heading">
                        {item.petName || item.species}
                      </p>
                      <p className="mt-0.5 text-xs text-petcare-heading/60 md:hidden">
                        {formatTriageDate(item.createdAt, { short: true })}
                      </p>
                    </div>
                    <p className="hidden truncate text-sm text-petcare-heading/70 md:block">
                      {symptomTitle(item.symptoms, 32)}
                    </p>
                    <p className="hidden text-sm text-petcare-heading/70 md:block">
                      {formatTriageDate(item.createdAt, { short: true })}
                    </p>
                    <TriageBadge level={item.urgency} />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="payments-heading">
            <SectionHeading>
              <span id="payments-heading">Payment history</span>
            </SectionHeading>
            <div className="divide-y divide-petcare-border rounded-xl border border-petcare-border bg-petcare-card">
              {appointmentsStatus === "loading" && (
                <p role="status" className="px-5 py-6 text-center text-sm text-petcare-heading/70">
                  Loading payment history...
                </p>
              )}
              {appointmentsStatus === "error" && (
                <p role="alert" className="px-5 py-6 text-center text-sm text-red-700">
                  Payment history is unavailable.
                </p>
              )}
              {appointmentsStatus === "ready" && paymentHistory.length === 0 && (
                <p className="px-5 py-6 text-center text-sm text-petcare-heading/70">
                  No completed payments yet
                </p>
              )}
              {appointmentsStatus === "ready" && paymentHistory.map((booking) => (
                <div key={booking.bookingId} className="flex items-start gap-3 px-5 py-4">
                  <CreditCard
                    className="mt-0.5 h-5 w-5 shrink-0 text-petcare-secondary"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-petcare-heading">
                      {booking.petName?.trim() || "Your pet"} · {booking.reason?.trim() || "Consultation"}
                    </p>
                    <p className="mt-1 text-xs text-petcare-heading/60">
                      {formatPaymentDate(booking)} · {booking.paymentProvider?.trim() || (booking.paymentStatus === "PAID" ? "Maya" : "Payment")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-petcare-heading">{formatPaymentAmount(booking)}</p>
                    <p className="mt-1 text-xs font-medium text-emerald-700">Paid</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <details className="group mt-12 rounded-xl border border-petcare-border bg-petcare-card">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 text-sm font-semibold text-petcare-heading">
            <ShieldCheck className="h-4 w-4 text-petcare-secondary" aria-hidden="true" />
            Developer tools: Auth &amp; RBAC verification (Sprint 1)
          </summary>

          <div className="space-y-6 border-t border-petcare-border px-5 py-5">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-base font-semibold text-petcare-heading">Current user</h3>
                <span className="rounded-full bg-petcare-sage px-3 py-1 text-xs font-bold tracking-wide text-petcare-primary">
                  {role ?? "NO ROLE"}
                </span>
              </div>
              <dl className="divide-y divide-petcare-border">
                {devRows.map((row) => (
                  <div key={row.label} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:gap-4">
                    <dt className="w-28 shrink-0 text-sm font-medium text-petcare-heading/60">
                      {row.label}
                    </dt>
                    <dd className="break-all text-sm text-petcare-heading">{row.value || "—"}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className={btnPrimary}
              >
                {refreshing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Refresh Claims
              </button>
              {refreshStatus && (
                <p
                  role="status"
                  className="mt-3 rounded-lg border border-petcare-border bg-petcare-sage px-3 py-2 text-sm"
                >
                  {refreshStatus.message}
                </p>
              )}
            </div>

            <div>
              <button type="button" onClick={handlePing} disabled={pinging} className={btnPrimary}>
                {pinging ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Activity className="h-4 w-4" />
                )}
                Test Admin Ping (GET /api/admin/ping)
              </button>
              {pingResult && (
                <div className="mt-3">
                  <p className="mb-2 text-sm font-semibold text-petcare-heading">
                    Response: {pingResult.label}
                  </p>
                  <pre className="overflow-x-auto rounded-lg border border-petcare-border bg-petcare-sage p-4 text-xs leading-relaxed text-petcare-heading">
                    {JSON.stringify(pingResult.body, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3 border-t border-petcare-border pt-5">
              <Link to="/admin/verify" className={btnOutline}>
                <ShieldCheck className="h-4 w-4" />
                Go to /admin/verify
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className={btnOutline}
              >
                {signingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                Sign Out
              </button>
            </div>
          </div>
        </details>
      </main>

      <PetProfileModal
        open={petModal?.type === "view"}
        pet={petModal?.pet}
        onClose={() => setPetModal(null)}
        onEdit={(pet) => setPetModal({ type: "edit", pet })}
      />
      <PetFormModal
        open={petModal?.type === "create" || petModal?.type === "edit"}
        mode={petModal?.type === "edit" ? "edit" : "create"}
        pet={petModal?.pet}
        onClose={() => setPetModal(null)}
        onSaved={handlePetSaved}
      />
    </div>
  );
}
