/**
 * components/map/ClinicMap.tsx - an interactive MAP (Leaflet + free OpenStreetMap tiles, no API
 * key needed).
 *
 * Two modes:
 * - picker (admin): clicking on the map, or dragging the pin, sets the clinic location and
 *   calls onPick(lat, lng),
 * - view (patient): shows the clinic pin and, if known, the patient's own position, zoomed so
 *   both are visible - an easy way to see how far the clinic is.
 *
 * Leaflet is a plain JavaScript library, so the map is created once in useEffect on a <div>
 * (via a ref) and removed again when the component disappears.
 */

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "../../lib/geo";

/** Centre used when no pin exists yet: Jaipur. */
const DEFAULT_CENTER: LatLng = { lat: 26.9124, lng: 75.7873 };

/**
 * Pins are drawn with HTML/CSS (divIcon) instead of Leaflet's default image icons, whose image
 * files often fail to load in bundled apps.
 */
function pinIcon(color: string, label: string) {
  return L.divIcon({
    className: "",
    html: `<div title="${label}" style="width:22px;height:22px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 22],
  });
}
const CLINIC_ICON = pinIcon("#059669", "Clinic");
const ME_ICON = pinIcon("#2563eb", "You");

export function ClinicMap({
  clinic,
  me,
  onPick,
  height = 240,
}: {
  clinic: LatLng | null;
  /** The patient's position (view mode only). */
  me?: LatLng | null;
  /** When given, the map is a picker: click/drag sets the clinic position. */
  onPick?: (lat: number, lng: number) => void;
  height?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const clinicMarker = useRef<L.Marker | null>(null);
  const meMarker = useRef<L.Marker | null>(null);
  // Always call the newest onPick, even though the click handler is registered only once.
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  // Create the map once.
  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { scrollWheelZoom: false }).setView(
      [DEFAULT_CENTER.lat, DEFAULT_CENTER.lng],
      12
    );
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(m);
    if (pickRef.current) {
      m.on("click", (e: L.LeafletMouseEvent) => pickRef.current?.(e.latlng.lat, e.latlng.lng));
    }
    map.current = m;
    // Inside a pop-up the box gets its final size only after the opening animation.
    const timer = setTimeout(() => m.invalidateSize(), 250);
    return () => {
      clearTimeout(timer);
      m.remove();
      map.current = null;
      clinicMarker.current = null;
      meMarker.current = null;
    };
  }, []);

  // Keep the pins in sync with the props and zoom to show them.
  useEffect(() => {
    const m = map.current;
    if (!m) return;

    if (clinic) {
      if (!clinicMarker.current) {
        clinicMarker.current = L.marker([clinic.lat, clinic.lng], {
          icon: CLINIC_ICON,
          draggable: !!pickRef.current,
        }).addTo(m);
        clinicMarker.current.on("dragend", () => {
          const p = clinicMarker.current!.getLatLng();
          pickRef.current?.(p.lat, p.lng);
        });
      } else {
        clinicMarker.current.setLatLng([clinic.lat, clinic.lng]);
      }
    } else if (clinicMarker.current) {
      clinicMarker.current.remove();
      clinicMarker.current = null;
    }

    if (me) {
      if (!meMarker.current) meMarker.current = L.marker([me.lat, me.lng], { icon: ME_ICON }).addTo(m);
      else meMarker.current.setLatLng([me.lat, me.lng]);
    } else if (meMarker.current) {
      meMarker.current.remove();
      meMarker.current = null;
    }

    if (clinic && me) {
      m.fitBounds(L.latLngBounds([clinic.lat, clinic.lng], [me.lat, me.lng]), { padding: [30, 30], maxZoom: 15 });
    } else if (clinic) {
      m.setView([clinic.lat, clinic.lng], Math.max(m.getZoom(), 14));
    }
  }, [clinic?.lat, clinic?.lng, me?.lat, me?.lng]);

  return (
    <div
      ref={box}
      style={{ height }}
      // isolate keeps Leaflet's high z-index layers below pop-ups and menus of the app.
      className="isolate w-full overflow-hidden rounded-xl border border-slate-200"
    />
  );
}
