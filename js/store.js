// Everything is kept on the phone, in localStorage. Nothing is sent
// anywhere except the GPS position to the weather service when you ask
// for weather. Back up with Settings -> Export.
//
// Shape:
// {
//   version: 1,
//   settings: { rangeUnit, tempUnit, pressureUnit, windUnit, night,
//               card: { from, to, step } },
//   guns: [{ id, name, make, model, caliber, barrelLength, twist, twistDir,
//            sightHeight, zeroRange,
//            optic: { name, turretUnits, clickValue, reticleUnits,
//                     focalPlane, calibratedMag, maxElevation },
//            notes,
//            loads: [{ id, name, bullet, weight, diameter, length,
//                      dragModel, bc, muzzleVelocity, mvTempF,
//                      mvTempSensitivity, zeroRange, zeroTempF,
//                      zeroPressureInHg, notes,
//                      dope: [{ id, date, rangeM, elev, wind, units,
//                               calcElev, conditions, notes }] }] }],
//   selection: { gunId, loadId },
//   conditions: { tempF, pressureInHg, humidity, latitude, elevationFt,
//                 source, fetchedAt, weatherWindMph, weatherWindFromDeg },
//   shot: { rangeM, lookAngleDeg, windMph, windFromDeg, azimuthDeg,
//           spinDrift, coriolis },
// }

const KEY = 'ballistic-app/v1';

export const DEFAULT_SETTINGS = {
  rangeUnit: 'yd', // 'yd' | 'm'
  tempUnit: 'F', // 'F' | 'C'
  pressureUnit: 'inHg', // 'inHg' | 'hPa'
  windUnit: 'mph', // 'mph' | 'm/s'
  night: false, // red-on-black night display
  card: { from: 100, to: 1000, step: 50 }, // range card, in rangeUnit
};

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function emptyState() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    guns: [],
    selection: { gunId: null, loadId: null },
    conditions: { tempF: 59, pressureInHg: 29.92, humidity: 50, source: 'manual' },
    shot: { rangeM: 457.2, lookAngleDeg: 0, windMph: 0, windFromDeg: 90, azimuthDeg: null, spinDrift: true, coriolis: false },
  };
}

export function newGun() {
  return {
    id: newId(),
    name: '',
    make: '',
    model: '',
    caliber: '',
    barrelLength: '',
    twist: '',
    twistDir: 'R',
    sightHeight: 1.5,
    zeroRange: 100,
    optic: { name: '', turretUnits: 'MIL', clickValue: 0.1, reticleUnits: 'MIL', focalPlane: 'FFP', calibratedMag: '', maxElevation: '' },
    notes: '',
    loads: [],
  };
}

export function newLoad() {
  return {
    id: newId(),
    name: '',
    bullet: '',
    weight: '',
    diameter: '',
    length: '',
    dragModel: 'G7',
    bc: '',
    muzzleVelocity: '',
    mvTempF: '',
    mvTempSensitivity: '',
    zeroRange: '',
    zeroTempF: '',
    zeroPressureInHg: '',
    notes: '',
    dope: [],
  };
}

/** Bring older or hand-edited data up to the current shape. */
export function normalize(data) {
  const base = emptyState();
  if (!data || typeof data !== 'object') return base;
  const out = {
    ...base,
    ...data,
    settings: { ...base.settings, ...(data.settings || {}) },
    conditions: { ...base.conditions, ...(data.conditions || {}) },
    shot: { ...base.shot, ...(data.shot || {}) },
    selection: { ...base.selection, ...(data.selection || {}) },
  };
  out.guns = (Array.isArray(data.guns) ? data.guns : []).map((g) => {
    const gun = { ...newGun(), ...g, optic: { ...newGun().optic, ...(g.optic || {}) } };
    gun.id = gun.id || newId();
    gun.loads = (Array.isArray(g.loads) ? g.loads : []).map((l) => {
      const load = { ...newLoad(), ...l };
      load.id = load.id || newId();
      load.dope = (Array.isArray(l.dope) ? l.dope : []).map((d) => ({ ...d, id: d.id || newId() }));
      return load;
    });
    return gun;
  });
  out.version = 1;
  return out;
}

export function load(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(KEY);
    return normalize(raw ? JSON.parse(raw) : null);
  } catch {
    return emptyState();
  }
}

export function save(state, storage = globalThis.localStorage) {
  storage?.setItem(KEY, JSON.stringify(state));
}

export function findGun(state, gunId) {
  return state.guns.find((g) => g.id === gunId) || null;
}

export function findLoad(state, gunId, loadId) {
  return findGun(state, gunId)?.loads.find((l) => l.id === loadId) || null;
}

/** A label like "140 gr Hornady ELD-M". */
export function loadLabel(load) {
  const parts = [];
  if (load.weight) parts.push(`${load.weight} gr`);
  if (load.name) parts.push(load.name);
  else if (load.bullet) parts.push(load.bullet);
  return parts.join(' ') || 'Unnamed load';
}

export function gunLabel(gun) {
  return gun.name || [gun.make, gun.model].filter(Boolean).join(' ') || gun.caliber || 'Unnamed rifle';
}

/** Saved DOPE entry closest to a range (within tolerance metres), or null. */
export function dopeNear(load, rangeM, toleranceM = 5) {
  let best = null;
  for (const d of load?.dope || []) {
    const diff = Math.abs(d.rangeM - rangeM);
    if (diff <= toleranceM && (!best || diff < Math.abs(best.rangeM - rangeM))) best = d;
  }
  return best;
}

export function exportJson(state) {
  return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
}

export function importJson(text) {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.guns)) throw new Error('This file is not a Ballistic App backup.');
  return normalize(data);
}

/** CSV of one load's DOPE. */
export function dopeCsv(gun, load, rangeUnit) {
  const conv = rangeUnit === 'm' ? 1 : 1 / 0.9144;
  const head = ['Rifle', 'Load', `Range (${rangeUnit})`, 'Elevation', 'Windage', 'Units', 'Calculated elevation', 'Temp F', 'Pressure inHg', 'Humidity %', 'Density alt ft', 'Date', 'Notes'];
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [...load.dope]
    .sort((a, b) => a.rangeM - b.rangeM)
    .map((d) => [
      gunLabel(gun),
      loadLabel(load),
      Math.round(d.rangeM * conv),
      d.elev,
      d.wind,
      d.units,
      d.calcElev,
      d.conditions?.tempF,
      d.conditions?.pressureInHg,
      d.conditions?.humidity,
      d.conditions?.densityAltitudeFt !== undefined ? Math.round(d.conditions.densityAltitudeFt) : '',
      d.date,
      d.notes,
    ]);
  return [head, ...rows].map((r) => r.map(esc).join(',')).join('\n');
}
