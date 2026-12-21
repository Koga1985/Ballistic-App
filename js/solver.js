// Point-mass trajectory solver.
//
// Frame: x along the line of sight (downrange), y perpendicular to it (up),
// z to the right. The bullet leaves the bore sightHeight below the line of
// sight. For an uphill or downhill shot gravity is tilted in this frame, so
// the answers come out directly as holds relative to the line of sight.

import { TABLES, cdAt } from './dragtables.js';
import { airProperties, STANDARD } from './atmosphere.js';
import { IN, MPH, FT, energyFtLb, toRad } from './units.js';

// Number from a form value; blank / missing is NaN, not 0.
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

const G = 9.80665;
const EARTH_OMEGA = 7.292115e-5; // rad/s
const BC_TO_SI = 0.45359237 / (IN * IN); // lb/in^2 -> kg/m^2

/** Muzzle velocity (fps) at a powder temperature, from the load's sensitivity. */
export function muzzleVelocityFps(load, tempF) {
  const sens = Number(load.mvTempSensitivity) || 0; // fps per °F
  const ref = num(load.mvTempF);
  if (!sens || !Number.isFinite(ref) || !Number.isFinite(tempF)) return Number(load.muzzleVelocity);
  return Number(load.muzzleVelocity) + sens * (tempF - ref);
}

/**
 * Miller stability factor. Needs bullet length; returns null without it.
 * twist and length in inches, diameter inches, weight grains, mv fps.
 */
export function millerStability({ weight, diameter, length, twist, mvFps, tempF, pressureInHg }) {
  if (!(length > 0 && diameter > 0 && twist > 0 && weight > 0)) return null;
  const t = Math.abs(twist) / diameter;
  const l = length / diameter;
  const sg = (30 * weight) / (t * t * Math.pow(diameter, 3) * l * (1 + l * l));
  const fv = Math.pow((mvFps || 2800) / 2800, 1 / 3);
  const ft = (tempF + 460) / (59 + 460);
  const fp = 29.92 / pressureInHg;
  return sg * fv * ft * fp;
}

/**
 * Integrate one trajectory.
 * @param p.mv           muzzle velocity, m/s
 * @param p.bc           ballistic coefficient (lb/in^2) for p.dragModel
 * @param p.dragModel    'G1' | 'G7'
 * @param p.sightHeight  metres
 * @param p.boreAngle    radians, bore relative to line of sight
 * @param p.air          { density, speedOfSound }
 * @param p.lookAngle    radians (+ uphill)
 * @param p.wind         { x, z } air velocity in the LOS frame, m/s
 * @param p.windZones    optional [{ untilM, x, z }] ascending: wind that
 *                       changes along the way (the last zone runs on)
 * @param p.coriolis     null or { lat, az } in radians
 * @param p.ranges       ascending distances (m) to record
 * @returns array of { range, y, z, v, t, mach } (one per recorded range,
 *   fewer if the bullet stopped first)
 */
