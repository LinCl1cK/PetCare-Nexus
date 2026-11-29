import api from "./api";

export async function getPets() {
  const { data } = await api.get("/api/pets");
  return data;
}

export async function createPet(payload) {
  const { data } = await api.post("/api/pets", payload);
  return data;
}

export async function updatePet(petId, payload) {
  const { data } = await api.patch(`/api/pets/${encodeURIComponent(petId)}`, payload);
  return data;
}

export async function deletePet(petId) {
  await api.delete(`/api/pets/${encodeURIComponent(petId)}`);
}
