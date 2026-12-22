// Hunting helpers: point-blank range, ethical range limits, and lead for a
// moving target.

import { solve } from './solver.js';
import { YD, IN, MPH } from './units.js';

const NO_WIND = { windMph: 0, spinDrift: false, coriolis: false };

/** Heights (in) of the bullet against the line of sight, every yard to maxYd. */
function heights(gun, load, env, zeroYd, maxYd) {
  const ranges = [];
  for (let y = 1; y <= maxYd; y++) ranges.push(y * YD);
  const res = solve(gun, { ...load, zeroRange: zeroYd }, env, NO_WIND, ranges);
  return res.rows.map((r) => r.dropM / IN);
}

/** Range window (yd) where the bullet stays within ±r of the line of sight. */
function window(h, r) {
  let near = null;
  for (let i = 0; i < h.length; i++) {
    const inside = Math.abs(h[i]) <= r + 1e-9;
    if (near === null) {
      if (inside) near = i + 1;
    } else if (!inside) {
      return { near, far: i, peak: peakOf(h) };
    }
  }
  return { near, far: near === null ? null : h.length, peak: peakOf(h) };
}

function peakOf(h) {
  let best = 0;
  for (let i = 1; i < h.length; i++) if (h[i] > h[best]) best = i;
  return { yd: best + 1, inches: h[best] };
}

/**
 * Where the bullet crosses the line of sight with a zero at zeroYd: it rises
 * through it once close in and comes back down through it farther out. One
 * of the two is zeroYd itself. Returns { near, far, peak } in yards (far is
 * null past maxYd), peak = highest point { yd, inches }.
 */
export function zeroCrossings(gun, load, env, zeroYd, maxYd = 800) {
  const h = heights(gun, load, env, zeroYd, maxYd);
  const xs = [];
  for (let i = 1; i < h.length; i++) {
    if (h[i - 1] < 0 !== h[i] < 0) xs.push(i + h[i - 1] / (h[i - 1] - h[i]));
  }
  const peak = peakOf(h);
  return { near: xs[0] ?? null, far: xs[1] ?? null, peak: peak.inches > 0 ? peak : null };
}

/**
 * Maximum point-blank range for a vital zone diameter (inches): the zero
 * that makes the trajectory peak exactly at +r, and how far it stays
 * within ±r. Also the window for the load's current zero.
 */
export function pointBlank(gun, load, env, vitalIn, maxYd = 700) {
  const r = vitalIn / 2;
  const current = window(heights(gun, load, env, Number(load.zeroRange) || Number(gun.zeroRange) || 100, maxYd), r);
  // The best zero is the load's own, so drop a borrowed bore angle (a load
  // shot on another load's zero) for the search.
  const own = { ...load, boreAngleRad: undefined };
  let lo = 25;
  let hi = 600;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    const peak = peakOf(heights(gun, own, env, mid, Math.min(maxYd, Math.round(mid) + 50))).inches;
    if (peak > r) hi = mid;
    else lo = mid;
  }
  const zeroYd = Math.round(lo);
  const best = window(heights(gun, own, env, zeroYd, maxYd), r);
  return { current, best: { ...best, zeroYd, heightAt100: heights(gun, own, env, zeroYd, 100)[99] } };
}

/**
 * Farthest range (yd) at which the load still meets its minimum velocity
 * and energy, or null when it meets them past maxYd (or no minimums set).
 */
export function ethicalRange(gun, load, env, maxYd = 1500) {
  const minV = Number(load.minVelocity) || 0;
  const minE = Number(load.minEnergy) || 0;
  if (!minV && !minE) return null;
  const ranges = [];
  for (let y = 5; y <= maxYd; y += 5) ranges.push(y * YD);
  const rows = solve(gun, load, env, NO_WIND, ranges).rows;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if ((minV && r.velocityFps < minV) || (minE && r.energyFtLb < minE)) {
      return { yd: i === 0 ? 0 : i * 5, limitedBy: minV && r.velocityFps < minV ? 'velocity' : 'energy' };
    }
  }
  return null;
}

/**
 * Lead for a target crossing at speedMph (+ = moving right): the angle to
 * aim ahead of it (+ = aim right), from the time of flight.
 */
export function leadRad(speedMph, timeOfFlight, rangeM) {
  if (!(rangeM > 0) || !speedMph) return 0;
  return Math.atan2(speedMph * MPH * timeOfFlight, rangeM);
}
