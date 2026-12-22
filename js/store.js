// Everything is kept on the phone, in localStorage. Nothing is sent
// anywhere except the GPS position to the weather service when you ask
// for weather. Back up with Settings -> Export.
//
// Shape:
// {
//   version: 1,
//   settings: { rangeUnit, tempUnit, pressureUnit, windUnit, night,
//               minicard: { size, layout, copies } },
//   (range card spans are kept on each load: load.card, load.minicardSpan)
//   guns: [{ id, name, make, model, caliber, barrelLength, twist, twistDir,
//            sightHeight, zeroRange,
//            optic: { name, turretUnits, clickValue, reticleUnits,
//                     focalPlane, calibratedMag, maxElevation,
//                     elevationTracking (% of the dialed amount the
//                     turret really moves, from a tall-target test) },
//            notes,
//            loads: [{ id, name, bullet, weight, diameter,
//                      dragModel, bc, muzzleVelocity, mvTempF,
//                      mvTempSensitivity, zeroRange, zeroTempF,
//                      zeroPressureInHg, notes,
//                      truing: [{ id, date, kind: 'mv'|'bc', from, to,
//                                 rangeM, elev, units }],
//                      dope: [{ id, date, rangeM, elev, wind, units,
//                               calcElev, conditions, notes }] }] }],
//   targets: [{ id, stage, name, rangeM, lookAngleDeg, azimuthDeg,
//               notes }],   saved targets, grouped into stages / spots
//   targetStage: the stage shown on the Shoot tab,
//   selection: { gunId, loadId },
//   conditions: { tempF, pressureInHg, humidity, latitude, longitude, elevationFt,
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
  shooterType: '', // 'hunter' | 'prs' | 'range'; '' = show everything
  windBrackets: '5, 10, 15', // wind bracket speeds, in windUnit
  minicard: { size: 'stock', layout: 'today', copies: 2 },
  legalBeforeMin: 30, // legal shooting light: minutes before sunrise
  legalAfterMin: 30, // and after sunset (set your state's rule)
  keepAwake: true, // keep the screen on on the Shoot tab and the stage timer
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
    targets: [],
    targetStage: '',
    fieldTest: {}, // field-test checklist marks: { key: { status, note, at } }
    checkupOk: {}, // rifle checkup items marked fine: { key: true }
    compare: {}, // compare-loads picks: { a: 'gunId|loadId', b }
    timerRuns: [], // stage timer: { id, at, date, stage, gunId, par, total, shots: [{ targetId, target, rangeM, hit, t }] }
    map: { view: null, me: null, target: null, layer: 'topo', tapSets: 'target' }, // map ranging
    // importantAt/What: the last change that would hurt to lose (DOPE saved,
    // a load trued, velocity from the chronograph): remind to back up at once.
    // safetyAck: when the safety note was read (the welcome card's answer).
    meta: { lastBackupAt: null, lastChangeAt: null, setupDone: false, importantAt: null, importantWhat: '', safetyAck: null },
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
    optic: {
      name: '',
      turretUnits: 'MIL',
      clickValue: 0.1,
      reticleUnits: 'MIL',
      focalPlane: 'FFP',
      calibratedMag: '',
      maxElevation: '',
      elevationTracking: '',
      tubeMm: '', // main tube diameter, for the sight height helper
    },
    notes: '',
    barrelLife: '', // expected rounds, for the log's barrel-life gauge
    roundsBeforeLog: '', // rounds already fired when the log started
    log: [], // { id, date, type: 'rounds'|'clean'|'zero'|'cold'|'note', rounds, text, loadId?, ammoTaken? }
    shots: [], // range-session log: { id, at, date, loadId, rangeM, targetId, target, hit, cold, elev, units, logged }
    altScopes: [], // other scopes for this rifle: { id, sightHeight, zeroRange, optic }
    zeroShifts: [], // { id, name, upIn, rightIn } impact shift at 100 yd
    activeShift: null, // id of the setup in use, or null (as zeroed)
    loadDev: [], // { id, name, date, variable, unit, distanceYd, loadId, notes, rows: [{ id, value, n, avg, sd, es, velocities, groupIn, notes }] }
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
    dragModel: 'G7',
    bc: '',
    bcBands: [], // optional { bc, minFps } per speed band, fastest first
    muzzleVelocity: '',
    // Where the MV came from: 'box' | 'estimate' (box adjusted for barrel
    // length) | 'chrono' | 'trued' | 'manual' | 'measured'; '' = not tracked.
    mvSource: '',
    boxVelocity: '', // the factory box velocity, when picked from the library
    boxBarrelIn: '', // the maker's test barrel for it, inches
    card: null, // this load's range card span { from, to, step }, or null for the default
    zeroWith: '', // id of the load the scope is zeroed with, '' = its own zero
    zeroWithUpIn: '', // measured impact on that zero at 100 yd, inches (+ = high)
    zeroWithRightIn: '',
    mvTempF: '',
    mvTempSensitivity: '',
    zeroRange: '',
    zeroTempF: '',
    zeroPressureInHg: '',
    notes: '',
    vitalIn: '', // hunting: vital zone diameter, inches
    minVelocity: '', // hunting: lowest velocity the bullet expands at
    minEnergy: '', // hunting: lowest energy you accept, ft-lb
    chrono: [], // { id, date, n, avg, sd, es, tempF, notes, velocities }
    truing: [], // MV / BC corrections, newest last, so they can be undone
    ammo: { onHand: '', lowWarn: '', lots: [] }, // lots: { id, lot, date, count, notes }
    dope: [],
  };
}

