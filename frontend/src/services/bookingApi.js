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

export async function createCheckoutSession(bookingId) {
  const { data } = await api.post(`/api/bookings/${encodeURIComponent(bookingId)}/checkout`);
  return data;
}

export async function verifyBookingPayment(bookingId) {
  const { data } = await api.post(`/api/bookings/${encodeURIComponent(bookingId)}/verify-payment`);
  return data;
}

export async function getOwnerBookings() {
  const { data } = await api.get("/api/bookings");
  return data;
}

export async function cancelOwnerBooking(bookingId, reason) {
  const { data } = await api.post(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    reason: typeof reason === "string" ? reason.trim() : reason,
  });
  return data;
}
