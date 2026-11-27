import type { LocationFix } from '../models/types';

export const DEFAULT_FALLBACK_LOCATION: LocationFix = {
  latitude: 37.774929,
  longitude: -122.419416,
  accuracyMeters: null,
  address: 'San Francisco, CA (GPS preview center — grant location access for live fix)',
  timestampMs: Date.now(),
  isFallback: true,
  permissionState: 'prompt',
};

export async function reverseGeocodeCoordinates(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `/api/maps/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
    );
    if (res.status === 429) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      return '';
    }
    if (!res.ok) return '';
    const data = (await res.json()) as { address?: string };
    return data.address || '';
  } catch {
    return '';
  }
}

export function requestCurrentLocation(): Promise<LocationFix> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      resolve({
        ...DEFAULT_FALLBACK_LOCATION,
        timestampMs: Date.now(),
        permissionState: 'unavailable',
        errorMessage: 'Geolocation is not supported on this device or browser.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const address = await reverseGeocodeCoordinates(lat, lng);
        resolve({
          latitude: lat,
          longitude: lng,
          accuracyMeters: Math.round(pos.coords.accuracy),
          address: address || `GPS Fix (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          timestampMs: pos.timestamp || Date.now(),
          isFallback: false,
          permissionState: 'granted',
        });
      },
      (err) => {
        const state = err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable';
        const msg =
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enable GPS access in browser settings for live coordinates.'
            : err.code === err.TIMEOUT
              ? 'GPS signal timed out. Move to an open area or retry.'
              : 'Location unavailable on this device.';
        resolve({
          ...DEFAULT_FALLBACK_LOCATION,
          timestampMs: Date.now(),
          permissionState: state,
          errorMessage: msg,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 15000,
      }
    );
  });
}
