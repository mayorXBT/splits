import type { TrackPoint } from "./types";

const EARTH_RADIUS_M = 6371008.8;

export function haversineDistanceM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const rLat1 = toRad(lat1);
  const rLat2 = toRad(lat2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

interface KnownCity {
  name: string;
  lat: number;
  lon: number;
  radiusKm: number;
}

const KNOWN_RACE_CITIES: KnownCity[] = [
  { name: "Boston, MA", lat: 42.3493, lon: -71.0785, radiusKm: 55 },
  { name: "New York, NY", lat: 40.7128, lon: -74.006, radiusKm: 45 },
  { name: "Chicago, IL", lat: 41.8781, lon: -87.6298, radiusKm: 45 },
  { name: "Berlin, Germany", lat: 52.52, lon: 13.405, radiusKm: 40 },
  { name: "London, UK", lat: 51.5074, lon: -0.1278, radiusKm: 45 },
  { name: "Tokyo, Japan", lat: 35.6762, lon: 139.6503, radiusKm: 45 },
  { name: "Sydney, Australia", lat: -33.8688, lon: 151.2093, radiusKm: 45 },
  { name: "Paris, France", lat: 48.8566, lon: 2.3522, radiusKm: 40 },
  { name: "Amsterdam, Netherlands", lat: 52.3676, lon: 4.9041, radiusKm: 35 },
  { name: "Rotterdam, Netherlands", lat: 51.9244, lon: 4.4777, radiusKm: 30 },
  { name: "Valencia, Spain", lat: 39.4699, lon: -0.3763, radiusKm: 35 },
  { name: "Barcelona, Spain", lat: 41.3874, lon: 2.1686, radiusKm: 35 },
  { name: "Madrid, Spain", lat: 40.4168, lon: -3.7038, radiusKm: 35 },
  { name: "Rome, Italy", lat: 41.9028, lon: 12.4964, radiusKm: 35 },
  { name: "Milan, Italy", lat: 45.4642, lon: 9.19, radiusKm: 35 },
  { name: "Copenhagen, Denmark", lat: 55.6761, lon: 12.5683, radiusKm: 35 },
  { name: "Stockholm, Sweden", lat: 59.3293, lon: 18.0686, radiusKm: 35 },
  { name: "Dublin, Ireland", lat: 53.3498, lon: -6.2603, radiusKm: 35 },
  { name: "Edinburgh, UK", lat: 55.9533, lon: -3.1883, radiusKm: 35 },
  { name: "Manchester, UK", lat: 53.4808, lon: -2.2426, radiusKm: 35 },
  { name: "Toronto, Canada", lat: 43.6532, lon: -79.3832, radiusKm: 40 },
  { name: "Vancouver, Canada", lat: 49.2827, lon: -123.1207, radiusKm: 40 },
  { name: "Montreal, Canada", lat: 45.5017, lon: -73.5673, radiusKm: 40 },
  { name: "San Francisco, CA", lat: 37.7749, lon: -122.4194, radiusKm: 40 },
  { name: "Los Angeles, CA", lat: 34.0522, lon: -118.2437, radiusKm: 50 },
  { name: "Seattle, WA", lat: 47.6062, lon: -122.3321, radiusKm: 40 },
  { name: "Portland, OR", lat: 45.5152, lon: -122.6784, radiusKm: 40 },
  { name: "Austin, TX", lat: 30.2672, lon: -97.7431, radiusKm: 40 },
  { name: "Houston, TX", lat: 29.7604, lon: -95.3698, radiusKm: 45 },
  { name: "Philadelphia, PA", lat: 39.9526, lon: -75.1652, radiusKm: 40 },
  { name: "Washington, DC", lat: 38.9072, lon: -77.0369, radiusKm: 40 },
  { name: "Miami, FL", lat: 25.7617, lon: -80.1918, radiusKm: 40 },
  { name: "Atlanta, GA", lat: 33.749, lon: -84.388, radiusKm: 40 },
  { name: "Denver, CO", lat: 39.7392, lon: -104.9903, radiusKm: 40 },
  { name: "Minneapolis, MN", lat: 44.9778, lon: -93.265, radiusKm: 40 },
  { name: "San Diego, CA", lat: 32.7157, lon: -117.1611, radiusKm: 40 },
  { name: "Honolulu, HI", lat: 21.3069, lon: -157.8583, radiusKm: 35 },
  { name: "Cape Town, South Africa", lat: -33.9249, lon: 18.4241, radiusKm: 40 },
  { name: "Lagos, Nigeria", lat: 6.5244, lon: 3.3792, radiusKm: 45 },
  { name: "Nairobi, Kenya", lat: -1.2921, lon: 36.8219, radiusKm: 40 },
  { name: "Singapore", lat: 1.3521, lon: 103.8198, radiusKm: 35 },
  { name: "Hong Kong", lat: 22.3193, lon: 114.1694, radiusKm: 35 },
  { name: "Seoul, South Korea", lat: 37.5665, lon: 126.978, radiusKm: 40 },
  { name: "Melbourne, Australia", lat: -37.8136, lon: 144.9631, radiusKm: 45 },
  { name: "Mexico City, Mexico", lat: 19.4326, lon: -99.1332, radiusKm: 45 },
  { name: "Buenos Aires, Argentina", lat: -34.6037, lon: -58.3816, radiusKm: 45 },
  { name: "Sao Paulo, Brazil", lat: -23.5505, lon: -46.6333, radiusKm: 45 },
  { name: "Dubai, UAE", lat: 25.2048, lon: 55.2708, radiusKm: 45 },
  { name: "Athens, Greece", lat: 37.9838, lon: 23.7275, radiusKm: 45 },
  { name: "Vienna, Austria", lat: 48.2082, lon: 16.3738, radiusKm: 35 },
  { name: "Prague, Czechia", lat: 50.0755, lon: 14.4378, radiusKm: 35 },
  { name: "Munich, Germany", lat: 48.1351, lon: 11.582, radiusKm: 35 },
  { name: "Frankfurt, Germany", lat: 50.1109, lon: 8.6821, radiusKm: 35 },
  { name: "Hamburg, Germany", lat: 53.5511, lon: 9.9937, radiusKm: 35 },
  { name: "Zurich, Switzerland", lat: 47.3769, lon: 8.5417, radiusKm: 35 },
  { name: "Lisbon, Portugal", lat: 38.7223, lon: -9.1393, radiusKm: 35 },
];

export function detectLocationFromPoints(points: TrackPoint[]): string | null {
  const firstGps = points.find(
    (p) =>
      p.lat !== null &&
      p.lon !== null &&
      Number.isFinite(p.lat) &&
      Number.isFinite(p.lon) &&
      (p.lat !== 0 || p.lon !== 0),
  );
  if (!firstGps || firstGps.lat === null || firstGps.lon === null) {
    return null;
  }

  let best: { name: string; distKm: number } | null = null;
  for (const city of KNOWN_RACE_CITIES) {
    const distKm = haversineDistanceM(firstGps.lat, firstGps.lon, city.lat, city.lon) / 1000;
    if (distKm <= city.radiusKm && (!best || distKm < best.distKm)) {
      best = { name: city.name, distKm };
    }
  }
  if (best) return best.name;

  const latDir = firstGps.lat >= 0 ? "N" : "S";
  const lonDir = firstGps.lon >= 0 ? "E" : "W";
  return `${Math.abs(firstGps.lat).toFixed(2)}°${latDir}, ${Math.abs(firstGps.lon).toFixed(2)}°${lonDir}`;
}

export interface NormalizedCoursePoint {
  x: number;
  y: number;
}

/**
 * Projects GPS coordinates into a normalized [0..width] x [0..height] box
 * preserving aspect ratio via equirectangular projection around the mean latitude,
 * and downsamples to at most `maxPoints` vertices for crisp SVG rendering.
 */
export function buildCourseSvgPath(
  points: TrackPoint[],
  width: number,
  height: number,
  padding = 8,
  maxPoints = 220,
): { pathD: string; start: NormalizedCoursePoint; end: NormalizedCoursePoint } | null {
  const gps = points.filter(
    (p): p is TrackPoint & { lat: number; lon: number } =>
      p.lat !== null &&
      p.lon !== null &&
      Number.isFinite(p.lat) &&
      Number.isFinite(p.lon) &&
      (p.lat !== 0 || p.lon !== 0),
  );
  if (gps.length < 2) return null;

  // Downsample uniformly while always preserving first and last point
  const sampled: Array<{ lat: number; lon: number }> = [];
  if (gps.length <= maxPoints) {
    for (const p of gps) sampled.push({ lat: p.lat, lon: p.lon });
  } else {
    const step = (gps.length - 1) / (maxPoints - 1);
    for (let i = 0; i < maxPoints; i++) {
      const idx = Math.min(gps.length - 1, Math.round(i * step));
      sampled.push({ lat: gps[idx].lat, lon: gps[idx].lon });
    }
  }

  let meanLat = 0;
  for (const p of sampled) meanLat += p.lat;
  meanLat /= sampled.length;
  const cosLat = Math.max(0.1, Math.cos((meanLat * Math.PI) / 180));

  const projected = sampled.map((p) => ({
    x: p.lon * cosLat,
    y: -p.lat, // north is up
  }));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of projected) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const spanX = Math.max(1e-9, maxX - minX);
  const spanY = Math.max(1e-9, maxY - minY);
  const innerW = Math.max(1, width - padding * 2);
  const innerH = Math.max(1, height - padding * 2);
  const scale = Math.min(innerW / spanX, innerH / spanY);

  const offsetX = padding + (innerW - spanX * scale) / 2;
  const offsetY = padding + (innerH - spanY * scale) / 2;

  const coords: NormalizedCoursePoint[] = projected.map((p) => ({
    x: Number((offsetX + (p.x - minX) * scale).toFixed(2)),
    y: Number((offsetY + (p.y - minY) * scale).toFixed(2)),
  }));

  const pathD = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x} ${c.y}`)
    .join(" ");

  return {
    pathD,
    start: coords[0],
    end: coords[coords.length - 1],
  };
}
