import api from "./api";

export async function bootstrapProfile({ firstName, lastName, email } = {}) {
  const payload = {};
  if (firstName) payload.firstName = firstName;
  if (lastName) payload.lastName = lastName;
  if (email) payload.email = email;
  const res = await api.post("/api/me/bootstrap", payload);
  return res.data;
}

export async function pingAdmin() {
  const res = await api.get("/api/admin/ping");
  return res.data;
}