export function integrate(p) {
  const table = TABLES[p.dragModel] || TABLES.G7;
  const k0 = (p.air.density * Math.PI) / (8 * p.bc * BC_TO_SI);
  const c = p.air.speedOfSound;
  const gx = -G * Math.sin(p.lookAngle || 0);
  const gy = -G * Math.cos(p.lookAngle || 0);
  const zones = p.windZones?.length ? p.windZones : null;
  const windAt = (x) => {
    if (!zones) return p.wind || { x: 0, z: 0 };
    for (const zn of zones) if (x < zn.untilM) return zn;
    return zones[zones.length - 1];
  };

  let ox = 0;
  let oy = 0;
  let oz = 0;
  if (p.coriolis) {
    const { lat, az } = p.coriolis;
    ox = EARTH_OMEGA * Math.cos(lat) * Math.cos(az);
    oy = EARTH_OMEGA * Math.sin(lat);
    oz = -EARTH_OMEGA * Math.cos(lat) * Math.sin(az);
  }

  // state: [x, y, z, vx, vy, vz]
  const deriv = (s) => {
    const w = windAt(s[0]);
    const rx = s[3] - (w.x || 0);
    const ry = s[4];
    const rz = s[5] - (w.z || 0);
    const speed = Math.hypot(rx, ry, rz);
    const k = k0 * cdAt(table, speed / c) * speed;
    let ax = -k * rx + gx;
    let ay = -k * ry + gy;
    let az = -k * rz;
    if (p.coriolis) {
      // a = -2 Ω × v
      ax += -2 * (oy * s[5] - oz * s[4]);
      ay += -2 * (oz * s[3] - ox * s[5]);
      az += -2 * (ox * s[4] - oy * s[3]);
    }
    return [s[3], s[4], s[5], ax, ay, az];
  };

  let s = [0, -p.sightHeight, 0, p.mv * Math.cos(p.boreAngle), p.mv * Math.sin(p.boreAngle), 0];
  let t = 0;
  const out = [];
  const ranges = p.ranges;
  let idx = 0;
  const maxRange = ranges[ranges.length - 1];
  // Step size: ~0.5 ms is well below the error that matters at rifle ranges.
  const dt = p.dt || 0.0005;

  // A range of 0 is the muzzle.
  while (idx < ranges.length && ranges[idx] <= 0) {
    out.push({ range: 0, y: s[1], z: 0, v: p.mv, t: 0, mach: p.mv / c });
    idx++;
  }

  while (idx < ranges.length && t < 15) {
    const k1 = deriv(s);
    const s2 = s.map((v, i) => v + (dt / 2) * k1[i]);
    const k2 = deriv(s2);
    const s3 = s.map((v, i) => v + (dt / 2) * k2[i]);
    const k3 = deriv(s3);
    const s4 = s.map((v, i) => v + dt * k3[i]);
    const k4 = deriv(s4);
    const n = s.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    const tn = t + dt;

    while (idx < ranges.length && n[0] >= ranges[idx]) {
      const r = ranges[idx];
      const f = (r - s[0]) / (n[0] - s[0]);
      const lerp = (a, b) => a + (b - a) * f;
      const v = Math.hypot(lerp(s[3], n[3]), lerp(s[4], n[4]), lerp(s[5], n[5]));
      out.push({ range: r, y: lerp(s[1], n[1]), z: lerp(s[2], n[2]), v, t: lerp(t, tn), mach: v / c });
      idx++;
    }
    s = n;
    t = tn;
    if (s[3] <= 1 || s[0] > maxRange + 1) break;
  }
  return out;
}

/** Bore angle that puts the bullet on the line of sight at the zero range. */
export function solveBoreAngle({ mv, bc, dragModel, sightHeight, zeroRange, air }) {
  let angle = Math.atan(sightHeight / zeroRange);
  for (let i = 0; i < 30; i++) {
    const [pt] = integrate({ mv, bc, dragModel, sightHeight, boreAngle: angle, air, ranges: [zeroRange] });
    if (!pt) throw new Error('The bullet does not reach the zero range.');
    const err = pt.y / zeroRange;
    angle -= err;
    if (Math.abs(pt.y) < 1e-5) break;
  }
  return angle;
}

/**
 * Wind from a direction relative to the shooter: 0° = 12 o'clock (head-on,
 * blowing at you), 90° = 3 o'clock (from the right). Returns air velocity
 * in the LOS frame.
 */
export function windVector(speedMph, fromDeg) {
  const v = (speedMph || 0) * MPH;
  const a = ((fromDeg || 0) * Math.PI) / 180;
  return { x: -v * Math.cos(a), z: -v * Math.sin(a) };
}

/**
 * Full firing solution for a gun + load in given conditions.
 *
 * @param gun   { sightHeight (in), zeroRange (yd), twist (in/turn), twistDir ('R'|'L') }
 * @param load  { weight (gr), diameter (in), length (in), dragModel, bc,
 *                muzzleVelocity (fps), mvTempF, mvTempSensitivity, zeroRange? (yd),
 *                zeroTempF?, zeroPressureInHg? }
 * @param env   { tempF, pressureInHg, humidity, latitude? (deg) }
 * @param shot  { lookAngleDeg, windMph, windFromDeg, azimuthDeg?,
 *                spinDrift (bool), coriolis (bool),
 *                windBracketsMph?: number[] — extra wind speeds, same
 *                direction, returned per row as windBrackets,
 *                windZones?: [{ untilM, mph, fromDeg }] — wind that changes
 *                with distance; replaces windMph / windFromDeg }
 * @param rangesM  distances in metres
 */
