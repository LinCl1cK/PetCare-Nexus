import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ArrowRight, CheckCircle2, Loader2, MapPin, RefreshCw, X } from "lucide-react";
import Navbar from "../components/Navbar";
import { Card, FeeInput } from "../components/clinic/ClinicUi";
import MapPreview from "../components/clinic/MapPreview";
import OpeningHoursEditor from "../components/clinic/OpeningHoursEditor";
import SpecialtySelector from "../components/clinic/SpecialtySelector";
import {
  buildPatchPayload,
  formFromClinic,
  validateClinicForm,
} from "../components/clinic/clinicUtils";
import { Field } from "../components/ui/FormField";
import { btnOutline, btnPrimary, inputClass } from "../components/ui/FormStyles";
import { useAuth } from "../hooks/useAuth";
import {
  getAdminClinic,
  previewClinicGeocode,
  updateAdminClinic,
} from "../services/adminClinicApi";
import { fieldErrorsFromDetails, getApiError } from "../utils/apiErrors";

const SERVER_FIELDS = ["name", "address", "consultationFee", "specialties", "externalClinicCode"];

function OperationsTabs() {
  const inactive =
    "cursor-default rounded-lg px-4 py-2.5 text-sm font-medium text-petcare-heading/70";
  const link =
    "rounded-lg px-4 py-2.5 text-sm font-medium text-petcare-heading/70 hover:bg-petcare-sage";
  return (
    <nav aria-label="Clinic operations" className="mt-6 flex flex-wrap gap-1">
      <span className={inactive} title="Coming soon" aria-disabled="true">
        Bookings
      </span>
      <Link to="/admin/slots" className={link}>
        Slot manager
      </Link>
      <span
        aria-current="page"
        className="rounded-lg bg-petcare-sage px-4 py-2.5 text-sm font-semibold text-petcare-heading"
      >
        Settings
      </span>
    </nav>
  );
}

