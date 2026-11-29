import api from "./api";

export async function validateInviteCode(inviteCode) {
  const { data } = await api.post("/api/admin/clinic/validate-invite", { inviteCode });
  return data;
}

export async function previewClinicGeocode(address) {
  const { data } = await api.get("/api/admin/clinic/geocode", { params: { address } });
  return data;
}

export async function claimClinicAdmin(inviteCode) {
  const { data } = await api.post("/api/admin/clinic/claim", { inviteCode });
  return data;
}

export async function getAdminClinic() {
  const { data } = await api.get("/api/admin/clinic");
  return data;
}

export async function createAdminClinic(payload) {
  const { data } = await api.post("/api/admin/clinic", payload);
  return data;
}

export async function updateAdminClinic(payload) {
  const { data } = await api.patch("/api/admin/clinic", payload);
  return data;
}
