// Air properties from the conditions where you are shooting.
// Pressure here is always STATION pressure (what a barometer at your spot
// reads), not the sea-level-corrected number on a weather report.

import { fToK } from './units.js';

const RD = 287.058; // J/(kg K), dry air
const RV = 461.495; // J/(kg K), water vapour
const RHO0 = 1.225; // kg/m^3, ICAO sea-level density
const T0 = 288.15; // K
const LAPSE = 0.0065; // K/m

// Saturation vapour pressure in Pa (Tetens), temp in Celsius.
function saturationPa(tc) {
  return 610.78 * Math.pow(10, (7.5 * tc) / (tc + 237.3));
}

/**
 * @param {{tempF:number, pressureInHg:number, humidity:number}} c
 *   humidity in percent (0-100)
 * @returns {{density:number, speedOfSound:number, densityAltitudeFt:number, tempK:number}}
 *   density kg/m^3, speed of sound m/s
 */
export function airProperties({ tempF, pressureInHg, humidity }) {
  const tk = fToK(tempF);
  const tc = tk - 273.15;
  const p = pressureInHg * 3386.389;
  const rh = Math.min(Math.max(humidity ?? 0, 0), 100) / 100;
  const pv = rh * saturationPa(tc);
  const pd = p - pv;
  const density = pd / (RD * tk) + pv / (RV * tk);
  const speedOfSound = Math.sqrt(1.4 * RD * tk);
  return { density, speedOfSound, densityAltitudeFt: densityAltitudeFt(density), tempK: tk };
}

// Altitude in the standard atmosphere with the same air density.
export function densityAltitudeFt(density) {
  const h = (T0 / LAPSE) * (1 - Math.pow(density / RHO0, 1 / 4.2559));
  return h / 0.3048;
}

// Sea-level (altimeter) pressure -> station pressure at an elevation.
export function stationFromSeaLevel(seaLevelInHg, elevationFt) {
  const h = elevationFt * 0.3048;
  return seaLevelInHg * Math.pow(1 - (LAPSE * h) / T0, 5.2559);
}

/** Standard-atmosphere temperature and station pressure at an altitude
 *  (dry air): conditions whose density altitude is exactly that altitude. */
export function standardAt(altitudeFt) {
  return {
    tempF: 59 - 0.0035662 * altitudeFt,
    pressureInHg: stationFromSeaLevel(29.92, altitudeFt),
    humidity: 0,
  };
}

export const STANDARD = { tempF: 59, pressureInHg: 29.92, humidity: 0 };