export default function AdminClinicSettings() {
  const { clinicId } = useAuth();
  const location = useLocation();

  const [clinic, setClinic] = useState(null);
  const [form, setForm] = useState(null);
  const [initial, setInitial] = useState(null);
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [redirectToSetup, setRedirectToSetup] = useState(false);

  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [geocodeBlocked, setGeocodeBlocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState("");
  const [notice, setNotice] = useState(location.state?.created ? "created" : null);
  const [mapStatus, setMapStatus] = useState("idle");
  const [located, setLocated] = useState(null);
  const geocodeRequestRef = useRef(0);
  const locatingRef = useRef(false);

  const applyClinic = useCallback((data) => {
    const next = formFromClinic(data);
    setClinic(data);
    setForm(next);
    setInitial(next);
    setLocated({ lat: data.lat, lng: data.lng });
    setMapStatus("located");
  }, []);

  const load = useCallback(async () => {
    setStatus("loading");
    setLoadError("");
    try {
      applyClinic(await getAdminClinic());
      setStatus("ready");
    } catch (error) {
      const apiError = getApiError(error);
      if (apiError.code === "CLINIC_NOT_FOUND" || apiError.status === 404) {
        setRedirectToSetup(true);
        return;
      }
      setLoadError(apiError.message);
      setStatus("error");
    }
  }, [applyClinic]);

  useEffect(() => {
    if (!clinicId) return undefined;
    let active = true;
    getAdminClinic()
      .then((data) => {
        if (!active) return;
        applyClinic(data);
        setStatus("ready");
      })
      .catch((error) => {
        if (!active) return;
        const apiError = getApiError(error);
        if (apiError.code === "CLINIC_NOT_FOUND" || apiError.status === 404) {
          setRedirectToSetup(true);
          return;
        }
        setLoadError(apiError.message);
        setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [clinicId, applyClinic]);

  const retryLoad = () => {
    load();
  };

  if (!clinicId || redirectToSetup) {
    return <Navigate to="/admin/clinic/setup" replace />;
  }

  const patch = form && initial ? buildPatchPayload(form, initial) : {};
  const dirty = Object.keys(patch).length > 0;
  const clientErrors = submitted && form ? validateClinicForm(form) : {};
  const errors = { ...serverErrors, ...clientErrors };
  const clearServerError = (field) =>
    setServerErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });

  const setField = (field) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
    setNotice(null);
    clearServerError(field);
    if (field === "address") {
      geocodeRequestRef.current += 1;
      locatingRef.current = false;
      setGeocodeBlocked(false);
      setMapStatus("idle");
      setLocated(null);
    }
  };

  const locateAddress = async () => {
    const address = form.address.trim();
    if (!address || locatingRef.current) return;

    locatingRef.current = true;
    const requestId = ++geocodeRequestRef.current;
    setMapStatus("locating");
    try {
      const result = await previewClinicGeocode(address);
      if (requestId !== geocodeRequestRef.current) return;
      setLocated(result);
      setMapStatus("located");
      setGeocodeBlocked(false);
    } catch {
      if (requestId !== geocodeRequestRef.current) return;
      setMapStatus("error");
    } finally {
      if (requestId === geocodeRequestRef.current) locatingRef.current = false;
    }
  };

  const handleSave = async () => {
    setNotice(null);
    setBanner("");
    setSubmitted(true);
    if (Object.keys(validateClinicForm(form)).length > 0 || !dirty) return;

    setSaving(true);
    try {
      applyClinic(await updateAdminClinic(patch));
      setSubmitted(false);
      setServerErrors({});
      setGeocodeBlocked(false);
      setNotice("saved");
    } catch (error) {
      const apiError = getApiError(error);
      if (apiError.code === "GEOCODE_FAILED") {
        setGeocodeBlocked(true);
        setMapStatus("error");
      } else if (apiError.code === "CODE_IN_USE") {
        setServerErrors((current) => ({
          ...current,
          externalClinicCode: "This clinic code is already in use. Enter a different code.",
        }));
      } else if (apiError.code === "CLINIC_NOT_FOUND") {
        setRedirectToSetup(true);
      } else if (apiError.status === 422) {
        const raw = fieldErrorsFromDetails(apiError.details);
        const mapped = {};
        SERVER_FIELDS.forEach((field) => {
          if (raw[field]) mapped[field] = raw[field];
        });
        setServerErrors(mapped);
        if (Object.keys(mapped).length === 0) setBanner(apiError.message);
      } else {
        setBanner(apiError.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setForm(initial);
    setSubmitted(false);
    setServerErrors({});
    setGeocodeBlocked(false);
    setBanner("");
    setNotice(null);
  };

  const saveDisabled = !dirty || saving || geocodeBlocked;
  const addressInvalid = geocodeBlocked || Boolean(errors.address);

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-10">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Clinic operations</h1>
        {clinic && <p className="mt-2 text-base text-petcare-heading/70">{clinic.name}</p>}
        <OperationsTabs />

        {status === "loading" && (
          <div className="mt-10 flex items-center gap-3 text-sm" role="status" aria-live="polite">
            <Loader2 className="h-5 w-5 animate-spin text-petcare-primary" aria-hidden="true" />
            Loading clinic settings...
          </div>
        )}

        {status === "error" && (
          <div role="alert" className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="font-semibold text-red-800">We couldn’t load your clinic settings.</p>
            <p className="mt-1 text-sm text-red-700">{loadError}</p>
            <button type="button" onClick={retryLoad} className={`${btnOutline} mt-4`}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
          </div>
        )}

        {status === "ready" && form && (
          <>
            <h2 className="mt-10 text-2xl font-semibold md:text-[28px]">Clinic Settings</h2>
            <p className="mt-2 text-sm text-petcare-heading/70">
              Keep your clinic’s public information up to date.
            </p>

            {notice && (
              <div
                role="status"
                className="mt-6 flex items-start justify-between gap-3 rounded-lg border border-petcare-border bg-petcare-sage px-4 py-3 text-sm"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-petcare-secondary" aria-hidden="true" />
                  {notice === "created"
                    ? "Clinic profile created. You can fine-tune it below at any time."
                    : "Settings saved"}
                </span>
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

            {banner && (
              <div role="alert" className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {banner}
              </div>
            )}

            <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr] lg:items-start">
              <div className="space-y-6">
                <Card title="Address & map location">
                  <Field
                    id="settings-address"
                    label="Clinic address"
                    error={geocodeBlocked ? undefined : errors.address}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={form.address}
                        onChange={setField("address")}
                        onBlur={locateAddress}
                        maxLength={250}
                        autoComplete="street-address"
                        className={`${inputClass(addressInvalid)} sm:flex-1`}
                      />
                      <button
                        type="button"
                        onClick={locateAddress}
                        disabled={!form.address.trim() || saving || mapStatus === "locating"}
                        className={`${btnOutline} shrink-0`}
                      >
                        {mapStatus === "locating" ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <MapPin className="h-4 w-4" aria-hidden="true" />
                        )}
                        Locate address
                      </button>
                    </div>
                  </Field>

                  {geocodeBlocked && (
                    <div role="alert" className="mt-3 rounded-lg bg-red-100 px-4 py-3 text-red-800">
                      <p className="text-sm font-semibold">Address could not be located</p>
                      <p className="mt-1 text-xs">Check the street and city, then try again.</p>
                      <button
                        type="button"
                        onClick={locateAddress}
                        disabled={saving || mapStatus === "locating"}
                        className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold hover:underline disabled:opacity-60"
                      >
                        Retry geocoding
                        {mapStatus === "locating" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  )}
                  <MapPreview
                    status={mapStatus}
                    lat={located?.lat}
                    lng={located?.lng}
                    clinicName={form.name.trim()}
                    address={form.address.trim()}
                  />
                </Card>

                <Card title="Opening hours" subtitle="Philippine time (PHT)">
                  <OpeningHoursEditor
                    hours={form.hours}
                    errors={errors.hours}
                    onChange={(hours) => {
                      setForm((current) => ({ ...current, hours }));
                      setNotice(null);
                    }}
                  />
                </Card>
              </div>

              <div className="space-y-6">
                <Card title="Consultation fee">
                  <Field
                    id="settings-fee"
                    label="Standard visit fee (PHP)"
                    error={errors.consultationFee}
                    hint="Shown to pet owners before checkout."
                  >
                    <FeeInput
                      value={form.consultationFee}
                      onChange={setField("consultationFee")}
                      invalid={Boolean(errors.consultationFee)}
                    />
                  </Field>
                </Card>

                <Card title="Specialties">
                  <Field
                    id="settings-specialties"
                    label="Clinic specialties"
                    optionalLabel="(optional)"
                    error={errors.specialties}
                  >
                    <SpecialtySelector
                      value={form.specialties}
                      onChange={(specialties) => {
                        setForm((current) => ({ ...current, specialties }));
                        setNotice(null);
                      }}
                      max={5}
                      disabled={saving}
                    />
                  </Field>
                </Card>

                <Card title="External Clinic Code">
                  <Field
                    id="settings-code"
                    label="Optional clinic reference"
                    error={errors.externalClinicCode}
                    hint="For your clinic’s existing system. Not shown in the booking queue."
                  >
                    <input
                      type="text"
                      value={form.externalClinicCode}
                      onChange={setField("externalClinicCode")}
                      maxLength={32}
                      autoComplete="off"
                      spellCheck={false}
                      className={inputClass(Boolean(errors.externalClinicCode))}
                    />
                  </Field>
                </Card>

                <div>
                  <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                    {dirty && (
                      <button
                        type="button"
                        onClick={handleDiscard}
                        disabled={saving}
                        className={`${btnOutline} sm:flex-1`}
                      >
                        Discard
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={saveDisabled}
                      className={`${btnPrimary} sm:flex-[2] ${
                        saveDisabled && !saving
                          ? "!bg-petcare-sage !text-petcare-heading/50 hover:!bg-petcare-sage"
                          : ""
                      }`}
                    >
                      {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      Save changes
                    </button>
                  </div>
                  {geocodeBlocked && (
                    <p role="alert" className="mt-3 text-xs text-red-700">
                      Resolve the address error before saving.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
