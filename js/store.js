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
    recipes: [], // handload recipes: see newRecipe()
    hunts: [], // hunt log: see newHunt()
    targetStage: '',
    fieldTest: {}, // field-test checklist marks: { key: { status, note, at } }
    checkupOk: {}, // rifle checkup items marked fine: { key: true }
    compare: {}, // compare-loads picks: { a: 'gunId|loadId', b }
    timerRuns: [], // stage timer: { id, at, date, stage, gunId, par, total, shots: [{ targetId, target, rangeM, hit, t }] }
    // map ranging. rings: range rings around you; hunts: hunt log on the map;
    // saved: areas saved for offline use { id, name, layer, bounds: [s, w, n, e], zMin, zMax, tiles, at }
    map: { view: null, me: null, target: null, layer: 'topo', tapSets: 'target', rings: true, hunts: true, saved: [] },
    // importantAt/What: the last change that would hurt to lose (DOPE saved,
    // a load trued, velocity from the chronograph): remind to back up at once.
    // safetyAck: when the safety note was read (the welcome card's answer).
    // tour: the walkthrough step being shown (0-3), 'done', or null (not started).
    meta: { lastBackupAt: null, lastChangeAt: null, setupDone: false, importantAt: null, importantWhat: '', safetyAck: null, tour: null },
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
    action: '', // 'bolt' | 'ar' (AR-15 / AR-10 style) | 'semi' (other semi-auto) | 'other'; '' = not set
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
      reticle: '', // the reticle's name, e.g. "EBR-7C MRAD"
      reticleStyle: 'hash', // 'hash' | 'tree' | 'bdc' | 'duplex': how it is drawn
      bdcDot: '', // BDC: center dot and horseshoe size, reticle units
      bdcRing: '',
      bdcArc: '', // '' = horseshoe open at the top, 'lower' = lower semicircle
      bdcMarks: '', // BDC holdover marks below center, reticle units: "2.4, 5.6, 9.5"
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
    recipeId: '', // the handload recipe it was loaded from, '' = factory or not recorded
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
  out.recipes = (Array.isArray(data.recipes) ? data.recipes : [])
    .filter((r) => r && typeof r === 'object')
    .map((r) => ({ ...newRecipe(), ...r, id: r.id || newId() }));
  out.hunts = (Array.isArray(data.hunts) ? data.hunts : []).filter((h) => h && typeof h === 'object').map((h) => ({ ...newHunt(), ...h, id: h.id || newId() }));
  out.map.saved = Array.isArray(out.map.saved) ? out.map.saved.filter((a) => a && Array.isArray(a.bounds)) : [];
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

/**
 * Save to the phone. Returns 'ok', 'trimmed' (storage was full: older
 * restore points were dropped to make room) or 'failed' (still full: the
 * change is NOT saved). Never throws.
 */
export function save(state, storage = globalThis.localStorage, now = new Date()) {
  if (!storage) return 'ok';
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
  const result = writeMain(storage, JSON.stringify(state));
  if (result !== 'failed') {
    lastSig.set(storage, sig);
    lastTargetSig.set(storage, tSig);
  }
  return result;
}

/** Write the data; if storage is full, give up restore points (oldest first) until it fits. */
function writeMain(storage, text) {
  try {
    storage.setItem(KEY, text);
    return 'ok';
  } catch {
    /* full: make room below */
  }
  let list = snapshots(storage);
  while (list.length) {
    list = list.slice(0, Math.floor(list.length / 2));
    try {
      if (list.length) storage.setItem(SNAP_KEY, JSON.stringify(list));
      else storage.removeItem(SNAP_KEY);
      storage.setItem(KEY, text);
      return 'trimmed';
    } catch {
      /* still full: fewer restore points */
    }
  }
  try {
    storage.setItem(KEY, text);
    return 'trimmed';
  } catch {
    return 'failed';
  }
}