export function solve(gun, load, env, shot, rangesM) {
  const sightHeight = Number(gun.sightHeight) * IN;
  const zeroYd = Number(load.zeroRange) || Number(gun.zeroRange) || 100;
  const zeroRange = zeroYd * 0.9144;
  const bc = Number(load.bc);
  const dragModel = load.dragModel === 'G1' ? 'G1' : 'G7';
  if (!(bc > 0)) throw new Error('The load needs a ballistic coefficient.');
  if (!(Number(load.muzzleVelocity) > 0)) throw new Error('The load needs a muzzle velocity.');
  if (!(sightHeight > 0)) throw new Error('The gun needs a sight height.');

  // Zero conditions: what the rifle was zeroed in. Defaults to standard air
  // unless the load records the zero day's temperature and pressure.
  const zeroEnv = {
    tempF: Number.isFinite(num(load.zeroTempF)) ? num(load.zeroTempF) : STANDARD.tempF,
    pressureInHg: num(load.zeroPressureInHg) > 0 ? num(load.zeroPressureInHg) : STANDARD.pressureInHg,
    humidity: STANDARD.humidity,
  };
  const zeroAir = airProperties(zeroEnv);
  const zeroMv = muzzleVelocityFps(load, zeroEnv.tempF) * FT;
  const boreAngle = solveBoreAngle({ mv: zeroMv, bc, dragModel, sightHeight, zeroRange, air: zeroAir });

  const air = airProperties(env);
  const mvFps = muzzleVelocityFps(load, env.tempF);
  const mv = mvFps * FT;
  const look = ((Number(shot.lookAngleDeg) || 0) * Math.PI) / 180;
  const wind = windVector(Number(shot.windMph), Number(shot.windFromDeg));
  const windZones =
    Array.isArray(shot.windZones) && shot.windZones.length
      ? [...shot.windZones]
          .map((zn) => ({ untilM: Number(zn.untilM) || Infinity, ...windVector(Number(zn.mph), Number(zn.fromDeg)) }))
          .sort((a, b) => a.untilM - b.untilM)
      : null;
  let coriolis = null;
  if (shot.coriolis && Number.isFinite(env.latitude) && Number.isFinite(shot.azimuthDeg)) {
    coriolis = { lat: (env.latitude * Math.PI) / 180, az: (shot.azimuthDeg * Math.PI) / 180 };
  }

  const ranges = [...rangesM].sort((a, b) => a - b);
  const pts = integrate({ mv, bc, dragModel, sightHeight, boreAngle, air, lookAngle: look, wind, windZones, coriolis, ranges });

  // Full-value 1 mph crosswind for wind brackets.
  const perMph = integrate({ mv, bc, dragModel, sightHeight, boreAngle, air, lookAngle: look, wind: windVector(10, 90), ranges });

  let sg = null;
  if (shot.spinDrift !== false) {
    sg = millerStability({
      weight: Number(load.weight),
      diameter: Number(load.diameter),
      length: Number(load.length),
      twist: Number(gun.twist),
      mvFps,
      tempF: env.tempF,
      pressureInHg: env.pressureInHg,
    });
  }
  const spinSign = gun.twistDir === 'L' ? -1 : 1;
  const withSpin = (z, t, r) => (sg && r > 0 ? z + spinSign * 1.25 * (sg + 1.2) * Math.pow(t, 1.83) * IN : z); // Litz

  const bracketSpeeds = (shot.windBracketsMph || []).map(Number).filter((x) => Number.isFinite(x) && x >= 0);
  const brackets = bracketSpeeds.map((mph) => ({
    mph,
    pts: integrate({ mv, bc, dragModel, sightHeight, boreAngle, air, lookAngle: look, wind: windVector(mph, Number(shot.windFromDeg)), coriolis, ranges }),
  }));

  const weight = Number(load.weight) || 0;
  const rows = pts.map((pt, i) => {
    const r = pt.range;
    const z = withSpin(pt.z, pt.t, r);
    const vFps = pt.v / FT;
    const w1 = perMph[i];
    return {
      rangeM: r,
      dropM: pt.y,
      windM: z,
      // Correction to dial/hold: + = up / right.
      elevRad: r > 0 ? -Math.atan2(pt.y, r) : 0,
      windRad: r > 0 ? -Math.atan2(z, r) : 0,
      windPerMphRad: r > 0 && w1 ? Math.abs(Math.atan2(w1.z, r)) / 10 : 0,
      windBrackets: brackets.map((b) => {
        const p = b.pts[i];
        return { mph: b.mph, windRad: p && r > 0 ? -Math.atan2(withSpin(p.z, p.t, r), r) : 0 };
      }),
      velocityFps: vFps,
      energyFtLb: energyFtLb(weight, vFps),
      time: pt.t,
      mach: pt.mach,
    };
  });

  return {
    rows,
    air,
    muzzleVelocityFps: mvFps,
    stability: sg,
    boreAngle,
    zeroYd,
    coriolisApplied: !!coriolis,
  };
}