/** Drop settings that are no longer used (the old app-wide card spans). */
function cleanSettings(st, defaults) {
  delete st.card;
  const { from, to, step, ...rest } = st.minicard || {}; // eslint-disable-line no-unused-vars
  st.minicard = { ...defaults.minicard, ...rest };
  return st;
}

/** Bring older or hand-edited data up to the current shape. */
export function normalize(data) {
  const base = emptyState();
  if (!data || typeof data !== 'object') return base;
  const out = {
    ...base,
    ...data,
    settings: cleanSettings({ ...base.settings, ...(data.settings || {}) }, base.settings),
    conditions: { ...base.conditions, ...(data.conditions || {}) },
    shot: { ...base.shot, ...(data.shot || {}) },
    selection: { ...base.selection, ...(data.selection || {}) },
    meta: { ...base.meta, ...(data.meta || {}) },
    // Data from before first-run setup existed: that rifle is already set up.
    ...(data.meta?.setupDone === undefined && (data.guns || []).length ? { meta: { ...base.meta, ...data.meta, setupDone: true } } : {}),
    map: { ...base.map, ...(data.map || {}) },
  };
  out.guns = (Array.isArray(data.guns) ? data.guns : []).map((g) => {
    const gun = { ...newGun(), ...g, optic: { ...newGun().optic, ...(g.optic || {}) } };
    gun.id = gun.id || newId();
    gun.log = (Array.isArray(g.log) ? g.log : []).map((d) => ({ ...d, id: d.id || newId() }));
    gun.shots = (Array.isArray(g.shots) ? g.shots : []).map((d) => ({ ...d, id: d.id || newId() }));
    gun.altScopes = (Array.isArray(g.altScopes) ? g.altScopes : []).map((x) => ({
      sightHeight: 1.5,
      zeroRange: 100,
      ...x,
      id: x.id || newId(),
      optic: { ...newGun().optic, ...(x.optic || {}) },
    }));
    gun.zeroShifts = (Array.isArray(g.zeroShifts) ? g.zeroShifts : []).map((d) => ({ ...d, id: d.id || newId() }));
    gun.loadDev = (Array.isArray(g.loadDev) ? g.loadDev : []).map((t) => ({
      ...t,
      id: t.id || newId(),
      rows: (Array.isArray(t.rows) ? t.rows : []).map((r) => ({ ...r, id: r.id || newId() })),
    }));
    gun.loads = (Array.isArray(g.loads) ? g.loads : []).map((l) => {
      const load = { ...newLoad(), ...l };
      load.id = load.id || newId();
      load.bcBands = (Array.isArray(l.bcBands) ? l.bcBands : []).filter((b) => Number(b?.bc) > 0);
      load.dope = (Array.isArray(l.dope) ? l.dope : []).map((d) => ({ ...d, id: d.id || newId() }));
      load.chrono = (Array.isArray(l.chrono) ? l.chrono : []).map((d) => ({ ...d, id: d.id || newId() }));
      const ammo = l.ammo && typeof l.ammo === 'object' ? l.ammo : {};
      load.ammo = {
        onHand: ammo.onHand ?? '',
        lowWarn: ammo.lowWarn ?? '',
        lots: (Array.isArray(ammo.lots) ? ammo.lots : []).map((d) => ({ ...d, id: d.id || newId() })),
      };
      load.truing = (Array.isArray(l.truing) ? l.truing : []).map((d) => ({ ...d, id: d.id || newId() }));
      delete load.length; // bullet length is no longer used
      return load;
    });
    return gun;
  });
  out.timerRuns = (Array.isArray(data.timerRuns) ? data.timerRuns : []).filter((r) => r && Array.isArray(r.shots));
  out.targets = (Array.isArray(data.targets) ? data.targets : [])
    .filter((t) => t && Number(t.rangeM) > 0)
    .map((t) => ({ stage: '', name: '', lookAngleDeg: 0, azimuthDeg: null, notes: '', ...t, id: t.id || newId() }));
  out.targetStage = typeof data.targetStage === 'string' ? data.targetStage : '';
  delete out.app;
  delete out.exportedAt;
  out.version = 1;
  return out;
}

