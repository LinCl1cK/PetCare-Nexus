import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Filter,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  List as ListIcon,
  MapPin,
  Navigation,
  Search,
  X,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Navbar from "../components/Navbar";
import ClinicCard, { OpenPill } from "../components/clinic/ClinicCard";
import MapView from "../components/clinic/MapView";
import { directionsUrl, formatDistance, formatPeso, todayHoursLabel } from "../components/clinic/clinicUtils";
import { URGENCY_META, normalizeUrgency } from "../components/triage/triageUtils";
import { useGeolocation } from "../hooks/useGeolocation";
import { geocodeAddress, searchClinics } from "../services/clinicApi";

const RADIUS_OPTIONS = [5, 10, 15, 25];
const DEFAULT_RADIUS = 15;

/** Reads the deep link written by the triage page: /clinics?urgency=EMERGENCY&q=Emergency%20Care */
function readTriageContext(params) {
  const urgency = normalizeUrgency(params.get("urgency"));
  if (!urgency) return null;
  return { urgency, q: (params.get("q") || "").trim().slice(0, 100) };
}

function TriageContextBanner({ context, canClearFilter, onClearFilter, onDismiss }) {
  const meta = URGENCY_META[context.urgency];
  const Icon = meta.icon;
  const tone =
    context.urgency === "EMERGENCY"
      ? "bg-triage-emergency-bg text-triage-emergency-text"
      : context.urgency === "URGENT"
        ? "bg-triage-urgent-bg text-triage-urgent-text"
        : "bg-triage-routine-bg text-triage-routine-text";
  return (
    <div role="status" className={`rounded-xl p-4 ${tone}`}>
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold">
            {context.q
              ? `Showing clinics matching ${context.q} for your ${context.urgency} triage assessment`
              : `Showing nearby clinics for your ${context.urgency} triage assessment`}
          </p>
          {context.urgency === "EMERGENCY" && (
            <p className="mt-1">Call ahead to confirm the clinic can see emergencies right now.</p>
          )}
          {canClearFilter && (
            <button
              type="button"
              onClick={onClearFilter}
              className="mt-2 font-semibold underline focus:outline-none focus-visible:ring-2 focus-visible:ring-current"
            >
              Show all clinics
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss triage message"
          className="-mr-1 -mt-1 rounded-lg p-1.5 transition hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function useDebounced(value, delayMs) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

function errorMessage(err, fallback) {
  return err?.response?.data?.message || fallback;
}

function SkeletonCard() {
  return (
    <li
      aria-hidden="true"
      className="animate-pulse rounded-xl border border-petcare-border bg-petcare-card p-4"
    >
      <div className="flex gap-3">
        <div className="h-10 w-10 rounded-lg bg-petcare-sage" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/4 rounded bg-petcare-sage" />
          <div className="h-3 w-1/3 rounded bg-petcare-sage" />
        </div>
      </div>
      <div className="mt-4 h-3 w-1/2 rounded bg-petcare-sage" />
      <div className="mt-3 h-3 w-2/3 rounded bg-petcare-sage" />
      <div className="mt-4 flex gap-2">
        <div className="h-5 w-20 rounded-full bg-petcare-sage" />
        <div className="h-5 w-24 rounded-full bg-petcare-sage" />
      </div>
    </li>
  );
}

function ClinicDetail({ clinic, triageSessionId, onClose }) {
  const navigate = useNavigate();

  const openBooking = () => {
    const query = triageSessionId ? `?${new URLSearchParams({ triageSessionId })}` : "";
    navigate(`/book/${clinic.clinicId}${query}`, { state: { clinic } });
  };

  return (
    <aside
      aria-label="Selected clinic"
      className="fixed inset-x-0 bottom-0 z-30 max-h-[80vh] overflow-y-auto rounded-t-2xl border border-petcare-border bg-petcare-card p-5 shadow-2xl lg:absolute lg:inset-x-auto lg:bottom-auto lg:right-4 lg:top-4 lg:max-h-[calc(100%-2rem)] lg:w-[340px] lg:rounded-2xl lg:shadow-lg"
    >
      <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-petcare-border lg:hidden" aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold text-petcare-secondary">Clinic details</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close clinic details"
          className="-mr-1 -mt-1 rounded-lg p-1.5 text-petcare-heading/60 transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <h2 className="mt-2 text-2xl font-bold leading-tight text-petcare-primary">{clinic.name}</h2>
      <p className="mt-2 text-sm text-petcare-heading/70">{formatDistance(clinic.distanceKm)} away</p>

      <div className="mt-4 rounded-xl bg-petcare-sage p-4">
        <OpenPill isOpenNow={clinic.isOpenNow} />
        <p className="mt-2 flex items-center gap-2 text-sm text-petcare-heading/80">
          <Clock className="h-4 w-4" aria-hidden="true" />
          Today · {todayHoursLabel(clinic.openingHours)}
        </p>
      </div>

      <p className="mt-4 flex items-start gap-2 text-sm text-petcare-heading">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-petcare-secondary" aria-hidden="true" />
        {clinic.address}
      </p>

      {clinic.specialties?.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold text-petcare-heading">Specialties</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {clinic.specialties.map((specialty) => (
              <li
                key={specialty}
                className="rounded-full bg-petcare-sage px-3 py-1 text-xs font-medium text-petcare-heading"
              >
                {specialty}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-5 text-sm text-petcare-heading/70">Consultation fee</p>
      <p className="text-3xl font-bold text-petcare-primary">{formatPeso(clinic.consultationFee)}</p>
      <p className="mt-1 text-xs text-petcare-heading/60">Fee is confirmed before checkout.</p>

      <div className="mt-5 space-y-3">
        <a
          href={directionsUrl(clinic)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          Get Directions
        </a>
        <button
          type="button"
          onClick={openBooking}
          className="w-full rounded-lg bg-petcare-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2"
        >
          Select Time Slot
        </button>
      </div>
    </aside>
  );
}

export default function ClinicLocator() {
  const geo = useGeolocation();
  const { requestLocation } = geo;
  const [searchParams] = useSearchParams();
  const [triageContext, setTriageContext] = useState(() => readTriageContext(searchParams));

  const [manualOrigin, setManualOrigin] = useState(null);
  const [address, setAddress] = useState("");
  const [keyword, setKeyword] = useState(() => (searchParams.get("q") || "").trim().slice(0, 100));
  const [openNow, setOpenNow] = useState(false);
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS);

  const [searchState, setSearchState] = useState({ key: null, clinics: [], error: null });
  const [selectedId, setSelectedId] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  const [geocoding, setGeocoding] = useState(false);
  const [geocodeFailed, setGeocodeFailed] = useState(false);
  const [addressError, setAddressError] = useState(null);

  const [mobileView, setMobileView] = useState("list");
  const addressInputRef = useRef(null);
  const debouncedKeyword = useDebounced(keyword, 400);
  const origin = useMemo(() => {
    if (manualOrigin) return manualOrigin;
    if (geo.status === "granted" && geo.coords) {
      return { lat: geo.coords.lat, lng: geo.coords.lng, label: "Your location", source: "gps" };
    }
    return null;
  }, [manualOrigin, geo.status, geo.coords]);
  const searchKey = origin
    ? JSON.stringify([origin.lat, origin.lng, radiusKm, debouncedKeyword, openNow, retryKey])
    : null;

  // Prompt for the browser location as soon as the page opens.
  useEffect(() => {
    requestLocation();
  }, [requestLocation]);

  // Run the search whenever the origin or filters change.
  useEffect(() => {
    if (!origin || !searchKey) return undefined;
    let cancelled = false;

    searchClinics({
      lat: origin.lat,
      lng: origin.lng,
      radiusKm,
      q: debouncedKeyword,
      openNow,
    })
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        setSearchState({ key: searchKey, clinics: list, error: null });
        setSelectedId((prev) => (list.some((item) => item.clinicId === prev) ? prev : null));
      })
      .catch((err) => {
        if (cancelled) return;
        setSearchState({
          key: searchKey,
          clinics: [],
          error: errorMessage(err, "We couldn't load clinics. Please try again."),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [origin, radiusKm, debouncedKeyword, openNow, retryKey, searchKey]);

  const clinics = searchState.clinics;
  const searching = Boolean(origin) && searchState.key !== searchKey;
  const searchError = searchState.key === searchKey ? searchState.error : null;

  const runManualSearch = useCallback(async () => {
    const trimmed = address.trim();
    if (trimmed.length < 2) {
      setAddressError("Enter at least 2 characters for a city, barangay or street.");
      addressInputRef.current?.focus();
      return;
    }
    setAddressError(null);
    setGeocodeFailed(false);
    setGeocoding(true);
    try {
      const result = await geocodeAddress(trimmed);
      setManualOrigin({ lat: result.lat, lng: result.lng, label: result.address || trimmed, source: "manual" });
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === "GEOCODE_FAILED") {
        setGeocodeFailed(true);
      } else if (code === "VALIDATION_ERROR") {
        setAddressError("Enter between 2 and 250 characters.");
      } else {
        setAddressError(errorMessage(err, "We couldn't search that location. Please try again."));
      }
    } finally {
      setGeocoding(false);
    }
  }, [address]);

  const handleSubmit = (event) => {
    event.preventDefault();
    runManualSearch();
  };

  const focusAddress = () => {
    addressInputRef.current?.focus();
    addressInputRef.current?.select();
  };

  const handleUseMyLocation = () => {
    setManualOrigin(null);
    setGeocodeFailed(false);
    setAddressError(null);
    requestLocation();
  };

  const handleSelect = useCallback((clinic) => setSelectedId(clinic.clinicId), []);

  const selectedClinic = useMemo(
    () => clinics.find((item) => item.clinicId === selectedId) || null,
    [clinics, selectedId],
  );

  const locationBlocked = ["denied", "unsupported", "error"].includes(geo.status);
  const locating = geo.status === "loading";
  const loading = locating || geocoding || searching;
  const showEmpty = !loading && origin && !searchError && clinics.length === 0;
  const showPrompt = !loading && !origin && !locationBlocked;
  const filtersActive = Boolean(debouncedKeyword.trim()) || openNow;

  const blockedTitle = origin
    ? "Location off — showing searched area"
    : `Location off — enter a city to search within ${radiusKm} km`;
  const blockedBody =
    geo.status === "denied"
      ? "Location permission was denied. You can search without sharing your current location."
      : geo.status === "unsupported"
        ? "Your browser doesn't support location services. Search by city or barangay instead."
        : `${geo.error || "Your location is unavailable."} Search by city or barangay instead.`;

  const mapCenter = origin ? { lat: origin.lat, lng: origin.lng } : null;

  return (
    <div className="flex min-h-screen flex-col bg-petcare-canvas text-petcare-heading lg:h-screen">
      <Navbar />

      <section className="border-b border-petcare-border bg-petcare-canvas px-4 py-4 md:px-8">
        <div className="mx-auto max-w-7xl">
          <h1 className="text-2xl font-bold text-petcare-primary md:text-3xl">Find a clinic</h1>
          <p className="mt-1 text-sm text-petcare-heading/70">The right care, close to home.</p>

          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 lg:flex-row">
            <div className="flex min-w-0 flex-1 gap-2">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">City or barangay</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-petcare-secondary"
                  aria-hidden="true"
                />
                <input
                  ref={addressInputRef}
                  type="text"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="City or barangay, e.g. Diliman, Quezon City"
                  maxLength={250}
                  className="w-full rounded-lg border border-petcare-border bg-petcare-card py-2.5 pl-9 pr-3 text-sm text-petcare-heading placeholder:text-petcare-heading/40 focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
                />
              </label>
              <button
                type="submit"
                disabled={geocoding}
                className="inline-flex items-center gap-2 rounded-lg bg-petcare-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2"
              >
                {geocoding && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Search
              </button>
            </div>

            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary"
            >
              {locating ? (
                <Loader2 className="h-4 w-4 animate-spin text-petcare-secondary" aria-hidden="true" />
              ) : (
                <LocateFixed className="h-4 w-4 text-petcare-secondary" aria-hidden="true" />
              )}
              Use my location
            </button>
          </form>

          {addressError && (
            <p role="alert" className="mt-2 text-sm text-amber-800">
              {addressError}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="relative min-w-[200px] flex-1 lg:max-w-xs">
              <span className="sr-only">Clinic name or specialty</span>
              <Filter
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-petcare-secondary"
                aria-hidden="true"
              />
              <input
                type="text"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Clinic or specialty"
                maxLength={100}
                className="w-full rounded-lg border border-petcare-border bg-petcare-card py-2 pl-9 pr-3 text-sm text-petcare-heading placeholder:text-petcare-heading/40 focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
              />
            </label>

            <button
              type="button"
              onClick={() => setOpenNow((value) => !value)}
              aria-pressed={openNow}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary ${
                openNow
                  ? "border-petcare-primary bg-petcare-primary text-white"
                  : "border-petcare-border bg-petcare-card text-petcare-heading hover:bg-petcare-sage"
              }`}
            >
              Open now
            </button>

            <label className="inline-flex items-center">
              <span className="sr-only">Search radius</span>
              <select
                value={radiusKm}
                onChange={(event) => setRadiusKm(Number(event.target.value))}
                className="rounded-lg border border-petcare-border bg-petcare-card px-3 py-2 text-sm font-medium text-petcare-heading focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
              >
                {RADIUS_OPTIONS.map((km) => (
                  <option key={km} value={km}>
                    {km} km{km === DEFAULT_RADIUS ? " radius" : ""}
                  </option>
                ))}
              </select>
            </label>

            <div
              role="tablist"
              aria-label="Results view"
              className="ml-auto inline-flex rounded-lg border border-petcare-border bg-petcare-card p-0.5 lg:hidden"
            >
              {[
                { id: "list", label: "List", Icon: ListIcon },
                { id: "map", label: "Map", Icon: MapIcon },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={mobileView === id}
                  onClick={() => setMobileView(id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    mobileView === id ? "bg-petcare-primary text-white" : "text-petcare-heading"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto mb-8 flex min-h-0 w-full max-w-7xl flex-1 flex-col px-4 sm:px-6 lg:flex-row lg:px-8">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-petcare-border bg-petcare-card shadow-sm lg:flex-row">
          <section
            aria-label="Clinic results"
            className={`${mobileView === "list" ? "block" : "hidden"} w-full space-y-4 px-4 py-4 pb-24 lg:block lg:w-[440px] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-petcare-border lg:px-5 lg:pb-6`}
          >
          {triageContext && (
            <TriageContextBanner
              context={triageContext}
              canClearFilter={Boolean(keyword.trim())}
              onClearFilter={() => {
                setKeyword("");
                setTriageContext(null);
              }}
              onDismiss={() => setTriageContext(null)}
            />
          )}

          {locationBlocked && (
            <div role="status" className="rounded-xl bg-petcare-sage p-4">
              <p className="text-sm font-semibold text-petcare-primary">{blockedTitle}</p>
              {!origin && <p className="mt-1 text-sm text-petcare-heading/70">{blockedBody}</p>}
            </div>
          )}

          {geocodeFailed && (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Location not found. Try a more specific city or street.
              </p>
              <button
                type="button"
                onClick={runManualSearch}
                disabled={geocoding}
                className="mt-3 w-full rounded-lg border border-petcare-border bg-petcare-card px-4 py-2 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:opacity-60"
              >
                Try location search again
              </button>
            </div>
          )}

          {searchError && !loading && (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm font-semibold text-amber-900">{searchError}</p>
              <button
                type="button"
                onClick={() => setRetryKey((key) => key + 1)}
                className="mt-3 w-full rounded-lg border border-petcare-border bg-petcare-card px-4 py-2 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage"
              >
                Try again
              </button>
            </div>
          )}

          {showPrompt && (
            <div className="rounded-xl border border-petcare-border bg-petcare-card p-5">
              <h2 className="text-lg font-semibold text-petcare-primary">Find care near you</h2>
              <p className="mt-1 text-sm text-petcare-heading/70">
                Share your location or search a city or barangay to see clinics nearby.
              </p>
              <button
                type="button"
                onClick={requestLocation}
                className="mt-4 w-full rounded-lg bg-petcare-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary"
              >
                Use my location
              </button>
            </div>
          )}

          {loading && (
            <ul className="space-y-3" aria-busy="true" aria-label="Loading clinics">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </ul>
          )}

          {showEmpty && (
            <div className="rounded-xl border border-petcare-border bg-petcare-card p-5">
              <p className="text-xs text-petcare-heading/60">0 clinics · {radiusKm} km radius</p>
              <h2 className="mt-2 text-xl font-bold text-petcare-primary">
                No clinics found within {radiusKm} km
              </h2>
              <p className="mt-2 text-sm text-petcare-heading/70">
                {filtersActive
                  ? "Try removing a filter, widening the radius, or searching another city."
                  : "Try another city or check the spelling of your location."}
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row lg:flex-col">
                {radiusKm < 25 && (
                  <button
                    type="button"
                    onClick={() => setRadiusKm(25)}
                    className="w-full rounded-lg border border-petcare-border bg-petcare-card px-4 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage"
                  >
                    Expand to 25 km
                  </button>
                )}
                <button
                  type="button"
                  onClick={focusAddress}
                  className="w-full rounded-lg bg-petcare-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-petcare-secondary"
                >
                  Search another city
                </button>
              </div>
            </div>
          )}

          {!loading && clinics.length > 0 && (
            <>
              <p className="text-sm text-petcare-heading/70">
                {clinics.length} {clinics.length === 1 ? "clinic" : "clinics"} within {radiusKm} km
                {origin?.source === "manual" && origin.label ? ` of ${origin.label}` : ""}
              </p>
              <ul className="space-y-3">
                {clinics.map((clinic) => (
                  <ClinicCard
                    key={clinic.clinicId}
                    clinic={clinic}
                    selected={clinic.clinicId === selectedId}
                    onSelect={handleSelect}
                  />
                ))}
              </ul>
            </>
          )}
          </section>

          <section
            aria-label="Map"
            className={`${mobileView === "map" ? "block" : "hidden"} h-[calc(100dvh-14rem)] min-h-[360px] w-full lg:block lg:h-auto lg:min-h-0 lg:flex-1`}
          >
            <MapView
              center={mapCenter}
              userLocation={origin?.source === "gps" ? mapCenter : null}
              clinics={clinics}
              selectedClinicId={selectedId}
              radiusKm={radiusKm}
              onSelectClinic={handleSelect}
            />
          </section>

          {selectedClinic && (
            <ClinicDetail
              key={selectedClinic.clinicId}
              clinic={selectedClinic}
              triageSessionId={searchParams.get("triageSessionId")}
              onClose={() => setSelectedId(null)}
            />
          )}
        </div>
      </main>
    </div>
  );
}
