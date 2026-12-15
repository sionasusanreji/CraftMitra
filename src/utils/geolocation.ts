import { INDIAN_CITY_COORDS } from '../data/seedData';

export interface UserLocation {
  city: string;
  lat: number;
  lng: number;
  isGpsActive: boolean;
}

export const DEFAULT_USER_LOCATION: UserLocation = {
  city: 'Bengaluru',
  lat: 12.9716,
  lng: 77.5946,
  isGpsActive: false,
};

/**
 * Computes great-circle Haversine distance in kilometers (rounded to 1 decimal place).
 */
export function getDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatDistanceKm(
  km: number,
  formatAway?: (distance: string) => string,
): string {
  const formatted =
    km < 100 ? km.toFixed(1) : Math.round(km).toLocaleString('en-IN');
  if (formatAway) {
    return formatAway(formatted);
  }
  return `${formatted} km away`;
}

export function locationFromCity(cityKey: string): UserLocation {
  const coords = INDIAN_CITY_COORDS[cityKey] ?? INDIAN_CITY_COORDS.Bengaluru;
  const resolvedCity = INDIAN_CITY_COORDS[cityKey] ? cityKey : 'Bengaluru';
  return {
    city: resolvedCity,
    lat: coords.lat,
    lng: coords.lng,
    isGpsActive: false,
  };
}

/**
 * Requests live browser coordinates via navigator.geolocation with an 8s timeout,
 * falling back gracefully to the active city if GPS is unavailable or declined.
 */
export function requestUserLocation(
  fallbackLocation: UserLocation,
): Promise<{
  location: UserLocation;
  notice: string | null;
  noticeKey?: string;
  noticeParams?: Record<string, string>;
}> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        location: { ...fallbackLocation, isGpsActive: false },
        notice: `Browser GPS unavailable — showing distances from ${fallbackLocation.city}.`,
        noticeKey: 'directory.gpsNoticeUnavailable',
        noticeParams: { city: fallbackLocation.city },
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          location: {
            city: 'Live GPS',
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            isGpsActive: true,
          },
          notice: null,
        });
      },
      (err) => {
        const reason =
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission declined'
            : err.code === err.TIMEOUT
              ? 'GPS request timed out'
              : 'GPS signal unavailable';
        resolve({
          location: { ...fallbackLocation, isGpsActive: false },
          notice: `${reason} — showing distances from ${fallbackLocation.city}.`,
          noticeKey:
            err.code === err.PERMISSION_DENIED
              ? 'directory.gpsNoticeDenied'
              : 'directory.gpsNoticeUnavailable',
          noticeParams: { city: fallbackLocation.city },
        });
      },
      { timeout: 8000, enableHighAccuracy: false, maximumAge: 60000 },
    );
  });
}

export const ARTISAN_CITY_OPTIONS: string[] = [
  'Bengaluru',
  'Jaipur',
  'Kutch',
  'Varanasi',
  'Mysuru',
  'Kolkata',
  'Bhuj',
  'Channapatna',
  'Kochi',
  'Kondagaon',
  'Madhubani',
  'Puri',
];

export function matchesArtisanCity(
  artisan: { id: string; city: string; workshopName: string },
  selectedCity: string,
): boolean {
  if (!selectedCity || selectedCity === 'All') return true;
  const target = selectedCity.trim().toLowerCase();
  const artisanCity = artisan.city.trim().toLowerCase();
  if (artisanCity === target) return true;
  // Map Bhuj/Ajrakhpur cluster cleanly under the Kutch craft hub option
  if (
    target === 'kutch' &&
    (artisanCity === 'bhuj' ||
      artisan.id.toLowerCase().includes('kutch') ||
      artisan.workshopName.toLowerCase().includes('ajrakh'))
  ) {
    return true;
  }
  return false;
}

export function getArtisanRating(artisan: {
  yearsExperience: number;
  verifiedDirect?: boolean;
}): number {
  const base = 4.55 + Math.min(0.35, artisan.yearsExperience * 0.011);
  const verifiedBonus = artisan.verifiedDirect ? 0.05 : 0;
  return Math.round(Math.min(5.0, base + verifiedBonus) * 10) / 10;
}

export function parsePriceINR(price: number | string): number {
  if (typeof price === 'number') {
    return Number.isFinite(price) ? price : 0;
  }
  const numeric = Number(String(price).replace(/[^0-9.]/g, ''));
  return Number.isFinite(numeric) ? numeric : 0;
}