// The last saved rifle data, per storage, to notice real changes (moving
// around the app or typing a range is not a change worth a restore point).
const lastSig = new WeakMap();
const sigOf = (state) => JSON.stringify(state.guns);
const lastTargetSig = new WeakMap();
const targetSigOf = (state) => JSON.stringify(state.targets || []);

export function load(storage = globalThis.localStorage) {
  let state;
  try {
    const raw = storage?.getItem(KEY);
    state = normalize(raw ? JSON.parse(raw) : null);
  } catch {
    state = emptyState();
  }
  if (storage) {
    lastSig.set(storage, sigOf(state));
    lastTargetSig.set(storage, targetSigOf(state));
  }
  return state;
}

export function save(state, storage = globalThis.localStorage, now = new Date()) {
  if (!storage) return;
  const sig = sigOf(state);
  const prev = lastSig.get(storage);
  if (prev !== undefined && prev !== sig) {
    state.meta.lastChangeAt = now.toISOString();
    // Daily restore point holding the data as it was before today's changes.
    const snaps = snapshots(storage);
    const latest = snaps[0];
    if (!latest || now - new Date(latest.at) > DAY_MS) {
      addSnapshot(storage, JSON.parse(prev), 'Automatic (daily)', now);
    }
  }
  // Saved targets count as a change to back up, but have no restore points.
  const tSig = targetSigOf(state);
  const tPrev = lastTargetSig.get(storage);
  if (tPrev !== undefined && tPrev !== tSig) state.meta.lastChangeAt = now.toISOString();
  storage.setItem(KEY, JSON.stringify(state));
  lastSig.set(storage, sig);
  lastTargetSig.set(storage, tSig);
}

// ---------- restore points ----------

const SNAP_KEY = 'ballistic-app/snapshots';
const MAX_SNAPSHOTS = 15;
const DAY_MS = 24 * 3600 * 1000;

