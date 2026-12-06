import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowUp, ChevronDown, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import Navbar from "../components/Navbar";
import PetAvatar from "../components/pets/PetAvatar";
import { formatAge } from "../components/pets/petUtils";
import TriageDetailModal from "../components/triage/TriageDetailModal";
import TriageResultCard from "../components/triage/TriageResultCard";
import {
  URGENCY_META,
  formatTriageDate,
  petDisplayName,
  symptomTitle,
} from "../components/triage/triageUtils";
import { getPets } from "../services/petApi";
import { getTriageHistory, submitTriage } from "../services/triageApi";
import { getApiError } from "../utils/apiErrors";

const OTHER_PET = "__other__";
const SPECIES_OPTIONS = ["Dog", "Cat", "Bird", "Rabbit", "Other"];
const DURATION_OPTIONS = ["Less than 24 hours", "1–3 days", "More than 3 days", "Unsure"];
const SYMPTOM_CHIPS = [
  "Not eating",
  "Low energy",
  "Vomiting",
  "Coughing",
  "Diarrhea",
  "Limping",
  "Itchy skin",
  "Eye discharge",
];
const MIN_CHARS = 10;
const MAX_CHARS = 1500;
const HISTORY_LIMIT = 20;
const URGENCY_FILTERS = [
  { value: "all", label: "All" },
  { value: "EMERGENCY", label: "Emergency" },
  { value: "URGENT", label: "Urgent" },
  { value: "ROUTINE", label: "Routine" },
];

function removeFragment(text, fragment) {
  const index = text.toLowerCase().indexOf(fragment.toLowerCase());
  if (index === -1) return text;
  let end = index + fragment.length;
  if (text[end] === ".") end += 1;
  return (text.slice(0, index) + text.slice(end)).replace(/\s{2,}/g, " ").trim();
}

function classifyError(error) {
  const status = error?.response?.status;
  const code = error?.apiError?.code ?? error?.response?.data?.code;
  if (status === 429 || code === "RATE_LIMITED") {
    return {
      kind: "RATE_LIMITED",
      message: "You’ve made several checks. Please wait 60 seconds before trying again.",
    };
  }
  if (status === 422 || code === "VALIDATION_ERROR" || code === "PET_NOT_FOUND" || code === "NOT_YOUR_PET") {
    return { kind: code ?? "VALIDATION_ERROR", message: getApiError(error).message };
  }
  return {
    kind: "TRIAGE_UNAVAILABLE",
    message: "Triage is temporarily unavailable. Try again shortly or find a nearby clinic.",
  };
}

function AssistantBubble({ children }) {
  return (
    <div className="max-w-[92%] break-words rounded-2xl rounded-tl-md bg-petcare-sage px-4 py-3 text-base leading-relaxed text-petcare-heading">
      {children}
    </div>
  );
}

function UserBubble({ children }) {
  return (
    <div className="ml-auto max-w-[92%] whitespace-pre-line break-words rounded-2xl rounded-tr-md bg-petcare-primary px-4 py-3 text-base leading-relaxed text-white">
      {children}
    </div>
  );
}

function HistoryRow({ session, onOpen }) {
  const meta = URGENCY_META[session.urgency] ?? URGENCY_META.ROUTINE;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate text-base font-semibold text-petcare-heading">
          {petDisplayName(session)} · {symptomTitle(session.symptoms)}
        </p>
        <p className="mt-1 text-sm text-petcare-heading/60">{formatTriageDate(session.createdAt, { short: true })}</p>
      </div>
      <div className="flex items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${meta.badge}`}>{meta.label}</span>
        <button
          type="button"
          onClick={() => onOpen(session)}
          className="flex-1 rounded-lg border border-petcare-border bg-petcare-card px-4 py-2 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary sm:flex-none"
        >
          View Details
        </button>
      </div>
    </li>
  );
}

