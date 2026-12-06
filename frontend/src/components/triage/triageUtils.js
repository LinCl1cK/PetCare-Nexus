import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";

export const URGENCY_LEVELS = ["EMERGENCY", "URGENT", "ROUTINE"];

/** Presentation metadata per urgency, built on the `triage-*` Tailwind tokens. */
export const URGENCY_META = {
  EMERGENCY: {
    label: "EMERGENCY",
    icon: AlertTriangle,
    badge: "bg-triage-emergency-bg text-triage-emergency-text",
    border: "border-triage-emergency-text/30",
    headline: "Seek emergency care now.",
    ctaLabel: "Find Emergency Clinic Now",
  },
  URGENT: {
    label: "URGENT",
    icon: Clock,
    badge: "bg-triage-urgent-bg text-triage-urgent-text",
    border: "border-petcare-border",
    headline: "A vet visit today is best.",
    ctaLabel: "Find Nearby Clinics",
  },
  ROUTINE: {
    label: "ROUTINE",
    icon: CheckCircle2,
    badge: "bg-triage-routine-bg text-triage-routine-text",
    border: "border-petcare-border",
    headline: "Book a routine checkup.",
    ctaLabel: "Find Nearby Clinics",
  },
};

export function normalizeUrgency(value) {
  const upper = String(value ?? "").trim().toUpperCase();
  return URGENCY_LEVELS.includes(upper) ? upper : null;
}

/** Deep link into the Clinic Locator. General Practice means a plain search with no keyword. */
export function clinicLinkFor(result) {
  const specialty = result.recommendedSpecialty?.trim();
  const params = new URLSearchParams({ urgency: result.urgency });
  if (specialty && specialty !== "General Practice") params.set("q", specialty);
  if (result.sessionId) params.set("triageSessionId", result.sessionId);
  return `/clinics?${params.toString()}`;
}

const TIME_ZONE = "Asia/Manila";

/** Dates are always shown in Philippine time, matching the clinic hours logic on the backend. */
export function formatTriageDate(iso, { short = false } = {}) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (short) {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: TIME_ZONE }).format(date);
  }
  const day = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TIME_ZONE,
  }).format(date);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(date);
  return `${day} · ${time}`;
}

/** A short row title derived from the owner's own words: first sentence, trimmed. */
export function symptomTitle(symptoms, max = 48) {
  const flat = String(symptoms ?? "").replace(/\s+/g, " ").trim();
  if (!flat) return "Symptom check";
  const firstSentence = flat.split(/(?<=[.!?])\s/)[0].replace(/[.!?]+$/, "");
  return firstSentence.length <= max ? firstSentence : `${firstSentence.slice(0, max - 1).trimEnd()}…`;
}

export function petDisplayName(session) {
  return session.petName || `${session.species || "Pet"}`;
}
