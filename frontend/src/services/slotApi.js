import api from "./api";

export async function getAdminSlots(date) {
  const { data } = await api.get("/api/admin/slots", { params: { date } });
  return data;
}

export async function createAdminSlots(payload) {
  const { data } = await api.post("/api/admin/slots", payload);
  return data;
}

export async function deleteAdminSlot(slotId) {
  await api.delete(`/api/admin/slots/${encodeURIComponent(slotId)}`);
}

export async function getPublicClinicSlots(clinicId, date) {
  const { data } = await api.get(`/api/clinics/${encodeURIComponent(clinicId)}/slots`, {
    params: { date },
  });
  return data;
}