/** Recorded shots older than a year (by date), across all rifles. */
export function oldShots(state, now = new Date()) {
  const cut = localDate(new Date(now.getTime() - 365 * DAY_MS));
  return state.guns.reduce((n, g) => n + (g.shots || []).filter((x) => String(x.date) < cut).length, 0);
}
export function removeOldShots(state, now = new Date()) {
  const cut = localDate(new Date(now.getTime() - 365 * DAY_MS));
  for (const g of state.guns) g.shots = (g.shots || []).filter((x) => !(String(x.date) < cut));
}
export function clearSnapshots(storage = globalThis.localStorage) {
  storage?.removeItem(SNAP_KEY);
}

/** Bytes this app keeps in storage (UTF-16: 2 bytes a character), and Chrome's usual limit. */
export const STORAGE_LIMIT = 5 * 1024 * 1024;
export function storageUsed(storage = globalThis.localStorage) {
  const size = (k) => (storage?.getItem(k)?.length || 0) * 2;
  const data = size(KEY);
  const restore = size(SNAP_KEY);
  return { data, restore, total: data + restore, share: (data + restore) / STORAGE_LIMIT };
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

/** Rifles as a restore point keeps them: without recorded shots, which pile up
 *  fastest (a restore keeps the shots you have now; backups have them all). */
const withoutShots = (guns) => guns.map(({ shots, ...g }) => g);

function addSnapshot(storage, guns, reason, now = new Date()) {
  if (!guns.length) return;
  const kept = withoutShots(guns);
  const stored = snapshots(storage);
  const hadShots = stored.some((x) => (x.guns || []).some((g) => g.shots));
  const list = stored.map((x) => ({ ...x, guns: withoutShots(x.guns || []) }));
  const latest = list[0];
  const same = latest && JSON.stringify(latest.guns) === JSON.stringify(kept);
  if (same && !hadShots) return;
  if (!same) list.unshift({ id: newId(), at: now.toISOString(), reason, guns: kept });
  // Storage full: keep fewer restore points rather than fail. The data
  // itself always comes first (see writeMain).
  for (let n = MAX_SNAPSHOTS; n >= 1; n = n > 3 ? Math.floor(n / 2) : n - 1) {
    try {
      storage.setItem(SNAP_KEY, JSON.stringify(list.slice(0, n)));
      return;
    } catch {
      /* try fewer */
    }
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
  // Restore points leave out recorded shots: keep the ones each rifle has now.
  const shotsNow = new Map(state.guns.map((g) => [g.id, g.shots || []]));
  const restored = normalize({ ...state, guns: snap.guns.map((g) => ({ ...g, shots: g.shots || shotsNow.get(g.id) || [] })) });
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
export const HUNT_OUTCOMES = { kill: 'Kill', lost: 'Hit, not recovered', miss: 'Miss', seen: 'Seen, no shot' };

/**
 * A hunt log entry. kill: where the animal was (or was hit / seen);
 * shotFrom: where the shot was taken. Both { lat, lon } or null.
 */
export function newHunt() {
  return {
    id: newId(),
    date: localDate(),
    time: '',
    species: '',
    animal: '', // e.g. "4x4 buck, 180 lb"
    outcome: 'kill',
    kill: null,
    shotFrom: null,
    rangeM: '',
    gunId: '',
    loadId: '',
    shots: 1,
    recovered: '', // distance it went after the shot, free text: "40 yd, down in sight"
    notes: '',
    conditions: null,
  };
}

export function huntLabel(h) {
  return [h.species || 'Hunt', h.animal].filter(Boolean).join(' · ');
}

/** The hunt log as GPX waypoints (kill and shot-from points), for other map apps. */
export function huntsGpx(hunts) {
  const x = (s) => String(s ?? '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);
  const pts = [];
  for (const h of hunts) {
    const what = `${huntLabel(h)} (${HUNT_OUTCOMES[h.outcome] || h.outcome})`;
    const desc = [h.date, h.rangeM ? `${Math.round(Number(h.rangeM) / 0.9144)} yd` : '', h.notes].filter(Boolean).join(' · ');
    if (h.kill)
      pts.push(`<wpt lat="${h.kill.lat}" lon="${h.kill.lon}"><name>${x(what)}</name><desc>${x(desc)}</desc><time>${x(h.date)}T12:00:00Z</time></wpt>`);
    if (h.shotFrom) pts.push(`<wpt lat="${h.shotFrom.lat}" lon="${h.shotFrom.lon}"><name>${x(`Shot from: ${what}`)}</name><desc>${x(desc)}</desc></wpt>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Ballistic App" xmlns="http://www.topografix.com/GPX/1/1">\n${pts.join('\n')}\n</gpx>\n`;
}

/** A handload recipe: the reloader's own notes. Lengths in inches. */
export function newRecipe() {
  return {
    id: newId(),
    name: '',
    cartridge: '',
    bullet: '',
    weight: '',
    powder: '',
    charge: '',
    primer: '',
    brass: '',
    firings: '',
    trim: '',
    coal: '',
    cbto: '',
    gunId: '',
    status: 'testing', // 'testing' | 'proven' | 'retired'
    velocity: '',
    sd: '',
    es: '',
    group: '',
    date: '',
    notes: '',
  };
}

export function recipeLabel(r) {
  return (
    r.name ||
    [r.weight ? `${r.weight} gr` : '', r.bullet, r.charge !== '' && r.powder ? `over ${r.charge} gr ${r.powder}` : r.powder].filter(Boolean).join(' ') ||
    'Unnamed recipe'
  );
}

export function loadLabel(load) {
  const parts = [];
  if (load.weight) parts.push(`${load.weight} gr`);
  if (load.name) parts.push(load.name);
  else if (load.bullet) parts.push(load.bullet);
  return parts.join(' ') || 'Unnamed load';
}

export const ACTIONS = { bolt: 'Bolt action', ar: 'AR-style', semi: 'Semi-auto', other: 'Lever / single shot / other' };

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

/** The setup a DOPE entry was shot with ('' = as zeroed, also for entries from before setups). */
export function dopeSetup(d) {
  return d?.setup?.name || '';
}

/** The name of the setup picked now on a rifle, or '' when shooting as zeroed. */
export function activeSetupName(gun) {
  return (gun?.zeroShifts || []).find((z) => z.id === gun.activeShift)?.name || '';
}

/** Saved DOPE entry closest to a range (within tolerance metres), or null.
 *  With a rifle, entries shot with another of its scopes are skipped, and
 *  so are entries shot with another setup (can on / off) unless anySetup. */
export function dopeNear(load, rangeM, toleranceM = 5, gun = null, { anySetup = false } = {}) {
  let best = null;
  const setup = gun ? activeSetupName(gun) : '';
  for (const d of load?.dope || []) {
    if (gun && dopeFromOtherScope(gun, d)) continue;
    if (gun && !anySetup && dopeSetup(d) !== setup) continue;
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
  added.hunts = addMissing(out, 'hunts', incoming.hunts);
  addMissing(out, 'recipes', incoming.recipes);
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

/** A date as YYYY-MM-DD on the phone's own clock (not UTC, which runs ahead in the US evening). */
export const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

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

/** Mark where a miss went: v 'high'|'low', h 'left'|'right'. Tapping the same side again clears it. */
export function setMissDir(shot, axis, dir) {
  const key = axis === 'v' ? 'missV' : 'missH';
  if (shot[key] === dir) delete shot[key];
  else shot[key] = dir;
}

const RECENT_DAYS = 3; // "recent" = the last 3 days you recorded shots

/**
 * What the progress page shows, from a rifle's recorded shots (optionally one
 * load). Ranges are banded in the display unit (bandSize of 'yd' or 'm').
 *  sessions: [{ date, shots, hits, firsts, firstHits }] oldest first
 *  bands: [{ from, to, recent: {firsts, firstHits}, earlier: {...}, all: {...} }]
 *  misses: { high, low, left, right, marked, total }
 *  cold: { shots, hits }, firsts: { shots, hits }
 */
/** Setup names the rifle's recorded shots were fired with ('' = as zeroed). */
export function shotSetups(gun) {
  return [...new Set((gun.shots || []).map((x) => x.setup || ''))];
}

/**
 * setup: null for every shot, '' for shots fired as zeroed, or a setup name.
 * First-round shots are worked out before the setup filter: a cold-bore
 * shot is cold whether the can was on or not.
 */
export function progressStats(gun, { loadId = '', unit = 'yd', bandSize = 100, setup = null } = {}) {
  const toUnit = (m) => (unit === 'm' ? Number(m) : Number(m) / 0.9144);
  const shots = markFirsts((gun.shots || []).filter((x) => !loadId || x.loadId === loadId)).filter((x) => setup === null || (x.setup || '') === setup);
  const days = [...new Set(shots.map((x) => x.date))].sort();
  const recentDays = new Set(days.slice(-RECENT_DAYS));
  const hasEarlier = days.length > RECENT_DAYS;
  const sessions = days.map((date) => {
    const d = shots.filter((x) => x.date === date);
    const f = d.filter((x) => x.first);
    return { date, shots: d.length, hits: d.filter((x) => x.hit).length, firsts: f.length, firstHits: f.filter((x) => x.hit).length };
  });
  const bands = new Map();
  const blank = () => ({ firsts: 0, firstHits: 0 });
  for (const x of shots) {
    if (!x.first) continue;
    const from = Math.floor(Math.round(toUnit(x.rangeM)) / bandSize) * bandSize;
    const b = bands.get(from) || { from, to: from + bandSize, recent: blank(), earlier: blank(), all: blank() };
    for (const k of ['all', recentDays.has(x.date) ? 'recent' : 'earlier']) {
      b[k].firsts++;
      if (x.hit) b[k].firstHits++;
    }
    bands.set(from, b);
  }
  const missed = shots.filter((x) => !x.hit);
  const misses = {
    total: missed.length,
    marked: missed.filter((x) => x.missV || x.missH).length,
    high: missed.filter((x) => x.missV === 'high').length,
    low: missed.filter((x) => x.missV === 'low').length,
    left: missed.filter((x) => x.missH === 'left').length,
    right: missed.filter((x) => x.missH === 'right').length,
  };
  const firsts = shots.filter((x) => x.first);
  const cold = shots.filter((x) => x.cold);
  return {
    unit,
    sessions,
    hasEarlier,
    recentDays: [...recentDays],
    bands: [...bands.values()].sort((a, b) => a.from - b.from),
    misses,
    firsts: { shots: firsts.length, hits: firsts.filter((x) => x.hit).length },
    cold: { shots: cold.length, hits: cold.filter((x) => x.hit).length },
    // Elevation misses by band, to say where high/low misses happen.
    elevByBand: missed
      .filter((x) => x.missV)
      .reduce((m, x) => {
        const from = Math.floor(Math.round(toUnit(x.rangeM)) / bandSize) * bandSize;
        const e = m[from] || { high: 0, low: 0 };
        e[x.missV]++;
        m[from] = e;
        return m;
      }, {}),
  };
}

const MIN_FIRSTS = 10; // first-round shots before any advice
const MIN_BAND = 5; // first-round shots in a band before judging it
const rate = (o) => (o.firsts ? o.firstHits / o.firsts : null);

/**
 * "What to practice next": plain advice from the numbers, most useful
 * first. Each item: { key, title, text, href? }. Says nothing it can't back
 * with the record.
 */
export function practiceAdvice(p, { shooterType = '' } = {}) {
  const out = [];
  const u = p.unit;
  if (p.firsts.shots < MIN_FIRSTS) {
    out.push({
      key: 'record',
      title: 'Record more shots',
      text: `${p.firsts.shots} first-round shot${p.firsts.shots === 1 ? '' : 's'} recorded so far. Tap Hit or Miss after each shot on the Shoot tab, and mark where misses went. Advice starts at ${MIN_FIRSTS}.`,
      href: '#shoot',
    });
    return out;
  }
  const m = p.misses;
  const wind = m.left + m.right;
  const elev = m.high + m.low;
  if (wind + elev >= 4) {
    if (wind >= 2 * elev) {
      out.push({
        key: 'wind',
        title: 'Work on wind calls',
        text: `${wind} of your marked misses went left or right, ${elev} high or low: elevation is working, the wind call is costing you hits. Practice in wind at your middle distances, use the wind brackets, and call the wind before you look at the app.`,
        href: '#shoot',
      });
    } else if (elev >= 2 * wind) {
      const one = m.high >= 3 * Math.max(1, m.low) ? 'high' : m.low >= 3 * Math.max(1, m.high) ? 'low' : '';
      const worst = Object.entries(p.elevByBand).sort((a, b) => b[1].high + b[1].low - (a[1].high + a[1].low))[0];
      out.push({
        key: 'elev',
        title: one ? `Your misses go ${one}: true your DOPE` : 'Check your elevation',
        text: one
          ? `${m[one]} of ${elev} high/low misses went ${one}${worst ? `, most at ${worst[0]}–${Number(worst[0]) + 99} ${u}` : ''}. That's the calculation, not you: save the elevation that hit there as DOPE, then True from several entries.`
          : `${elev} of your marked misses went high or low, ${wind} left or right. Check the range with a rangefinder before each shot, and confirm your DOPE at the distances you miss.`,
        href: '#dope',
      });
    } else {
      out.push({
        key: 'both',
        title: 'Misses go every way',
        text: `${wind} left/right and ${elev} high/low. With no pattern, it's usually the shooter: work on position and trigger at a distance you hit most of the time, then move back.`,
      });
    }
  } else if (m.total >= 4 && m.marked < 4) {
    out.push({
      key: 'mark',
      title: 'Mark where your misses go',
      text: `${m.total} misses recorded, ${m.marked} marked. After a miss, tap High, Low, Left or Right: that's how the app tells a wind problem from an elevation one.`,
      href: '#shoot',
    });
  }
  // Distance: where you can count on one shot, and where it falls off.
  const judged = p.bands.filter((b) => b.all.firsts >= MIN_BAND);
  const sure = judged.filter((b) => rate(b.all) >= 0.8).pop();
  const drop = judged.find((b) => rate(b.all) < 0.5);
  if (drop) {
    out.push({
      key: 'distance',
      title: `Practice at ${drop.from}–${drop.to - 1} ${u}`,
      text: `Your first-round hits drop to ${Math.round(rate(drop.all) * 100)}% there (${drop.all.firstHits}/${drop.all.firsts}). Spend your next session at that distance, marking every miss.`,
    });
  }
  if (sure && shooterType !== 'prs') {
    out.push({
      key: 'confident',
      title: shooterType === 'hunter' ? `Your one-shot range: ${sure.to - 1} ${u}` : `Confident to ${sure.to - 1} ${u}`,
      text: `You hit ${Math.round(rate(sure.all) * 100)}% of first-round shots at ${sure.from}–${sure.to - 1} ${u} (${sure.all.firstHits}/${sure.all.firsts}).${shooterType === 'hunter' ? ' On game, keep to the distance your record backs up, and practice past it at the range.' : ''}`,
    });
  }
  if (p.cold.shots >= 3) {
    const cr = p.cold.hits / p.cold.shots;
    const fr = p.firsts.hits / p.firsts.shots;
    if (cr < fr - 0.2) {
      out.push({
        key: 'cold',
        title: 'Cold-bore shots miss more',
        text: `${p.cold.hits} of ${p.cold.shots} cold-bore hits (${Math.round(cr * 100)}%) against ${Math.round(fr * 100)}% for first-round shots overall. Record where cold-bore shots land so the app can offset the first shot.`,
      });
    }
  }
  if (p.hasEarlier) {
    const sum = (list) => list.reduce((a, s) => ({ firsts: a.firsts + s.firsts, firstHits: a.firstHits + s.firstHits }), { firsts: 0, firstHits: 0 });
    const rec = sum(p.sessions.filter((s) => p.recentDays.includes(s.date)));
    const ear = sum(p.sessions.filter((s) => !p.recentDays.includes(s.date)));
    if (rec.firsts >= MIN_BAND && ear.firsts >= MIN_BAND) {
      const d = Math.round((rate(rec) - rate(ear)) * 100);
      if (Math.abs(d) >= 10)
        out.push({
          key: 'trend',
          title: d > 0 ? `Up ${d} points lately` : `Down ${-d} points lately`,
          text: `First-round hits on your last ${p.recentDays.length} range days: ${Math.round(rate(rec) * 100)}%, against ${Math.round(rate(ear) * 100)}% before.${d < 0 ? ' Check for a change: ammo lot, zero, scope, or distances you shot.' : ''}`,
        });
    }
  }
  return out;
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