/**
 * True the muzzle velocity: find the MV at which the solver's elevation at
 * rangeM matches what you actually dialed (elevRad, + up). Returns fps at
 * the load's reference temperature, or null if no MV in ±25% fits.
 */
export function trueMuzzleVelocity(gun, load, env, shot, rangeM, elevRad) {
  return trueParameter(gun, load, env, shot, rangeM, elevRad, 'muzzleVelocity', 0.25);
}

/**
 * The BC (in the load's drag model) that makes the calculated elevation at
 * rangeM match elevRad, within +-35% of the current one, or null. Do this
 * after truing MV at mid range: far out, drop depends mostly on BC.
 */
export function trueBallisticCoefficient(gun, load, env, shot, rangeM, elevRad) {
  return trueParameter(gun, load, env, shot, rangeM, elevRad, 'bc', 0.35);
}

// Elevation falls as MV or BC rises, so bisect.
function trueParameter(gun, load, env, shot, rangeM, elevRad, key, spread) {
  const base = Number(load[key]);
  if (!(base > 0)) return null;
  const elevFor = (v) => {
    try {
      return solve(gun, { ...load, [key]: v }, env, { ...shot, windMph: 0 }, [rangeM]).rows[0]?.elevRad;
    } catch {
      return undefined;
    }
  };
  let lo = base * (1 - spread);
  let hi = base * (1 + spread);
  const eLo = elevFor(lo);
  const eHi = elevFor(hi);
  if (eLo === undefined || eHi === undefined) return null;
  if (!(elevRad <= eLo && elevRad >= eHi)) return null;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const e = elevFor(mid);
    if (e === undefined) return null;
    if (e > elevRad) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Turret tracking from a tall-target test: dialed `dialed` (MIL or MOA) and
 * the impacts moved `measuredIn` inches at `distanceYd`. Returns the percent
 * of the dialed amount the turret really moves (100 = true).
 */
export function trackingPercent(units, dialed, measuredIn, distanceYd) {
  const d = Number(dialed);
  const m = Number(measuredIn);
  const yd = Number(distanceYd);
  if (!(d > 0 && m > 0 && yd > 0)) return null;
  const actualRad = Math.atan2(m, yd * 36);
  return (actualRad / toRad(units, d)) * 100;
}

/**
 * Point-of-impact shift for a setup such as a suppressor: impact moves
 * upIn / rightIn inches at 100 yd compared with the zero. Returns rows with
 * the holds corrected (impact moving up means dialing less up).
 */
export function applyZeroShift(rows, shift) {
  const up = Number(shift?.upIn) || 0;
  const right = Number(shift?.rightIn) || 0;
  if (!up && !right) return rows;
  const a = Math.atan2(up, 3600); // 100 yd = 3600 in
  const b = Math.atan2(right, 3600);
  return rows.map((r) =>
    r.rangeM > 0
      ? {
          ...r,
          elevRad: r.elevRad - a,
          windRad: r.windRad - b,
          windBrackets: (r.windBrackets || []).map((w) => ({ ...w, windRad: w.windRad - b })),
        }
      : r,
  );
}

/**
 * Wind zones for a shot at targetM: near (first third), middle and at the
 * target (last third), each { mph, fromDeg }.
 */
export function zonesForRange(zones, targetM) {
  if (!Array.isArray(zones) || zones.length !== 3 || !(targetM > 0)) return null;
  return zones.map((zn, i) => ({ mph: Number(zn.mph) || 0, fromDeg: Number(zn.fromDeg) || 0, untilM: i < 2 ? (targetM * (i + 1)) / 3 : Infinity }));
}
