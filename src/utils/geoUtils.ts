/**
 * Converts an ISO 3166-1 alpha-2 country code (e.g., "IN", "US") into its flag emoji.
 */
export function countryCodeToFlag(countryCode: string): string {
  const code = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '🌐';
  const offset = 127397;
  return String.fromCodePoint(
    code.charCodeAt(0) + offset,
    code.charCodeAt(1) + offset
  );
}

/**
 * Calculates great-circle distance between two coordinates using the Haversine formula (in km).
 */
export function calculateGreatCircleDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth mean radius in km

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface FlightEstimate {
  distanceKm: number;
  distanceMiles: number;
  estimatedHours: number;
  formattedDuration: string;
}

/**
 * Estimates non-stop commercial jet flight time from great-circle distance.
 * Assumes ~850 km/h cruise speed plus 35 minutes for taxi, climb, and approach.
 */
export function estimateDirectFlight(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): FlightEstimate {
  const distanceKm = calculateGreatCircleDistanceKm(lat1, lon1, lat2, lon2);
  const distanceMiles = Math.round(distanceKm * 0.621371);

  if (distanceKm < 20) {
    return {
      distanceKm,
      distanceMiles,
      estimatedHours: 0,
      formattedDuration: 'Same metro area',
    };
  }

  const totalHours = distanceKm / 850 + 0.58;
  const hours = Math.floor(totalHours);
  const minutes = Math.round((totalHours - hours) * 60);

  return {
    distanceKm,
    distanceMiles,
    estimatedHours: Number(totalHours.toFixed(1)),
    formattedDuration: `${hours}h ${minutes.toString().padStart(2, '0')}m`,
  };
}