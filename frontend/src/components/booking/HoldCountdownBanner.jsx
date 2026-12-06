import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { formatCountdown } from "./bookingUtils";

const URGENT_MS = 2 * 60 * 1000;

function remainingMs(holdExpiresAt) {
  const deadline = Date.parse(holdExpiresAt);
  return Number.isNaN(deadline) ? 0 : Math.max(0, deadline - Date.now());
}

export default function HoldCountdownBanner({ holdExpiresAt, onExpired }) {
  const [remaining, setRemaining] = useState(() => remainingMs(holdExpiresAt));
  const onExpiredRef = useRef(onExpired);

  useEffect(() => {
    onExpiredRef.current = onExpired;
  }, [onExpired]);

  useEffect(() => {
    let fired = false;
    let id;
    // Recomputed from the deadline on every tick, so a throttled background tab cannot drift.
    const tick = () => {
      const next = remainingMs(holdExpiresAt);
      setRemaining(next);
      if (next <= 0 && !fired) {
        fired = true;
        clearInterval(id);
        onExpiredRef.current?.();
      }
    };
    id = setInterval(tick, 1000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, [holdExpiresAt]);

  const urgent = remaining < URGENT_MS;
  const Icon = urgent ? AlertTriangle : Clock;

  return (
    <div
      className={`flex items-center gap-4 rounded-xl p-5 ${
        urgent ? "border border-amber-300 bg-amber-50 text-amber-900" : "bg-petcare-sage text-petcare-primary"
      }`}
    >
      <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
      <div>
        <p className="text-sm">Your slot is held for</p>
        <p role="timer" className="text-3xl font-bold tabular-nums">
          {formatCountdown(remaining)}
        </p>
      </div>
      <p className="text-xs">
        {urgent ? "Less than 2 minutes left." : "Complete payment before the timer ends."}
      </p>
      <p role="status" className="sr-only">
        {urgent ? "Your slot hold expires in less than 2 minutes." : ""}
      </p>
    </div>
  );
}
