import api from "./api";

/** POST /api/triage: run a new symptom assessment. Returns the saved TriageResponse. */
export async function submitTriage(payload) {
  const { data } = await api.post("/api/triage", payload);
  return data;
}

/** GET /api/triage/history: the owner's most recent assessments, newest first. */
export async function getTriageHistory(limit = 5) {
  const { data } = await api.get("/api/triage/history", { params: { limit } });
  return data;
}
