import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";

function readOnline() {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function subscribeOnline(callback) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

/**
 * Non-intrusive offline notice. Fixed to the bottom of the viewport so it never
 * covers the navbar or pushes page content around, and disappears on reconnect.
 */
export default function OfflineBanner() {
  const online = useSyncExternalStore(subscribeOnline, readOnline, () => true);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-amber-200 bg-[#FFF3C9] px-4 py-3 text-center text-amber-900 shadow-[0_-2px_8px_rgba(0,0,0,0.06)]"
    >
      <p className="flex items-center justify-center gap-2 text-sm font-semibold">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        Offline — check your internet connection
      </p>
      <p className="mt-0.5 text-xs">Some actions are unavailable until you reconnect.</p>
    </div>
  );
}
