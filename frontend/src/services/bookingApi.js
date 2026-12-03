import api from "./api";

export async function holdBooking(payload) {
  const { data } = await api.post("/api/bookings/hold", payload);
  return data;
}

export async function getBooking(bookingId) {
  const { data } = await api.get(`/api/bookings/${encodeURIComponent(bookingId)}`);
  return data;
}

export async function releaseBooking(bookingId) {
  const { data } = await api.post(`/api/bookings/${encodeURIComponent(bookingId)}/release`);
  return data;
}
