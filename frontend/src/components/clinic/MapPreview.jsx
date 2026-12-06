import { AlertTriangle, CheckCircle2, Loader2, MapPin } from "lucide-react";
import { formatCoordinates } from "./clinicUtils";

function mapEmbedUrl(lat, lng) {
  const span = 0.01;
  const bounds = [lng - span, lat - span, lng + span, lat + span]
    .map((coordinate) => coordinate.toFixed(6))
    .join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bounds}&layer=mapnik&marker=${lat},${lng}`;
}

export default function MapPreview({ status = "idle", lat, lng, clinicName, address }) {
  const located = status === "located" && typeof lat === "number" && typeof lng === "number";

  return (
    <div>
      {located ? (
        <iframe
          title={`Map preview for ${clinicName || address || "clinic address"}`}
          src={mapEmbedUrl(lat, lng)}
          loading="lazy"
          className="aspect-[16/10] w-full rounded-xl border border-petcare-border"
        />
      ) : (
        <div
          className="flex aspect-[16/10] flex-col items-center justify-center rounded-xl border border-dashed border-petcare-border bg-petcare-canvas px-6 text-center"
          role="status"
          aria-live="polite"
        >
          {status === "locating" ? (
            <>
              <Loader2 className="h-8 w-8 animate-spin text-petcare-secondary" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-petcare-heading">Locating address...</p>
            </>
          ) : status === "error" ? (
            <>
              <AlertTriangle className="h-8 w-8 text-red-700" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-red-700">
                We couldn’t locate this address.
              </p>
              <p className="mt-1 text-xs text-petcare-heading/60">
                Check the street and city, then try again.
              </p>
            </>
          ) : (
            <>
              <MapPin className="h-8 w-8 text-petcare-secondary" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-petcare-heading">No location preview yet</p>
              <p className="mt-1 text-xs text-petcare-heading/60">
                Enter an address and select “Locate address” to preview it on the map.
              </p>
            </>
          )}
        </div>
      )}

      {located && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-petcare-secondary" role="status">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {formatCoordinates(lat, lng)}
        </p>
      )}

      {(clinicName || address) && (
        <div className="mt-3 text-sm text-petcare-heading/80">
          {clinicName && <p className="font-medium">{clinicName}</p>}
          {address && <p className="text-petcare-heading/70">{address}</p>}
        </div>
      )}
    </div>
  );
}
