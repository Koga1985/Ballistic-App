// Unit conversions. The solver works in SI internally; profiles are stored
// in the units shooters in the US usually read off a box or a scope
// (inches, grains, fps, yards, °F, inHg, mph).

export const IN = 0.0254; // m
export const FT = 0.3048; // m
export const YD = 0.9144; // m
export const GRAIN = 0.00006479891; // kg
export const MPH = 0.44704; // m/s

export const fToK = (f) => ((f - 32) * 5) / 9 + 273.15;
export const fToC = (f) => ((f - 32) * 5) / 9;
export const cToF = (c) => (c * 9) / 5 + 32;
export const hPaToInHg = (h) => h / 33.8639;
export const inHgToHPa = (i) => i * 33.8639;

// Angles. 1 MOA = 1/60 degree; 1 MIL = 1/1000 radian.
export const radToMoa = (r) => (r * 180 * 60) / Math.PI;
export const radToMil = (r) => r * 1000;
export const moaToRad = (m) => (m * Math.PI) / (180 * 60);
export const milToRad = (m) => m / 1000;

export function radTo(units, r) {
  return units === 'MIL' ? radToMil(r) : radToMoa(r);
}
export function toRad(units, v) {
  return units === 'MIL' ? milToRad(v) : moaToRad(v);
}

// Range in the user's chosen unit <-> metres.
export const rangeToM = (v, unit) => (unit === 'm' ? v : v * YD);
export const mToRange = (m, unit) => (unit === 'm' ? m : m / YD);

// Muzzle energy in ft-lb from grains and fps.
export const energyFtLb = (grains, fps) => (grains * fps * fps) / 450436;
