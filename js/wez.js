// Hit probability (a "weapon employment zone" estimate): how likely the
// first round lands on a target, given the size of the target and how far
// off each input can be. Errors are treated as independent and normally
// distributed (1 sigma per input), aimed at the target's center.

/** Error function (Abramowitz & Stegun 7.1.26, |error| < 1.5e-7). */
export function erf(x) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

/** Chance a normal error with sigma (same units as size) stays within ±size/2. */
export function pWithin(size, sigma) {
  if (!(sigma > 0)) return size > 0 ? 1 : 0;
  return erf(size / (2 * Math.SQRT2 * sigma));
}

/**
 * Error budget at one range. All angles in radians.
 *  precisionRad  rifle + shooter, 1 sigma per axis
 *  windSigmaMph  how far off a wind call can be, 1 sigma
 *  windPerMphRad wind drift per mph (crosswind) at this range
 *  mvSdFps       muzzle velocity SD
 *  elevPerFpsRad elevation change per fps of muzzle velocity
 *  rangeSigmaM   range error, 1 sigma
 *  elevPerMRad   elevation change per metre of range
 * Returns { sigmaH, sigmaV, parts: { name: [h, v] } }.
 */
export function errorBudget(p) {
  const parts = {
    precision: [p.precisionRad || 0, p.precisionRad || 0],
    wind: [(p.windSigmaMph || 0) * (p.windPerMphRad || 0), 0],
    velocity: [0, (p.mvSdFps || 0) * Math.abs(p.elevPerFpsRad || 0)],
    range: [0, (p.rangeSigmaM || 0) * Math.abs(p.elevPerMRad || 0)],
  };
  const sum = (i) => Math.sqrt(Object.values(parts).reduce((a, v) => a + v[i] ** 2, 0));
  return { sigmaH: sum(0), sigmaV: sum(1), parts };
}

/**
 * Hit probability for a target widthM x heightM at rangeM with an error
 * budget. Returns { p, pH, pV, worst } where worst names the input that
 * costs the most (the one whose removal raises p the most).
 */
export function hitProbability(widthM, heightM, rangeM, budget) {
  const w = Math.atan2(widthM, rangeM);
  const h = Math.atan2(heightM, rangeM);
  const pOf = (parts) => {
    const sh = Math.sqrt(Object.values(parts).reduce((a, v) => a + v[0] ** 2, 0));
    const sv = Math.sqrt(Object.values(parts).reduce((a, v) => a + v[1] ** 2, 0));
    return { pH: pWithin(w, sh), pV: pWithin(h, sv) };
  };
  const { pH, pV } = pOf(budget.parts);
  const p = pH * pV;
  let worst = null;
  let gain = 0;
  for (const k of Object.keys(budget.parts)) {
    const rest = { ...budget.parts, [k]: [0, 0] };
    const q = pOf(rest);
    const g = q.pH * q.pV - p;
    if (g > gain + 1e-9) {
      gain = g;
      worst = k;
    }
  }
  return { p, pH, pV, worst, worstGain: gain };
}
