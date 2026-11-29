import api from "./api";

export async function bootstrapProfile(fullName) {
  const res = await api.post("/api/me/bootstrap", fullName ? { fullName } : {});
  return res.data;
}

export async function pingAdmin() {
  const res = await api.get("/api/admin/ping");
  return res.data;
}
