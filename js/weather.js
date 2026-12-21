// Current conditions for the phone's position, from Open-Meteo (free, no
// API key). Only latitude and longitude leave the phone.

import { hPaToInHg } from './units.js';

export function getPosition(timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('This browser has no location access.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      (err) => reject(new Error(err.code === 1 ? 'Location permission was denied.' : 'Could not get your location.')),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

/**
 * @returns {{tempF, pressureInHg, humidity, windMph, windGustMph,
 *            windFromDeg, elevationFt, latitude, longitude, time}}
 *   pressureInHg is STATION pressure (at the ground where you are).
 */
export async function fetchConditions(latitude, longitude, fetchImpl = fetch) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', latitude.toFixed(4));
  url.searchParams.set('longitude', longitude.toFixed(4));
  url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m');
  url.searchParams.set('temperature_unit', 'fahrenheit');
  url.searchParams.set('wind_speed_unit', 'mph');
  const res = await fetchImpl(url.toString());
  if (!res.ok) throw new Error(`Weather service answered ${res.status}.`);
  const data = await res.json();
  const c = data.current;
  if (!c) throw new Error('The weather service sent no current conditions.');
  return {
    tempF: c.temperature_2m,
    pressureInHg: hPaToInHg(c.surface_pressure),
    humidity: c.relative_humidity_2m,
    windMph: c.wind_speed_10m,
    windGustMph: c.wind_gusts_10m,
    windFromDeg: c.wind_direction_10m,
    elevationFt: typeof data.elevation === 'number' ? data.elevation / 0.3048 : null,
    latitude,
    longitude,
    time: c.time,
  };
}

/**
 * Wind relative to the shooter, from the true direction it blows from and
 * the direction you are shooting (both degrees true). 0 = in your face,
 * 90 = from the right (3 o'clock).
 */
export function relativeWindDeg(windFromTrueDeg, azimuthDeg) {
  return (((windFromTrueDeg - azimuthDeg) % 360) + 360) % 360;
}

export function degToClock(deg) {
  const c = Math.round((((deg % 360) + 360) % 360) / 30);
  return c === 0 ? 12 : c;
}