export function snapshots(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(SNAP_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function addSnapshot(storage, guns, reason, now = new Date()) {
  if (!guns.length) return;
  const list = snapshots(storage);
  const latest = list[0];
  if (latest && JSON.stringify(latest.guns) === JSON.stringify(guns)) return;
  list.unshift({ id: newId(), at: now.toISOString(), reason, guns });
  try {
    storage.setItem(SNAP_KEY, JSON.stringify(list.slice(0, MAX_SNAPSHOTS)));
  } catch {
    // Storage full: keep fewer restore points rather than fail the save.
    storage.setItem(SNAP_KEY, JSON.stringify(list.slice(0, 3)));
  }
}

/** Restore point of the current data, before something destructive. */
export function snapshot(state, reason, storage = globalThis.localStorage, now = new Date()) {
  if (storage) addSnapshot(storage, structuredClone(state.guns), reason, now);
}

/** Put a restore point's rifles back (the current data gets its own point first). */
export function restoreSnapshot(state, id, storage = globalThis.localStorage) {
  const snap = snapshots(storage).find((x) => x.id === id);
  if (!snap) throw new Error('That restore point is gone.');
  snapshot(state, 'Before restoring an earlier version', storage);
  const restored = normalize({ ...state, guns: snap.guns });
  restored.selection = { gunId: null, loadId: null };
  return restored;
}

export function counts(guns) {
  const loads = guns.reduce((n, g) => n + g.loads.length, 0);
  const dope = guns.reduce((n, g) => n + g.loads.reduce((m, l) => m + l.dope.length, 0), 0);
  return { rifles: guns.length, loads, dope };
}

export function countsText(guns, given = null) {
  const c = given || counts(guns);
  const p = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return `${p(c.rifles, 'rifle')}, ${p(c.loads, 'load')}, ${p(c.dope, 'DOPE entry').replace('entrys', 'entries')}`;
}

// ---------- backup status ----------

/** True when rifle data or saved targets changed since the last backup. */
export function hasUnbackedChanges(state) {
  const m = state.meta;
  if ((!state.guns.length && !state.targets?.length) || !m.lastChangeAt) return false;
  return !m.lastBackupAt || new Date(m.lastChangeAt) > new Date(m.lastBackupAt);
}

/** Something you'd hate to lose happened since the last backup. */
export function importantUnbacked(state) {
  const m = state.meta;
  return !!m.importantAt && (!m.lastBackupAt || new Date(m.importantAt) > new Date(m.lastBackupAt));
}

/**
 * Nag only when it matters: right after saving DOPE, truing or using a
 * chronograph velocity; otherwise when changes aren't backed up and there
 * was no backup this week.
 */
export function shouldRemindBackup(state, now = new Date()) {
  if (!hasUnbackedChanges(state)) return false;
  if (importantUnbacked(state)) return true;
  const last = state.meta.lastBackupAt;
  return !last || now - new Date(last) > 7 * DAY_MS;
}

/** Record a change worth backing up straight away (shown in the reminder). */
export function markImportant(state, what, now = new Date()) {
  state.meta.importantAt = now.toISOString();
  state.meta.importantWhat = what;
}

export function markBackedUp(state, now = new Date()) {
  state.meta.lastBackupAt = now.toISOString();
}

export function findGun(state, gunId) {
  return state.guns.find((g) => g.id === gunId) || null;
}

export function findLoad(state, gunId, loadId) {
  return findGun(state, gunId)?.loads.find((l) => l.id === loadId) || null;
}

/** Take rounds off a load's ammo count (or put them back with a negative
 *  number). Does nothing if the count was never set. Returns the new count. */
export function useAmmo(load, rounds) {
  const have = Number(load?.ammo?.onHand);
  if (!load?.ammo || load.ammo.onHand === '' || !Number.isFinite(have)) return null;
  load.ammo.onHand = Math.max(0, have - (Number(rounds) || 0));
  return load.ammo.onHand;
}

/** True when a load's ammo is at or under its low-ammo warning. */
export function ammoLow(load) {
  const have = Number(load?.ammo?.onHand);
  const warn = Number(load?.ammo?.lowWarn);
  return load?.ammo?.onHand !== '' && load?.ammo?.lowWarn !== '' && Number.isFinite(have) && Number.isFinite(warn) && have <= warn;
}

/** Chronograph averages per ammo lot: [{ lot, sessions, shots, avg, sd }]. */
export function chronoByLot(load) {
  const by = new Map();
  for (const x of load?.chrono || []) {
    if (!x.lot) continue;
    const v = by.get(x.lot) || { lot: x.lot, sessions: 0, velocities: [] };
    v.sessions++;
    if (Array.isArray(x.velocities) && x.velocities.length) v.velocities.push(...x.velocities);
    else for (let i = 0; i < (x.n || 1); i++) v.velocities.push(x.avg);
    by.set(x.lot, v);
  }
  return [...by.values()].map((v) => {
    const n = v.velocities.length;
    const avg = v.velocities.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(v.velocities.reduce((a, b) => a + (b - avg) ** 2, 0) / (n - 1)) : 0;
    return { lot: v.lot, sessions: v.sessions, shots: n, avg, sd };
  });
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

/** Name a scope is known by (DOPE entries record it). */
export function scopeName(optic) {
  return String(optic?.name || '').trim() || `${optic?.turretUnits || ''} scope`.trim();
}

/** Put one of the rifle's other scopes on: the current one joins the list. */
export function switchScope(gun, altId) {
  const i = (gun.altScopes || []).findIndex((x) => x.id === altId);
  if (i < 0) return false;
  const next = gun.altScopes[i];
  const current = { id: newId(), sightHeight: gun.sightHeight, zeroRange: gun.zeroRange, optic: { ...gun.optic } };
  gun.altScopes.splice(i, 1, current);
  gun.sightHeight = next.sightHeight;
  gun.zeroRange = next.zeroRange;
  gun.optic = { ...newGun().optic, ...next.optic };
  return true;
}

/** True when a DOPE entry was shot with another scope than the one on now. */
export function dopeFromOtherScope(gun, d) {
  return !!(d?.scope && (gun?.altScopes || []).length && d.scope !== scopeName(gun.optic));
}

/** Saved DOPE entry closest to a range (within tolerance metres), or null.
 *  With a rifle, entries shot with another of its scopes are skipped. */
export function dopeNear(load, rangeM, toleranceM = 5, gun = null) {
  let best = null;
  for (const d of load?.dope || []) {
    if (gun && dopeFromOtherScope(gun, d)) continue;
    const diff = Math.abs(d.rangeM - rangeM);
    if (diff <= toleranceM && (!best || diff < Math.abs(best.rangeM - rangeM))) best = d;
  }
  return best;
}

export function exportJson(state) {
  return JSON.stringify({ app: 'ballistic-app', ...state, exportedAt: new Date().toISOString() }, null, 2);
}

export function backupFileName(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `ballistic-app-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

export function importJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not a Ballistic App backup.');
  }
  if (!data || !Array.isArray(data.guns)) throw new Error('This file is not a Ballistic App backup.');
  return normalize(data);
}

function addMissing(target, key, items) {
  let n = 0;
  target[key] = target[key] || [];
  for (const x of items || []) {
    if (!target[key].some((y) => y.id === x.id)) {
      target[key].push(structuredClone(x));
      n++;
    }
  }
  return n;
}

/**
 * Add what the backup has and the phone does not, matched by id: rifles,
 * loads and DOPE entries. Anything already on the phone is kept as it is.
 */
export function mergeInto(current, incoming) {
  const added = { rifles: 0, loads: 0, dope: 0, log: 0, chrono: 0, targets: 0, shots: 0 };
  const out = structuredClone(current);
  added.targets = addMissing(out, 'targets', incoming.targets);
  addMissing(out, 'timerRuns', incoming.timerRuns);
  for (const g of incoming.guns) {
    const mine = out.guns.find((x) => x.id === g.id);
    if (mine) {
      added.log = (added.log || 0) + addMissing(mine, 'log', g.log);
      added.shots = (added.shots || 0) + addMissing(mine, 'shots', g.shots);
      addMissing(mine, 'zeroShifts', g.zeroShifts);
      addMissing(mine, 'altScopes', g.altScopes);
      addMissing(mine, 'loadDev', g.loadDev);
    }
    if (!mine) {
      out.guns.push(structuredClone(g));
      added.rifles++;
      added.loads += g.loads.length;
      added.dope += g.loads.reduce((n, l) => n + l.dope.length, 0);
      continue;
    }
    for (const l of g.loads) {
      const myLoad = mine.loads.find((x) => x.id === l.id);
      if (!myLoad) {
        mine.loads.push(structuredClone(l));
        added.loads++;
        added.dope += l.dope.length;
        continue;
      }
      added.chrono = (added.chrono || 0) + addMissing(myLoad, 'chrono', l.chrono);
      addMissing(myLoad, 'truing', l.truing);
      addMissing(myLoad.ammo, 'lots', l.ammo?.lots);
      for (const d of l.dope) {
        if (!myLoad.dope.some((x) => x.id === d.id)) {
          myLoad.dope.push(structuredClone(d));
          added.dope++;
        }
      }
    }
  }
  return { state: out, added };
}

/** CSV of one load's DOPE (or, with allGuns, every rifle and load). */
export function dopeCsv(gun, load, rangeUnit, allGuns = null) {
  const conv = rangeUnit === 'm' ? 1 : 1 / 0.9144;
  const head = [
    'Rifle',
    'Load',
    `Range (${rangeUnit})`,
    'Elevation',
    'Windage',
    'Units',
    'Calculated elevation',
    'Temp F',
    'Pressure inHg',
    'Humidity %',
    'Density alt ft',
    'Date',
    'Notes',
  ];
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const pairs = allGuns ? allGuns.flatMap((g) => g.loads.map((l) => [g, l])) : [[gun, load]];
  const rows = pairs.flatMap(([g, l]) =>
    [...l.dope]
      .sort((a, b) => a.rangeM - b.rangeM)
      .map((d) => [
        gunLabel(g),
        loadLabel(l),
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
      ]),
  );
  return [head, ...rows].map((r) => r.map(esc).join(',')).join('\n');
}

// ---------- rifle log ----------

export function roundCount(gun) {
  const logged = (gun.log || []).reduce((n, e) => n + (Number(e.rounds) || 0), 0);
  return (Number(gun.roundsBeforeLog) || 0) + logged;
}

/** Rounds fired since the most recent cleaning entry (null if never cleaned). */
export function roundsSinceClean(gun) {
  const log = [...(gun.log || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  let since = null;
  for (const e of log) {
    if (e.type === 'clean') since = 0;
    else if (since !== null) since += Number(e.rounds) || 0;
  }
  return since;
}

// ---------- range-session log ----------

const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Is the next shot with this rifle a cold-bore shot? (Nothing fired today yet.) */
export function nextShotCold(gun, now = new Date()) {
  const today = localDate(now);
  if ((gun.shots || []).some((x) => x.date === today)) return false;
  return !(gun.log || []).some((e) => e.date === today && Number(e.rounds) > 0);
}

/**
 * Where cold-bore shots land compared with the aim point, averaged over the
 * last `max` cold-bore shots that have a measured impact: { upRad, rightRad, n }
 * (positive = high / right), or null. A shot fired with the correction already
 * applied counts the correction back in, so the average is the full shift.
 */
export function coldBoreOffset(gun, max = 10) {
  const xs = (gun?.shots || []).filter((x) => x.cold && Number.isFinite(x.offUpRad) && Number.isFinite(x.offRightRad)).slice(-max);
  if (!xs.length) return null;
  const sum = xs.reduce((a, x) => ({ up: a.up + x.offUpRad + (Number(x.coldUpRad) || 0), right: a.right + x.offRightRad + (Number(x.coldRightRad) || 0) }), {
    up: 0,
    right: 0,
  });
  return { upRad: sum.up / xs.length, rightRad: sum.right / xs.length, n: xs.length };
}

/** Cold-bore shots needed before the correction is applied on its own. */
export const COLD_BORE_MIN = 2;

/**
 * The cold-bore correction to use for the next shot, or null: only when the
 * next shot is the first of the day, at least COLD_BORE_MIN cold-bore impacts
 * are recorded, and it isn't turned off for this rifle.
 */
export function coldBoreNow(gun, now = new Date()) {
  if (!gun || gun.coldBoreApply === false || !nextShotCold(gun, now)) return null;
  const off = coldBoreOffset(gun);
  return off && off.n >= COLD_BORE_MIN ? off : null;
}

/** Record a hit or miss. Returns the shot. */
export function recordShot(gun, shot, now = new Date()) {
  const s = { id: newId(), at: now.toISOString(), date: localDate(now), cold: nextShotCold(gun, now), logged: false, ...shot };
  gun.shots = gun.shots || [];
  gun.shots.push(s);
  return s;
}

/** A shot is a first-round shot when it is cold, the first of its day, or the
 *  first at a new target or range (more than 10 m from the last). */
function markFirsts(shots) {
  const sorted = [...shots].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return sorted.map((x, i) => {
    const p = sorted[i - 1];
    const first =
      x.cold || !p || p.date !== x.date || (x.targetId || p.targetId ? x.targetId !== p.targetId : false) || Math.abs(Number(x.rangeM) - Number(p.rangeM)) > 10;
    return { ...x, first };
  });
}

/**
 * Hit rates by range band (yards): [{ from, to, shots, hits, firsts, firstHits }],
 * plus the cold-bore record and totals.
 */
export function shotStats(gun, bandYd = 100) {
  const shots = markFirsts(gun.shots || []);
  const bands = new Map();
  for (const x of shots) {
    const yd = Number(x.rangeM) / 0.9144;
    const from = Math.floor(Math.round(yd) / bandYd) * bandYd;
    const b = bands.get(from) || { from, to: from + bandYd, shots: 0, hits: 0, firsts: 0, firstHits: 0 };
    b.shots++;
    if (x.hit) b.hits++;
    if (x.first) {
      b.firsts++;
      if (x.hit) b.firstHits++;
    }
    bands.set(from, b);
  }
  const cold = shots.filter((x) => x.cold).reverse();
  const firsts = shots.filter((x) => x.first);
  return {
    bands: [...bands.values()].sort((a, b) => a.from - b.from),
    cold,
    total: shots.length,
    hits: shots.filter((x) => x.hit).length,
    firsts: firsts.length,
    firstHits: firsts.filter((x) => x.hit).length,
  };
}

/** Recorded shots not yet added to the rifle log, grouped by day and load. */
export function unloggedShots(gun) {
  const by = new Map();
  for (const x of gun.shots || []) {
    if (x.logged) continue;
    const k = `${x.date}|${x.loadId || ''}`;
    const g = by.get(k) || { date: x.date, loadId: x.loadId || '', shots: [] };
    g.shots.push(x);
    by.set(k, g);
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Put recorded shots into the rifle log (one entry per day and load), and
 *  take them off the ammo count. Returns the number of rounds logged. */
export function logShots(gun) {
  let n = 0;
  for (const grp of unloggedShots(gun)) {
    const load = (gun.loads || []).find((l) => l.id === grp.loadId);
    const rounds = grp.shots.length;
    const left = load ? useAmmo(load, rounds) : null;
    const hits = grp.shots.filter((x) => x.hit).length;
    const cold = grp.shots.find((x) => x.cold);
    gun.log.push({
      id: newId(),
      date: grp.date,
      type: 'rounds',
      rounds,
      text: `Range session: ${hits}/${rounds} hits${cold ? `, cold bore ${cold.hit ? 'hit' : 'miss'} at ${Math.round(Number(cold.rangeM) / 0.9144)} yd` : ''}`,
      ...(load ? { loadId: load.id, ammoTaken: left !== null ? rounds : 0 } : {}),
    });
    for (const x of grp.shots) x.logged = true;
    n += rounds;
  }
  return n;
}

// ---------- saved targets ----------

/** Stage / spot names in the order they were first used. */
export function targetStages(state) {
  const seen = [];
  for (const t of state.targets || []) if (!seen.includes(t.stage || '')) seen.push(t.stage || '');
  return seen;
}

export function stageTargets(state, stage) {
  return (state.targets || []).filter((t) => (t.stage || '') === (stage || ''));
}

/** Move a target up (-1) or down (+1) within its stage. */
export function moveTarget(state, id, dir) {
  const list = state.targets;
  const i = list.findIndex((t) => t.id === id);
  if (i < 0) return;
  const stage = list[i].stage || '';
  let j = i + dir;
  while (j >= 0 && j < list.length && (list[j].stage || '') !== stage) j += dir;
  if (j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
}
