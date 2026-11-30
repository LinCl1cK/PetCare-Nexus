export const DAYS = [
  { key: "monday", label: "Monday", short: "Mon" },
  { key: "tuesday", label: "Tuesday", short: "Tue" },
  { key: "wednesday", label: "Wednesday", short: "Wed" },
  { key: "thursday", label: "Thursday", short: "Thu" },
  { key: "friday", label: "Friday", short: "Fri" },
  { key: "saturday", label: "Saturday", short: "Sat" },
  { key: "sunday", label: "Sunday", short: "Sun" },
];

export const CODE_PATTERN = /^[A-Za-z0-9-]{2,32}$/;
export const MAX_SPECIALTIES = 5;

export function defaultHours() {
  const hours = {};
  DAYS.forEach(({ key }) => {
    hours[key] = { open: "08:00", close: "20:00", closed: false };
  });
  hours.saturday.close = "17:00";
  hours.sunday = { open: "", close: "", closed: true };
  return hours;
}

export function hoursFromApi(openingHours) {
  const hours = defaultHours();
  DAYS.forEach(({ key }) => {
    const day = openingHours?.[key];
    if (day) {
      hours[key] = { open: day.open ?? "", close: day.close ?? "", closed: Boolean(day.closed) };
    }
  });
  return hours;
}

export function dayToPayload(day) {
  return day.closed
    ? { open: null, close: null, closed: true }
    : { open: day.open, close: day.close, closed: false };
}

export function hoursToPayload(hours) {
  const payload = {};
  DAYS.forEach(({ key }) => {
    payload[key] = dayToPayload(hours[key]);
  });
  return payload;
}

export function emptyClinicForm() {
  return {
    name: "",
    address: "",
    hours: defaultHours(),
    consultationFee: "",
    specialties: [],
    externalClinicCode: "",
  };
}

export function formFromClinic(clinic) {
  return {
    name: clinic.name ?? "",
    address: clinic.address ?? "",
    hours: hoursFromApi(clinic.openingHours),
    consultationFee:
      clinic.consultationFee != null ? Number(clinic.consultationFee).toFixed(2) : "",
    specialties: Array.isArray(clinic.specialties) ? [...clinic.specialties] : [],
    externalClinicCode: clinic.externalClinicCode ?? "",
  };
}

export function validateClinicForm(form) {
  const errors = {};
  const name = form.name.trim();
  if (!name) errors.name = "Enter your clinic’s name.";
  else if (name.length > 120) errors.name = "Name must be 120 characters or fewer.";

  const address = form.address.trim();
  if (!address) errors.address = "Enter your clinic’s street and city address.";
  else if (address.length < 5) errors.address = "Address must be at least 5 characters.";
  else if (address.length > 250) errors.address = "Address must be 250 characters or fewer.";

  const fee = Number(form.consultationFee);
  if (form.consultationFee.trim() === "" || !Number.isFinite(fee) || fee < 0) {
    errors.consultationFee = "Enter a fee of ₱0 or more.";
  }

  const code = form.externalClinicCode.trim();
  if (code && !CODE_PATTERN.test(code)) {
    errors.externalClinicCode = "Use 2–32 letters, numbers or hyphens.";
  }

  if (form.specialties.length > MAX_SPECIALTIES) {
    errors.specialties = `Add up to ${MAX_SPECIALTIES} specialties.`;
  }

  const hourErrors = {};
  DAYS.forEach(({ key }) => {
    const day = form.hours[key];
    if (day.closed) return;
    if (!day.open || !day.close) hourErrors[key] = "Set both opening and closing times.";
    else if (day.open >= day.close) hourErrors[key] = "Closing time must be after opening time.";
  });
  if (Object.keys(hourErrors).length > 0) errors.hours = hourErrors;

  return errors;
}

export function buildCreatePayload(form) {
  const code = form.externalClinicCode.trim();
  return {
    name: form.name.trim(),
    address: form.address.trim(),
    openingHours: hoursToPayload(form.hours),
    consultationFee: Number(form.consultationFee),
    specialties: form.specialties,
    externalClinicCode: code || null,
  };
}

/** Builds a minimal PATCH body containing only what differs from `initial`. */
export function buildPatchPayload(form, initial) {
  const patch = {};
  if (form.name.trim() !== initial.name.trim()) patch.name = form.name.trim();
  if (form.address.trim() !== initial.address.trim()) patch.address = form.address.trim();
  if (Number(form.consultationFee) !== Number(initial.consultationFee)) {
    patch.consultationFee = Number(form.consultationFee);
  }
  if (JSON.stringify(form.specialties) !== JSON.stringify(initial.specialties)) {
    patch.specialties = form.specialties;
  }
  if (form.externalClinicCode.trim() !== initial.externalClinicCode.trim()) {
    patch.externalClinicCode = form.externalClinicCode.trim(); // "" clears the code
  }
  const changedDays = {};
  DAYS.forEach(({ key }) => {
    const next = dayToPayload(form.hours[key]);
    const previous = dayToPayload(initial.hours[key]);
    if (JSON.stringify(next) !== JSON.stringify(previous)) changedDays[key] = next;
  });
  if (Object.keys(changedDays).length > 0) patch.openingHours = changedDays;
  return patch;
}

export function formatCoordinates(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return "";
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function formatDistance(distanceKm) {
  if (typeof distanceKm !== "number" || !Number.isFinite(distanceKm) || distanceKm < 0) {
    return "Distance unavailable";
  }
  return distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`;
}

export function formatPeso(amount) {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "—";
  return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function todayHoursLabel(openingHours) {
  const dayKey = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone: "Asia/Manila",
  }).format(new Date()).toLowerCase();
  const today = openingHours?.[dayKey];
  if (!today || today.closed || !today.open || !today.close) return "Closed today";
  return `${today.open}–${today.close}`;
}

export function directionsUrl(clinic) {
  const destination =
    typeof clinic.lat === "number" && Number.isFinite(clinic.lat)
      && typeof clinic.lng === "number" && Number.isFinite(clinic.lng)
      ? `${clinic.lat},${clinic.lng}`
      : clinic.address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination || "")}`;
}
