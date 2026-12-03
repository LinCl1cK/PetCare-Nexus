import { useEffect, useState } from "react";

const MANILA = "Asia/Manila";

/** Today's calendar date in Manila as YYYY-MM-DD. */
export function manilaToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: MANILA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** A YYYY-MM-DD string is a calendar date, so it is parsed and printed in UTC to avoid shifts. */
function toUtcDate(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`);
}

export function addDays(isoDate, days) {
  const date = toUtcDate(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatDate(isoDate, options) {
  if (!isoDate) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...(options || { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
  }).format(toUtcDate(isoDate));
}

export function toMinutes(time) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time || "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function to12Hour(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return {
    clock: `${hours % 12 || 12}:${String(minutes).padStart(2, "0")}`,
    period: hours < 12 ? "AM" : "PM",
  };
}

export function formatTimeRange(start, end) {
  if (!start || !end) return "";
  const from = to12Hour(start);
  const to = to12Hour(end);
  const fromLabel = from.period === to.period ? from.clock : `${from.clock} ${from.period}`;
  return `${fromLabel} – ${to.clock} ${to.period}`;
}

export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** The current epoch time, refreshed every second while enabled. */
export function useNow(enabled = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return undefined;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [enabled]);
  return now;
}

export function errorCode(err) {
  return err?.response?.data?.code;
}

export function errorMessage(err, fallback) {
  return err?.response?.data?.message || fallback;
}