export default function TeleTriage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSession = searchParams.get("session");

  const [pets, setPets] = useState([]);
  const [petsStatus, setPetsStatus] = useState("loading");
  const [selectedPetId, setSelectedPetId] = useState(null);
  const [species, setSpecies] = useState("Dog");

  const [text, setText] = useState("");
  const [duration, setDuration] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [result, setResult] = useState(null);

  const [history, setHistory] = useState([]);
  const [historyStatus, setHistoryStatus] = useState("loading");
  const [historyError, setHistoryError] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [urgencyFilter, setUrgencyFilter] = useState("all");
  const [historyPetFilter, setHistoryPetFilter] = useState("all");
  const [oldestFirst, setOldestFirst] = useState(false);
  const [detail, setDetail] = useState(null);

  const resultRef = useRef(null);

  // ---- data loading -------------------------------------------------------

  useEffect(() => {
    let active = true;
    getPets()
      .then((data) => {
        if (!active) return;
        setPets(Array.isArray(data) ? data : []);
        setPetsStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        setPetsStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryStatus("loading");
    setHistoryError("");
    try {
      const data = await getTriageHistory(HISTORY_LIMIT);
      setHistory(Array.isArray(data) ? data : []);
      setHistoryStatus("ready");
    } catch (error) {
      setHistoryError(getApiError(error).message);
      setHistoryStatus("error");
    }
  }, []);

  useEffect(() => {
    let active = true;
    getTriageHistory(HISTORY_LIMIT)
      .then((data) => {
        if (!active) return;
        setHistory(Array.isArray(data) ? data : []);
        setHistoryStatus("ready");
      })
      .catch((error) => {
        if (!active) return;
        setHistoryError(getApiError(error).message);
        setHistoryStatus("error");
      });
    return () => {
      active = false;
    };
  }, []);

  // ---- derived state ------------------------------------------------------

  // Deep link from the dashboard: /triage?session=<id> shows that session once history has loaded.
  const linkedSession =
    requestedSession && historyStatus === "ready"
      ? history.find((item) => item.sessionId === requestedSession) ?? null
      : null;
  const openSession = detail ?? linkedSession;

  const pet = pets.find((item) => item.petId === (selectedPetId ?? pets[0]?.petId)) ?? null;
  const isOther = !pet;
  const effectiveSpecies = pet?.species ?? species;
  const subjectName = pet?.name ?? `your ${effectiveSpecies.toLowerCase()}`;

  const trimmedLength = text.trim().length;
  const canSubmit =
    petsStatus !== "loading" && !submitting && trimmedLength >= MIN_CHARS && trimmedLength <= MAX_CHARS;
  const counterTone =
    trimmedLength > 0 && trimmedLength < MIN_CHARS ? "text-triage-urgent-text" : "text-petcare-heading/60";
  const visibleHistory = useMemo(() => {
    const term = historySearch.trim().toLowerCase();
    return history
      .filter((session) => {
        if (urgencyFilter !== "all" && String(session.urgency || "").toUpperCase() !== urgencyFilter) return false;
        if (historyPetFilter !== "all") {
          const selectedPet = pets.find((item) => String(item.petId) === historyPetFilter);
          const sessionPetId = session.petId == null ? "" : String(session.petId);
          const matchesSelectedPet =
            sessionPetId === historyPetFilter ||
            (!sessionPetId &&
              selectedPet &&
              String(session.petName || "").toLowerCase() === String(selectedPet.name || "").toLowerCase());
          if (!matchesSelectedPet) return false;
        }
        if (!term) return true;
        return [
          session.petName,
          session.species,
          session.symptoms,
          session.notes,
          session.summary,
        ].some((value) => String(value || "").toLowerCase().includes(term));
      })
      .sort((a, b) => {
        const difference = (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0);
        return oldestFirst ? difference : -difference;
      });
  }, [history, historySearch, urgencyFilter, historyPetFilter, oldestFirst, pets]);
  const urgencyCounts = useMemo(() => {
    const counts = { all: history.length, EMERGENCY: 0, URGENT: 0, ROUTINE: 0 };
    history.forEach((session) => {
      const urgency = String(session.urgency || "").toUpperCase();
      if (Object.hasOwn(counts, urgency)) counts[urgency] += 1;
    });
    return counts;
  }, [history]);
  const hasHistoryFilters =
    Boolean(historySearch.trim()) ||
    urgencyFilter !== "all" ||
    historyPetFilter !== "all" ||
    oldestFirst;

  // Bring the result into view, especially on phones where it renders below the form.
  useEffect(() => {
    if (!result) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, [result]);

  // ---- handlers -----------------------------------------------------------

  const toggleChip = (label) => {
    setText((current) => {
      if (current.toLowerCase().includes(label.toLowerCase())) return removeFragment(current, label);
      const next = `${current.trim() ? `${current.trim()} ` : ""}${label}.`;
      return next.length <= MAX_CHARS ? next : current;
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    const payload = {
      symptoms: text.trim(),
      duration: duration || null,
      ...(pet ? { petId: pet.petId } : { species }),
    };
    try {
      const data = await submitTriage(payload);
      setResult(data);
      setHistory((current) => [data, ...current.filter((item) => item.sessionId !== data.sessionId)].slice(0, HISTORY_LIMIT));
      setHistoryStatus("ready");
    } catch (error) {
      setSubmitError(classifyError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const startNewCheck = () => {
    setResult(null);
    setText("");
    setDuration("");
    setSubmitError(null);
  };

  const closeDetail = useCallback(() => {
    setDetail(null);
    if (requestedSession) setSearchParams({}, { replace: true });
  }, [requestedSession, setSearchParams]);

  // ---- render -------------------------------------------------------------

  const resultName = result?.petName || `your ${(result?.species || "pet").toLowerCase()}`;
  const assistantReply =
    result?.urgency === "EMERGENCY"
      ? `Please don’t wait. ${resultName} needs a vet right now. Here’s your guidance.`
      : result?.urgency === "URGENT"
        ? `Thanks for sharing. Based on these symptoms, ${resultName} should be assessed by a vet today. Here’s your guidance.`
        : `Thanks for sharing. These symptoms don’t look urgent, but a routine checkup is a good idea. Here’s your guidance.`;

  return (
    <div className="min-h-screen bg-petcare-canvas text-petcare-heading">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-8 md:pt-10">
        <h1 className="text-3xl font-bold tracking-tight text-petcare-primary md:text-4xl">
          Let’s check on your pet.
        </h1>
        <p className="mt-2 text-base text-petcare-heading/70">A few symptoms. A clearer next step.</p>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start">
          {/* ------------------------------------------------ left column */}
          <div className="space-y-4">
            <div className="rounded-xl border border-petcare-border bg-petcare-card p-4">
              <div className="flex items-center gap-4">
                <PetAvatar species={effectiveSpecies} size="md" />
                <div className="min-w-0 flex-1">
                  <label htmlFor="triage-pet" className="block text-xs text-petcare-heading/70">
                    Checking in on
                  </label>
                  <div className="relative">
                    <select
                      id="triage-pet"
                      value={pet ? pet.petId : OTHER_PET}
                      disabled={petsStatus === "loading" || submitting || Boolean(result)}
                      onChange={(event) =>
                        setSelectedPetId(event.target.value === OTHER_PET ? OTHER_PET : event.target.value)
                      }
                      className="w-full appearance-none truncate bg-transparent py-1 pr-7 text-base font-semibold text-petcare-heading focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary disabled:opacity-70"
                    >
                      {pets.map((item) => (
                        <option key={item.petId} value={item.petId}>
                          {[item.name, item.breed, formatAge(item.birthDate)].filter(Boolean).join(" · ")}
                        </option>
                      ))}
                      <option value={OTHER_PET}>Other / Unlisted pet</option>
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-petcare-heading"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>

              {isOther && petsStatus !== "loading" && (
                <div className="mt-4 border-t border-petcare-border pt-4">
                  <label htmlFor="triage-species" className="block text-xs text-petcare-heading/70">
                    Species
                  </label>
                  <select
                    id="triage-species"
                    value={species}
                    disabled={submitting || Boolean(result)}
                    onChange={(event) => setSpecies(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2 text-sm font-medium text-petcare-heading focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
                  >
                    {SPECIES_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {petsStatus === "error" && (
                <p role="status" className="mt-3 text-xs text-petcare-heading/70">
                  We couldn’t load your pets, but you can still check an unlisted pet.
                </p>
              )}
              {petsStatus === "ready" && pets.length === 0 && (
                <p className="mt-3 text-xs text-petcare-heading/70">
                  Add a pet on{" "}
                  <Link to="/pets" className="font-semibold text-petcare-secondary underline">
                    My pets
                  </Link>{" "}
                  to get guidance tailored to them.
                </p>
              )}
            </div>

            <section
              aria-labelledby="assistant-heading"
              className="rounded-xl border border-petcare-border bg-petcare-card p-5 md:p-6"
            >
              <h2 id="assistant-heading" className="text-lg font-semibold text-petcare-heading">
                PetCare assistant
              </h2>
              <p className="mt-1 text-sm text-petcare-heading/60">A little context helps us guide you.</p>

              <div className="mt-4 space-y-3">
                <AssistantBubble>
                  Hi! What changes have you noticed in {result ? resultName : pet?.name ?? subjectName}? Tell me
                  what’s worrying you.
                </AssistantBubble>

                {result ? (
                  <>
                    <UserBubble>{result.symptoms}</UserBubble>
                    <AssistantBubble>{assistantReply}</AssistantBubble>
                    <button
                      type="button"
                      onClick={startNewCheck}
                      className="inline-flex items-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-4 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Start a new check
                    </button>
                  </>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                    <fieldset disabled={submitting} className="space-y-4">
                      <legend className="sr-only">Describe the symptoms</legend>

                      <div className="flex flex-wrap gap-2" role="group" aria-label="Common symptoms">
                        {SYMPTOM_CHIPS.map((label) => {
                          const active = text.toLowerCase().includes(label.toLowerCase());
                          return (
                            <button
                              key={label}
                              type="button"
                              aria-pressed={active}
                              onClick={() => toggleChip(label)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary ${
                                active
                                  ? "border-petcare-sage bg-petcare-sage text-petcare-heading"
                                  : "border-petcare-border bg-petcare-card text-petcare-heading/80 hover:bg-petcare-sage/60"
                              }`}
                            >
                              {active && <span aria-hidden="true">✓</span>}
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <label htmlFor="triage-symptoms" className="sr-only">
                          Symptoms
                        </label>
                        <textarea
                          id="triage-symptoms"
                          value={text}
                          onChange={(event) => setText(event.target.value)}
                          maxLength={MAX_CHARS}
                          rows={5}
                          placeholder={`Describe what you’ve noticed in ${subjectName}…`}
                          className="w-full resize-y rounded-xl border border-petcare-border bg-petcare-card px-4 py-3 text-base text-petcare-heading placeholder:text-petcare-heading/40 focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
                        />
                        <div className="mt-1 flex items-center justify-between gap-3 text-xs">
                          <span className={counterTone} role="status">
                            {trimmedLength > 0 && trimmedLength < MIN_CHARS
                              ? `Add a little more detail (at least ${MIN_CHARS} characters)`
                              : "\u00A0"}
                          </span>
                          <span className={counterTone}>
                            {trimmedLength} / {MAX_CHARS}
                          </span>
                        </div>
                      </div>

                      <div>
                        <p id="duration-label" className="text-sm font-medium text-petcare-heading">
                          How long has this been going on?
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby="duration-label">
                          {DURATION_OPTIONS.map((option) => (
                            <button
                              key={option}
                              type="button"
                              aria-pressed={duration === option}
                              onClick={() => setDuration((current) => (current === option ? "" : option))}
                              className={`rounded-full border px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary ${
                                duration === option
                                  ? "border-petcare-primary bg-petcare-primary text-white"
                                  : "border-petcare-border bg-petcare-card text-petcare-heading hover:bg-petcare-sage"
                              }`}
                            >
                              {option}
                            </button>
                          ))}
                        </div>
                      </div>
                    </fieldset>

                    {submitError && (
                      <div
                        role="alert"
                        className={`rounded-xl p-4 text-sm ${
                          submitError.kind === "RATE_LIMITED"
                            ? "bg-triage-urgent-bg text-triage-urgent-text"
                            : "bg-petcare-sage text-petcare-heading"
                        }`}
                      >
                        <p>{submitError.message}</p>
                        {submitError.kind === "TRIAGE_UNAVAILABLE" && (
                          <Link to="/clinics" className="mt-2 inline-block font-semibold text-petcare-primary underline">
                            Find a nearby clinic
                          </Link>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-petcare-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-petcare-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-petcare-secondary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          Analyzing symptoms...
                        </>
                      ) : (
                        <>
                          Get guidance
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            </section>

            {result?.urgency === "EMERGENCY" && (
              <div className="rounded-xl bg-petcare-sage p-5">
                <p className="text-base font-semibold text-petcare-heading">Call the clinic while you’re on the way.</p>
                <p className="mt-2 text-sm text-petcare-heading/80">
                  Keep {resultName} calm and transport safely.
                </p>
              </div>
            )}
          </div>

          {/* ------------------------------------------------ right column */}
          <div ref={resultRef} aria-live="polite" className="scroll-mt-4">
            {result ? (
              <TriageResultCard result={result} />
            ) : submitting ? (
              <div className="flex items-center gap-3 rounded-xl border border-petcare-border bg-petcare-card p-6">
                <Loader2 className="h-5 w-5 animate-spin text-petcare-secondary" aria-hidden="true" />
                <p className="text-base font-semibold text-petcare-heading">Analyzing {subjectName}’s symptoms...</p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-petcare-border bg-petcare-card p-6">
                <p className="text-base font-semibold text-petcare-heading">Your guidance will appear here.</p>
                <p className="mt-2 text-sm leading-relaxed text-petcare-heading/70">
                  Describe what you’ve noticed and we’ll suggest how urgently {subjectName} should see a vet.
                </p>
              </div>
            )}
          </div>
        </div>

        <aside className="mt-6 flex items-start gap-3 rounded-xl bg-petcare-sage p-5" aria-label="Safety reminder">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-petcare-primary" aria-hidden="true" />
          <div>
            <p className="text-base font-semibold text-petcare-heading">When in doubt, reach out.</p>
            <p className="mt-1 text-sm text-petcare-heading/80">
              If your pet is struggling to breathe or collapses, do not wait for a chat response. Go to an
              emergency clinic.
            </p>
          </div>
        </aside>

        <section aria-labelledby="history-heading" className="mt-10">
          <h2 id="history-heading" className="text-xl font-semibold text-petcare-heading md:text-2xl">
            Recent triage assessments
          </h2>
          <p className="mt-1 text-sm text-petcare-heading/70">
            Past checks for all your pets. Times shown in Philippine time (PHT).
          </p>

          {historyStatus === "ready" && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className="w-full sm:min-w-64 sm:flex-1">
                  <span className="mb-1 block text-xs font-medium text-petcare-heading/70">Search assessments</span>
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(event) => setHistorySearch(event.target.value)}
                    placeholder="Search pet name, symptoms, or notes"
                    className="w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm focus:border-petcare-secondary focus:outline-none focus:ring-2 focus:ring-petcare-secondary/30"
                  />
                </label>
                <label className="w-full sm:w-auto">
                  <span className="mb-1 block text-xs font-medium text-petcare-heading/70">Pet</span>
                  <select
                    value={historyPetFilter}
                    onChange={(event) => setHistoryPetFilter(event.target.value)}
                    className="w-full rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm sm:min-w-40"
                  >
                    <option value="all">All pets</option>
                    {pets.map((item) => (
                      <option key={item.petId} value={String(item.petId)}>{item.name}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  aria-pressed={oldestFirst}
                  onClick={() => setOldestFirst((value) => !value)}
                  className="rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage"
                >
                  {oldestFirst ? "Oldest first" : "Newest first"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistorySearch("");
                    setUrgencyFilter("all");
                    setHistoryPetFilter("all");
                    setOldestFirst(false);
                  }}
                  disabled={!hasHistoryFilters}
                  className="rounded-lg border border-petcare-border bg-petcare-card px-3 py-2.5 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Clear filters
                </button>
              </div>
              <div role="group" aria-label="Filter assessments by urgency" className="flex flex-wrap gap-2">
                {URGENCY_FILTERS.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    aria-pressed={urgencyFilter === filter.value}
                    onClick={() => setUrgencyFilter(filter.value)}
                    className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                      urgencyFilter === filter.value
                        ? "bg-petcare-primary text-white"
                        : "border border-petcare-border bg-petcare-card text-petcare-heading hover:bg-petcare-sage"
                    }`}
                  >
                    {filter.label}
                    <span className={`rounded-full px-1.5 text-xs ${urgencyFilter === filter.value ? "bg-white/20" : "bg-petcare-sage"}`}>
                      {urgencyCounts[filter.value]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4">
            {historyStatus === "loading" && (
              <div
                role="status"
                className="flex items-center gap-3 rounded-xl border border-petcare-border bg-petcare-card p-5 text-sm text-petcare-heading/70"
              >
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Loading recent assessments...
              </div>
            )}

            {historyStatus === "error" && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
                <p className="font-semibold">We couldn’t load your triage history.</p>
                <p className="mt-1 text-red-700">{historyError}</p>
                <button
                  type="button"
                  onClick={loadHistory}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg border border-petcare-border bg-petcare-card px-3 py-2 text-sm font-semibold text-petcare-heading transition hover:bg-petcare-sage"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Try again
                </button>
              </div>
            )}

            {historyStatus === "ready" && history.length === 0 && (
              <div className="rounded-xl border border-dashed border-petcare-border bg-petcare-card p-5 text-center">
                <p className="text-base font-semibold text-petcare-heading">No triage checks yet</p>
                <p className="mt-1 text-sm text-petcare-heading/70">
                  Your past assessments will show up here after your first check.
                </p>
              </div>
            )}

            {historyStatus === "ready" && history.length > 0 && visibleHistory.length === 0 && (
              <div className="rounded-xl border border-dashed border-petcare-border bg-petcare-card p-5 text-center">
                <p className="text-sm text-petcare-heading/70">No records match your current filters</p>
              </div>
            )}

            {historyStatus === "ready" && history.length > 0 && (
              visibleHistory.length > 0 && <ul className="divide-y divide-petcare-border overflow-hidden rounded-xl border border-petcare-border bg-petcare-card">
                {visibleHistory.map((session) => (
                  <HistoryRow key={session.sessionId} session={session} onOpen={setDetail} />
                ))}
              </ul>
            )}
          </div>

          <p className="mt-4 text-xs text-petcare-heading/60">
            Guidance is not a diagnosis. Contact a vet if symptoms persist.
          </p>
        </section>
      </main>

      <TriageDetailModal session={openSession} onClose={closeDetail} />
    </div>
  );
}
