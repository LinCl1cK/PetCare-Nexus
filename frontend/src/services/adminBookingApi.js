import api from "./api";

/**
 * Clinic admin booking queue. `date` is an optional YYYY-MM-DD string and `status` an optional
 * BookingStatus name; blank values are omitted so the server applies no filter.
 */
export async function getAdminBookings({ date, status } = {}) {
  const params = {};
  if (date) params.date = date;
  if (status) params.status = status;
  const { data } = await api.get("/api/admin/bookings", { params });
  return data;
}

export async function completeAdminBooking(bookingId) {
  const { data } = await api.post(`/api/admin/bookings/${encodeURIComponent(bookingId)}/complete`);
  return data;
}

/** `reason` is required by the server (3 to 300 characters). */
export async function cancelAdminBooking(bookingId, reason) {
  const { data } = await api.post(`/api/admin/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    reason: typeof reason === "string" ? reason.trim() : reason,
  });
  return data;
}
