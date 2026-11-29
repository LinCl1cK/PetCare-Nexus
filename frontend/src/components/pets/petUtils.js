export const SPECIES_OPTIONS = ["Dog", "Cat", "Other"];
export const PETVAX_PATTERN = /^PV-[A-Z0-9]{4}-[A-Z0-9]{5}$/;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Today's date (YYYY-MM-DD) in Philippine time, the product's reference time zone. */
export function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

export function parseIsoDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
    return null;
  }
  return { y, m, d };
}

export function isValidBirthDate(iso) {
  const parsed = parseIsoDate(iso);
  return Boolean(parsed && parsed.y >= 1980 && iso <= todayIso());
}

export function formatAge(iso) {
  const birth = parseIsoDate(iso);
  const today = parseIsoDate(todayIso());
  if (!birth || !today) return "Age unknown";
  let months = (today.y - birth.y) * 12 + (today.m - birth.m);
  if (today.d < birth.d) months -= 1;
  if (months < 0) return "Age unknown";
  if (months >= 12) {
    const years = Math.floor(months / 12);
    return `${years} ${years === 1 ? "year" : "years"}`;
  }
  if (months >= 1) return `${months} ${months === 1 ? "month" : "months"}`;
  return "Under 1 month";
}

export function formatBirthDate(iso) {
  const parsed = parseIsoDate(iso);
  if (!parsed) return "Unknown";
  return `${parsed.d} ${MONTHS[parsed.m - 1]} ${parsed.y}`;
}

export function formatWeight(kg) {
  const value = Number(kg);
  if (!Number.isFinite(value)) return "—";
  return `${Number(value.toFixed(2))} kg`;
}

export function isCat(species) {
  return (species ?? "").trim().toLowerCase() === "cat";
}
