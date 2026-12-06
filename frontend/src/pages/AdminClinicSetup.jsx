import { useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Loader2, MapPin, RefreshCw } from "lucide-react";
import Navbar from "../components/Navbar";
import { Card, FeeInput } from "../components/clinic/ClinicUi";
import MapPreview from "../components/clinic/MapPreview";
import OpeningHoursEditor from "../components/clinic/OpeningHoursEditor";
import SpecialtySelector from "../components/clinic/SpecialtySelector";
import {
  buildCreatePayload,
  emptyClinicForm,
  validateClinicForm,
} from "../components/clinic/clinicUtils";
import { Field } from "../components/ui/FormField";
import { btnOutline, btnPrimary, inputClass } from "../components/ui/FormStyles";
import { useAuth } from "../hooks/useAuth";
import { createAdminClinic, previewClinicGeocode } from "../services/adminClinicApi";
import { fieldErrorsFromDetails, getApiError } from "../utils/apiErrors";

const SERVER_FIELDS = ["name", "address", "consultationFee", "specialties", "externalClinicCode"];

export default function AdminClinicSetup() {
  const { clinicId, refreshClaims } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState(emptyClinicForm);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [mapStatus, setMapStatus] = useState("idle");
  const [located, setLocated] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const geocodeRequestRef = useRef(0);
  const locatingRef = useRef(false);

  // A clinic already exists: setup is a first-run screen only.
  if (clinicId && !finishing) {
    return <Navigate to="/admin/clinic/settings" replace />;
  }

  const clientErrors = submitted ? validateClinicForm(form) : {};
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
    clearServerError(field);
    if (field === "address") {
      geocodeRequestRef.current += 1;
      locatingRef.current = false;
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
      setServerErrors((current) => {
        const next = { ...current };
        delete next.address;
        return next;
      });
    } catch (error) {
      if (requestId !== geocodeRequestRef.current) return;
      setMapStatus("error");
      setServerErrors((current) => ({
        ...current,
        address: getApiError(error).message,
      }));
    } finally {
      if (requestId === geocodeRequestRef.current) locatingRef.current = false;
    }
  };

  const finalize = async () => {
    setFinishing(true);
    setRefreshFailed(false);
    try {
      // Updates AuthContext.clinicId and the cached ID token before we leave this screen.
      await refreshClaims();
      navigate("/admin/clinic/settings", { replace: true, state: { created: true } });
    } catch {
      setRefreshFailed(true);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    setBanner("");
    if (Object.keys(validateClinicForm(form)).length > 0) return;

    setSaving(true);
    try {
      const clinic = await createAdminClinic(buildCreatePayload(form));
      setLocated({ lat: clinic.lat, lng: clinic.lng });
      setMapStatus("located");
      await finalize();
    } catch (error) {
      const apiError = getApiError(error);
      if (apiError.code === "GEOCODE_FAILED") {
        setMapStatus("error");
        setServerErrors((current) => ({
          ...current,
          address: "We couldn’t locate this address. Check the street and city, then try again.",
        }));
      } else if (apiError.code === "CODE_IN_USE") {
        setServerErrors((current) => ({
          ...current,
          externalClinicCode: "This clinic code is already in use. Enter a different code.",
        }));
      } else if (apiError.code === "CLINIC_ALREADY_EXISTS") {
        await finalize();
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

  const hasErrors = Object.keys(errors).length > 0;
  const formLocked = saving || refreshFailed;

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-10">
        <p className="text-xs font-semibold uppercase tracking-wide text-petcare-secondary">
          Clinic admin · First-run setup
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight md:text-4xl">Set Up Your Clinic</h1>
        <p className="mt-3 text-base text-petcare-heading/70">
          Add your clinic details so pet owners can find and book you.
        </p>

        {banner && (
          <div role="alert" className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {banner}
          </div>
        )}

        {refreshFailed && (
          <div
            role="alert"
            className="mt-6 flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
          >
            <span>Your clinic was created, but we couldn’t refresh your session yet.</span>
            <button type="button" onClick={finalize} className={`${btnOutline} !px-4 !py-2`}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-8">
          <fieldset disabled={formLocked} className="min-w-0 border-0 p-0">
            <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr] lg:items-start">
              <Card title="Clinic information" className="lg:col-start-1 lg:row-start-1">
                <div className="space-y-4">
                  <Field id="clinic-name" label="Clinic Name" required error={errors.name}>
                    <input
                      type="text"
                      value={form.name}
                      onChange={setField("name")}
                      maxLength={120}
                      autoComplete="organization"
                      data-autofocus
                      className={inputClass(Boolean(errors.name))}
                    />
                  </Field>
                  <Field
                    id="clinic-address"
                    label="Street & City Address"
                    required
                    error={errors.address}
                    hint="Locate the address to preview it on the map."
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <input
                        type="text"
                        value={form.address}
                        onChange={setField("address")}
                        onBlur={locateAddress}
                        maxLength={250}
                        autoComplete="street-address"
                        className={`${inputClass(Boolean(errors.address))} sm:flex-1`}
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
                </div>
              </Card>

              <Card title="Live map preview" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
                <div className="mt-4">
                  <MapPreview
                    status={mapStatus}
                    lat={located?.lat}
                    lng={located?.lng}
                    clinicName={form.name.trim()}
                    address={form.address.trim()}
                  />
                </div>
              </Card>

              <Card
                title="Opening Hours"
                subtitle="Philippine time (PHT) · Toggle Closed for days off."
                className="lg:col-start-1 lg:row-span-3 lg:row-start-2"
              >
                <OpeningHoursEditor
                  hours={form.hours}
                  errors={errors.hours}
                  onChange={(hours) => setForm((current) => ({ ...current, hours }))}
                />
              </Card>

              <Card className="space-y-4 lg:col-start-2 lg:row-start-3">
                <Field
                  id="clinic-fee"
                  label="Consultation Fee (₱)"
                  required
                  error={errors.consultationFee}
                  hint="Standard consultation fee shown before checkout."
                >
                  <FeeInput
                    value={form.consultationFee}
                    onChange={setField("consultationFee")}
                    invalid={Boolean(errors.consultationFee)}
                  />
                </Field>

                <Field
                  id="clinic-specialties"
                  label="Specialties"
                  optionalLabel="(optional)"
                  error={errors.specialties}
                >
                  <SpecialtySelector
                    value={form.specialties}
                    onChange={(specialties) => setForm((current) => ({ ...current, specialties }))}
                    max={5}
                    disabled={formLocked}
                  />
                </Field>

                <Field
                  id="clinic-code"
                  label="External Clinic Code"
                  optionalLabel="(optional)"
                  error={errors.externalClinicCode}
                  hint="For your clinic’s existing system."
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

              <div className="lg:col-start-2 lg:row-start-4">
                <button type="submit" disabled={formLocked} className={`${btnPrimary} w-full`}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Create Clinic Profile
                </button>
                {submitted && hasErrors && (
                  <p role="alert" className="mt-3 text-sm text-red-700">
                    Please fix the highlighted fields to continue.
                  </p>
                )}
                <p className="mt-3 text-xs text-petcare-heading/60">
                  You can update these details later in Clinic settings.
                </p>
              </div>
            </div>
          </fieldset>
        </form>
      </main>
    </div>
  );
}
