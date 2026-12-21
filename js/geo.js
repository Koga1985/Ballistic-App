// Map ranging: distance and direction between two points on the WGS84
// ellipsoid, and the up/down angle from terrain heights.

const A = 6378137; // WGS84 semi-major axis, m
const E2 = 0.00669437999014; // first eccentricity squared
const rad = (d) => (d * Math.PI) / 180;

/**
 * Horizontal distance (m) and true bearing (deg) from a to b ({ lat, lon }).
 * Uses the ellipsoid's radii of curvature at the midpoint: millimetre
 * accurate over rifle distances.
 */
export function distanceBearing(a, b) {
  const phi = rad((a.lat + b.lat) / 2);
  const s = Math.sin(phi);
  const w = Math.sqrt(1 - E2 * s * s);
  const M = (A * (1 - E2)) / (w * w * w); // meridian
  const N = A / w; // prime vertical
  let dLon = b.lon - a.lon;
  if (dLon > 180) dLon -= 360;
  if (dLon < -180) dLon += 360;
  const north = rad(b.lat - a.lat) * M;
  const east = rad(dLon) * N * Math.cos(phi);
  const distanceM = Math.hypot(north, east);
  const bearingDeg = ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
  return { distanceM, bearingDeg };
}

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compassPoint = (deg) => POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

/**
 * Line-of-sight range and up/down angle from the horizontal distance and
 * the two ground heights (the shooter's eye a little above the ground).
 */
export function slant(horizontalM, shooterElevM, targetElevM, eyeHeightM = 1) {
  if (!Number.isFinite(shooterElevM) || !Number.isFinite(targetElevM)) return { rangeM: horizontalM, angleDeg: null, riseM: null };
  const rise = targetElevM - (shooterElevM + eyeHeightM);
  return { rangeM: Math.hypot(horizontalM, rise), angleDeg: (Math.atan2(rise, horizontalM) * 180) / Math.PI, riseM: rise };
}

/** Ground heights (m) for points from Open-Meteo's elevation service (90 m terrain model). */
export async function fetchElevations(points, fetchImpl = fetch) {
  const url = new URL('https://api.open-meteo.com/v1/elevation');
  url.searchParams.set('latitude', points.map((p) => p.lat.toFixed(5)).join(','));
  url.searchParams.set('longitude', points.map((p) => p.lon.toFixed(5)).join(','));
  const res = await fetchImpl(url.toString());
  if (!res.ok) throw new Error(`Elevation service error (${res.status}).`);
  const data = await res.json();
  if (!Array.isArray(data.elevation) || data.elevation.length !== points.length) throw new Error('Elevation service gave no heights.');
  return data.elevation.map(Number);
}
