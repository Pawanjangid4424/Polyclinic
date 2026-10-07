/**
 * lib/geo.ts - LOCATION HELPERS for the doctor directory.
 *
 * - getMyLocation(): asks the browser for the user's position (the browser shows a permission
 *   pop-up). The position is used only to sort doctors by distance; it is never saved.
 * - directionsUrl() / mapUrl(): Google Maps links (free, no API key needed).
 * - shareClinic(): shares the clinic location with the phone's share sheet, or copies the text
 *   when the browser cannot share.
 */

import type { DirectoryDoctor } from "../api/types";
import { formatDate, formatTime12, todayISO } from "./format";

export interface LatLng {
  lat: number;
  lng: number;
}

/** Clinic position of a doctor (GeoJSON stores [longitude, latitude]), or null if no pin. */
export function clinicLatLng(doctor: Pick<DirectoryDoctor, "location">): LatLng | null {
  const c = doctor.location?.coordinates;
  return c ? { lat: c[1], lng: c[0] } : null;
}

/** Full clinic address in one line, e.g. "Mehta Heart Care Centre, B-12, Malviya Nagar, Jaipur". */
export function clinicLine(doctor: Pick<DirectoryDoctor, "clinicName" | "clinicAddress">): string {
  return [doctor.clinicName, doctor.clinicAddress].filter(Boolean).join(", ");
}

/**
 * Asks the browser for the current position. Rejects with a friendly message if the user says
 * "Block", the device has no GPS/network location, or it takes longer than 10 seconds.
 */
export function getMyLocation(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Your browser cannot share location."));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location permission was blocked. Allow it in the browser, or choose a city."
              : "Could not get your location. Please try again or choose a city."
          )
        ),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 }
    );
  });
}

/** Google Maps directions from the user's current position to the clinic (opens app/website). */
export function directionsUrl(doctor: Pick<DirectoryDoctor, "location" | "clinicName" | "clinicAddress">): string | null {
  const pos = clinicLatLng(doctor);
  const destination = pos ? `${pos.lat},${pos.lng}` : clinicLine(doctor);
  if (!destination) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/** Google Maps link that shows the clinic on the map (used when sharing). */
export function mapUrl(doctor: Pick<DirectoryDoctor, "location" | "clinicName" | "clinicAddress">): string | null {
  const pos = clinicLatLng(doctor);
  const query = pos ? `${pos.lat},${pos.lng}` : clinicLine(doctor);
  if (!query) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/**
 * Shares the clinic: on phones the system share sheet opens (WhatsApp, SMS...); on computers
 * the text is copied to the clipboard. Returns what happened so the caller can show a message.
 */
export async function shareClinic(doctor: DirectoryDoctor): Promise<"shared" | "copied" | "cancelled"> {
  const url = mapUrl(doctor) ?? "";
  const text = `${doctor.user.name} (${doctor.specialty})\n${clinicLine(doctor)}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: doctor.clinicName || doctor.user.name, text, url });
      return "shared";
    } catch (err) {
      // The user closed the share sheet - not an error.
      if ((err as Error).name === "AbortError") return "cancelled";
    }
  }
  await navigator.clipboard.writeText(`${text}\n${url}`);
  return "copied";
}

/** "650 m away" below 1 km, otherwise "2.3 km away". */
export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m away` : `${km.toFixed(1)} km away`;
}

/** "Today, 10:00 AM", "Tomorrow, 9:30 AM" or "Fri, 9 Oct 2026, 9:00 AM". */
export function formatNextSlot(slot: { date: string; startTime: string }): string {
  const today = todayISO();
  const tomorrow = new Date(`${today}T00:00:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowISO = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
  const day = slot.date === today ? "Today" : slot.date === tomorrowISO ? "Tomorrow" : formatDate(slot.date);
  return `${day}, ${formatTime12(slot.startTime)}`;
}
