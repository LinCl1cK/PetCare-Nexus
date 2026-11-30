import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatDistance } from "./clinicUtils";

const DEFAULT_CENTER = [14.5995, 120.9842]; // Metro Manila
const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const PRIMARY = "#164A41";
const SECONDARY = "#2D7A6E";

function zoomForRadius(radiusKm) {
  if (radiusKm <= 5) return 13;
  if (radiusKm <= 10) return 12;
  if (radiusKm <= 15) return 11;
  return 10;
}

function clinicIcon(selected) {
  const size = selected ? 44 : 36;
  const color = selected ? PRIMARY : SECONDARY;
  const ring = selected ? "box-shadow:0 0 0 4px rgba(45,122,110,.35),0 4px 10px rgba(24,56,46,.35);" : "box-shadow:0 2px 6px rgba(24,56,46,.3);";
  return L.divIcon({
    className: "petcare-pin",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2px solid #FFFFFF;${ring}display:flex;align-items:center;justify-content:center;">
      <svg width="${selected ? 22 : 18}" height="${selected ? 22 : 18}" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
    </div>`,
  });
}

function originIcon() {
  return L.divIcon({
    className: "petcare-pin",
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:#FFFFFF;border:3px solid ${SECONDARY};box-shadow:0 0 0 6px rgba(45,122,110,.2);"></div>`,
  });
}

function tooltipContent(clinic) {
  const wrapper = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = clinic.name;
  const meta = document.createElement("div");
  meta.textContent = `${formatDistance(clinic.distanceKm)} · ${clinic.isOpenNow ? "Open now" : "Closed"}`;
  wrapper.append(title, meta);
  return wrapper;
}

export default function MapView({
  center,
  userLocation,
  clinics = [],
  selectedClinicId = null,
  radiusKm = 15,
  onSelectClinic,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerLayerRef = useRef(null);
  const originMarkerRef = useRef(null);
  const onSelectRef = useRef(onSelectClinic);
  const lastCenterKeyRef = useRef(null);
  const lastSelectedRef = useRef(null);

  useEffect(() => {
    onSelectRef.current = onSelectClinic;
  }, [onSelectClinic]);

  // Create / destroy the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const map = L.map(container, { zoomControl: false, scrollWheelZoom: true }).setView(
      center ? [center.lat, center.lng] : DEFAULT_CENTER,
      center ? zoomForRadius(radiusKm) : 11,
    );
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    L.control.zoom({ position: "bottomright" }).addTo(map);

    markerLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // The container can change size (mobile List/Map toggle, window resize).
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(container);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      originMarkerRef.current = null;
      lastCenterKeyRef.current = null;
      lastSelectedRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Search origin marker + fly to a new center.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (originMarkerRef.current) {
      originMarkerRef.current.remove();
      originMarkerRef.current = null;
    }
    const origin = userLocation || center;
    if (origin) {
      originMarkerRef.current = L.marker([origin.lat, origin.lng], {
        icon: originIcon(),
        interactive: false,
        keyboard: false,
        zIndexOffset: -100,
      }).addTo(map);
    }

    if (!center) return;
    const key = `${center.lat},${center.lng},${radiusKm}`;
    if (lastCenterKeyRef.current === key) return;
    lastCenterKeyRef.current = key;
    const target = [center.lat, center.lng];
    const zoom = zoomForRadius(radiusKm);
    if (map.getSize().x === 0) {
      map.setView(target, zoom, { animate: false });
    } else {
      map.flyTo(target, zoom, { duration: 0.8 });
    }
  }, [center, userLocation, radiusKm]);

  // Clinic pins.
  useEffect(() => {
    const layer = markerLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    clinics.forEach((clinic) => {
      const selected = clinic.clinicId === selectedClinicId;
      const marker = L.marker([clinic.lat, clinic.lng], {
        icon: clinicIcon(selected),
        title: clinic.name,
        keyboard: true,
        zIndexOffset: selected ? 1000 : 0,
      });
      marker.bindTooltip(tooltipContent(clinic), {
        permanent: selected,
        direction: "top",
        offset: [0, selected ? -24 : -20],
      });
      marker.on("click", () => onSelectRef.current?.(clinic));
      marker.addTo(layer);
    });
  }, [clinics, selectedClinicId]);

  // Fly to the selected clinic.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!selectedClinicId) {
      lastSelectedRef.current = null;
      return;
    }
    if (lastSelectedRef.current === selectedClinicId) return;
    const clinic = clinics.find((item) => item.clinicId === selectedClinicId);
    if (!clinic) return;
    lastSelectedRef.current = selectedClinicId;
    const target = [clinic.lat, clinic.lng];
    const zoom = Math.max(map.getZoom(), 14);
    if (map.getSize().x === 0) {
      map.setView(target, zoom, { animate: false });
    } else {
      map.flyTo(target, zoom, { duration: 0.6 });
    }
  }, [selectedClinicId, clinics]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Clinic map"
      className="relative z-0 h-full min-h-[320px] w-full overflow-hidden bg-petcare-sage [&_img]:max-h-none [&_img]:max-w-none"
    />
  );
}
