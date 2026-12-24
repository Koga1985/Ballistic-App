// Shared state and helpers for the screens: units, formatting, toasts and undo,
// and the ballistic solution in the user's units.
import * as store from './store.js';
import { solve, zonesForRange, applyZeroShift, zeroedWith } from './solver.js';
import { searchLibrary, loadFieldsFrom } from './bullets.js';
import { radTo, toRad, fToC, cToF, hPaToInHg, inHgToHPa } from './units.js';
import { conditionsSource, fmtIn } from './ui-shoot.js';
import { field } from './ui-rifles.js';
import { rerender } from './app.js';

// Screen state that several files change. (ES modules cannot assign to a
// variable imported from another file, so these live on one shared object.)
export const ui = {
  pendingDope: null, // prefilled DOPE entry when coming from the Shoot screen
  pendingImport: null, // a backup file read and waiting for merge / replace
  windCarried: null, // the wind found set when the app opened, until checked or changed
  storagePersisted: null, // true when Chrome promised not to clear our data
  offlineReady: false, // service worker installed, app cached
  undoCopy: null,
  lastSpoken: '',
  editingTargets: false,
  timerRun: null,
  timerTick: null,
  audio: null,
  libResults: [],
  scopeResults: [],
  canResults: [],
  addLoads: [],
  devDraft: null,
  leafletMap: null,
  mapLayers: {},
  mapCalc: null,
  mapShapes: [],
  currentShare: null,
  incomingGun: null,
  chronoDraft: null,
  fitState: { loadId: null, exclude: new Set(), result: null },
  wantAwake: false,
  wakeLock: null,
};

export let state = store.load();
// A moving target is for the shot at hand: never carried over to the next
// time the app opens (a lead left on from a hunt throws every hold off).
if (state.shot) state.shot.targetMph = 0;
// Same for the up/down angle, unless a saved target (which carries its own
// angle) is still picked: yesterday's ridge shouldn't bend today's holds.
if (state.shot && !state.shot.targetId) state.shot.lookAngleDeg = 0;

/** The wind settings in one string, to notice when they change. */
export function windSig(sh = state.shot) {
  return JSON.stringify([Number(sh.windMph) || 0, Number(sh.windFromDeg) || 0, !!sh.windZonesOn, sh.windZonesOn ? sh.windZones : null]);
}
if (state.shot && windSet(state.shot)) ui.windCarried = windSig(state.shot);
// Data saved before windAt existed: don't let the first save stamp it "just now".
if (state.shot && state.shot.windSig === undefined) state.shot.windSig = windSig(state.shot);

/** True when any wind is set (one value, or by distance). */
export function windSet(sh = state.shot) {
  return (Number(sh.windMph) || 0) > 0 || (!!sh.windZonesOn && (sh.windZones || []).some((z) => (Number(z.mph) || 0) > 0));
}
export const app = document.getElementById('app');
export const tabs = document.getElementById('tabs');

/** Save, and say so when storage is full: never lose a change silently. */
export function persist() {
  // When the wind was last changed, for "set yesterday: check it".
  if (state.shot && state.shot.windSig !== windSig()) {
    state.shot.windSig = windSig();
    state.shot.windAt = new Date().toISOString();
  }
  const r = store.save(state);
  const was = ui.saveFailed;
  ui.saveFailed = r === 'failed';
  if (r === 'failed') {
    toast('Storage is full: this change is NOT saved. Back up now, then delete old recorded shots or restore points.', true);
  } else if (r === 'trimmed') {
    toast('Storage was nearly full: older restore points were removed to make room. Back up soon.', true);
  } else if (was) {
    toast('Saved again.');
  }
  return r;
}
export function setState(s) {
  state = s;
}

// ---------- helpers ----------

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const fmt = (v, d = 1) => {
  if (!Number.isFinite(v)) return '–';
  const t = v.toFixed(d);
  return Number(t) === 0 ? (0).toFixed(d) : t; // no "-0.0"
};
export const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

export function toast(msg, bad = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = bad ? 'show bad' : 'show';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.className = ''), 3500);
}

// Deleting asks nothing: it happens, and the toast offers Undo for a few
// seconds. undoPoint() keeps a copy of everything before the change.

export function undoPoint(message) {
  ui.undoCopy = JSON.stringify(state);
  setTimeout(() => {
    persist();
    const el = document.getElementById('toast');
    el.innerHTML = `<span>${esc(message)}</span> <button type="button" class="toast-undo" data-undo>Undo</button>`;
    el.className = 'show undo';
    clearTimeout(toast.t);
    toast.t = setTimeout(() => {
      el.className = '';
      ui.undoCopy = null;
    }, 7000);
  });
  return true;
}

document.getElementById('toast').addEventListener('click', (e) => {
  if (!e.target.closest('[data-undo]') || !ui.undoCopy) return;
  setState(store.normalize(JSON.parse(ui.undoCopy)));
  ui.undoCopy = null;
  persist();
  toast('Put back.');
  rerender();
});

export const S = () => state.settings;

/**
 * Is a tool shown up front for this shooter? Types: 'hunter', 'prs',
 * 'range'. Before a type is picked everything is shown; tools not up front
 * stay under "More tools".
 */
export const forType = (...types) => !S().shooterType || types.includes(S().shooterType);

export const SHOOTER_TYPES = [
  ['hunter', 'Hunting', 'Point-blank range, ethical range, moving animals, legal light'],
  ['prs', 'PRS and matches', 'Stages, the stage timer, wind brackets, hit rates'],
  ['range', 'Range and practice', 'Recording hits, spotting corrections, truing, load development'],
];
export const ru = () => S().rangeUnit;
export const showTemp = (f) => (S().tempUnit === 'C' ? fToC(f) : f);
export const readTemp = (v) => (S().tempUnit === 'C' ? cToF(v) : v);
export const showPress = (p) => (S().pressureUnit === 'hPa' ? inHgToHPa(p) : p);
export const readPress = (v) => (S().pressureUnit === 'hPa' ? hPaToInHg(v) : v);
export const showWind = (mph) => (S().windUnit === 'm/s' ? mph * 0.44704 : mph);
export const readWind = (v) => (S().windUnit === 'm/s' ? v / 0.44704 : v);
export const tempLabel = () => `°${S().tempUnit}`;
// Lengths (sight height, target sizes, impact offsets) follow the range
// unit: inches with yards, centimetres with metres. Stored in inches.
export const metric = () => ru() === 'm';
export const lenLabel = () => (metric() ? 'cm' : 'in');
export const showLen = (inches) => (metric() ? inches * 2.54 : inches);
export const readLen = (v) => (metric() ? v / 2.54 : v);
export const fmtLen = (inches, d = 1) => `${fmt(showLen(inches), metric() ? d : d)}${metric() ? ' cm' : '"'}`;
// An impact offset at 100 yd, shown as cm at 100 m (same angle).
export const showShift = (inAt100yd) => (metric() ? (inAt100yd * 2.54) / 0.9144 : inAt100yd);
export const readShift = (v) => (metric() ? (v * 0.9144) / 2.54 : v);
const shiftLabel = () => (metric() ? 'cm at 100 m' : 'in at 100 yd');

/** Form fields stored in one unit and shown in the user's (data-unit). */
export const UNITS = {
  dist: { label: () => ru(), show: (yd) => (metric() ? yd * 0.9144 : yd), read: (v) => (metric() ? v / 0.9144 : v), dp: 1 },
  len: { label: lenLabel, show: showLen, read: readLen, dp: 2 },
  temp: { label: tempLabel, show: (f) => showTemp(f), read: (v) => readTemp(v), dp: 1 },
  press: { label: () => S().pressureUnit, show: (p) => showPress(p), read: (v) => readPress(v), dp: 2 },
  perTemp: {
    label: () => `fps per ${tempLabel()}`,
    show: (v) => (S().tempUnit === 'C' ? v * 1.8 : v),
    read: (v) => (S().tempUnit === 'C' ? v / 1.8 : v),
    dp: 2,
  },
  shift: { label: shiftLabel, show: (v) => showShift(v), read: (v) => readShift(v), dp: 2 },
};

/** A form field in the user's units: label gets the unit, value converted. */
export function ufield(label, kind, name, value, attrs = '', help = '') {
  const u = UNITS[kind];
  const n = Number(value);
  const shown = value === '' || value === null || value === undefined || !Number.isFinite(n) ? value : fmtIn(u.show(n), u.dp);
  return field(`${label} (${u.label()})`, name, shown, `${attrs} data-unit="${kind}"`, help);
}

export function selected() {
  const gun = store.findGun(state, state.selection.gunId);
  const load = gun ? gun.loads.find((l) => l.id === state.selection.loadId) || null : null;
  return { gun, load };
}

export function ensureSelection() {
  const { gun, load } = selected();
  if (gun && load) return;
  for (const g of state.guns) {
    if (g.loads.length) {
      state.selection = { gunId: g.id, loadId: g.loads[0].id };
      return;
    }
  }
  state.selection = { gunId: null, loadId: null };
}

/** Ammo temperature entered within the last 12 hours, else NaN (use the air's). */
export function ammoTempF(c = state.conditions) {
  const t = num(c.ammoTempF);
  const at = Date.parse(c.ammoTempAt || '');
  return Number.isFinite(t) && Number.isFinite(at) && Date.now() - at < 12 * 3600e3 ? t : NaN;
}

export function envFromConditions(c = state.conditions) {
  return {
    tempF: num(c.tempF),
    ammoTempF: c === state.conditions ? ammoTempF(c) : NaN,
    pressureInHg: num(c.pressureInHg),
    humidity: Number.isFinite(num(c.humidity)) ? num(c.humidity) : 0,
    latitude: num(c.latitude),
  };
}

export function profileSelect(id = 'profile') {
  const opts = state.guns
    .filter((g) => g.loads.length)
    .map(
      (g) =>
        `<optgroup label="${esc(store.gunLabel(g))}">${g.loads
          .map(
            (l) =>
              `<option value="${g.id}|${l.id}" ${g.id === state.selection.gunId && l.id === state.selection.loadId ? 'selected' : ''}>${esc(store.gunLabel(g))} · ${esc(store.loadLabel(l))}</option>`,
          )
          .join('')}</optgroup>`,
    )
    .join('');
  return `<select id="${id}" data-action="select-profile">${opts}</select>`;
}

export function noProfiles() {
  return welcomeCard();
}

export function welcomeCard() {
  return `<div class="card empty welcome">
    <h2>Welcome</h2>
    <p>Four steps and the app can call your shots:</p>
    <ol class="steps">
      <li><b>Rifle and scope:</b> sight height, zero distance, turret clicks.</li>
      <li><b>Load:</b> pick the bullet or factory round from the library, then your muzzle velocity.</li>
      <li><b>Check the zero.</b></li>
      <li><b>Weather</b> for where you are.</li>
    </ol>
    <p class="muted small">Each load keeps its own DOPE. Everything stays on this phone.</p>
    <div class="row">
      <a class="btn primary" href="#gun/new">Set up my rifle</a>
      <button class="btn" data-action="sample-load">Try it with sample data</button>
    </div>
  </div>`;
}

export function viewSetup() {
  const real = state.guns.filter((g) => !g.sample);
  const gun = real.find((g) => g.id === state.selection.gunId) || real[0];
  const load = gun ? gun.loads.find((l) => l.id === state.selection.loadId) || gun.loads[0] : null;
  const c = state.conditions;
  const step = (done, title, body) =>
    `<li class="${done ? 'done' : ''}"><div><b>${done ? '✓ ' : ''}${title}</b>${body ? `<div class="small">${body}</div>` : ''}</div></li>`;
  const zeroBody = gun
    ? `${esc(store.gunLabel(gun))}: zeroed at ${fmt(UNITS.dist.show(Number(gun.zeroRange) || 100), 0)} ${ru()}, scope ${fmtLen(Number(gun.sightHeight) || 0, 2)} over the bore, ${esc(gun.optic.turretUnits)} turrets at ${esc(gun.optic.clickValue)} per click.
      <div class="row"><button class="btn small ${state.meta.zeroOk ? '' : 'primary'}" data-action="setup-zero-ok">${state.meta.zeroOk ? 'Checked' : 'That is right'}</button><a class="btn small" href="#gun/${gun.id}">Change it</a></div>
      <div class="muted">Sight height is measured from the middle of the bore to the middle of the scope.</div>`
    : '';
  const wxBody = c.fetchedAt
    ? esc(conditionsSource())
    : `<button class="btn small primary" data-action="weather">Get weather here</button> <span class="muted">or enter it on the Shoot tab.</span>`;
  return `<div class="card">
    <h2>Set up</h2>
    <ol class="steps setup">
      ${step(!!gun, 'Rifle and scope', gun ? esc(store.gunLabel(gun)) : '<a class="btn small primary" href="#gun/new">Add a rifle</a>')}
      ${step(!!load, 'Load', load ? esc(store.loadLabel(load)) : gun ? `<a class="btn small primary" href="#load/${gun.id}/new">Add a load</a>` : '')}
      ${step(!!state.meta.zeroOk, 'Check the zero', zeroBody)}
      ${step(!!c.fetchedAt, 'Weather', gun ? wxBody : '')}
    </ol>
    <div class="row">
      <button class="btn primary" data-action="setup-done" ${load ? '' : 'disabled'}>Go shoot</button>
      <button class="btn" data-action="setup-done" data-skip="1">Skip</button>
    </div>
    <p class="hint">After setup the Shoot tab opens in Trigger view: the dial, the hold and the wind in big type. Full view is one tap away.</p>
  </div>`;
}

export function sampleGun() {
  const gun = store.newGun();
  Object.assign(gun, {
    name: 'Sample 6.5 Creedmoor',
    caliber: '6.5 Creedmoor',
    action: 'bolt',
    barrelLength: 24,
    twist: 8,
    sightHeight: 1.75,
    zeroRange: 100,
    sample: true,
  });
  gun.optic = { ...gun.optic, name: 'Sample 5-25x FFP', turretUnits: 'MIL', clickValue: 0.1, reticleUnits: 'MIL', focalPlane: 'FFP' };
  const load = store.newLoad();
  const hit = searchLibrary('6.5 creedmoor 140 eld match', 5).find((e) => e.kind === 'factory');
  Object.assign(load, hit ? loadFieldsFrom(hit) : { bullet: '140 gr', weight: 140, diameter: 0.264, dragModel: 'G7', bc: 0.326, muzzleVelocity: 2710 });
  load.name = 'Sample: 140 gr factory match';
  if (hit) Object.assign(load, { mvSource: 'box', boxVelocity: hit.muzzleVelocity, boxBarrelIn: hit.barrelIn || '' });
  load.mvTempF = 59;
  load.ammo = { onHand: 60, lowWarn: 20, lots: [] };
  gun.loads.push(load);
  return gun;
}

// ---------- solution ----------

export function computeAt(rangesM, gun, load, shot = state.shot, env = envFromConditions()) {
  const s = {
    lookAngleDeg: num(shot.lookAngleDeg) || 0,
    windMph: num(shot.windMph) || 0,
    windFromDeg: num(shot.windFromDeg) || 0,
    azimuthDeg: num(shot.azimuthDeg),
    spinDrift: shot.spinDrift !== false,
    aeroJump: shot.aeroJump !== false,
    coriolis: !!shot.coriolis,
    windBracketsMph: shot.windBracketsMph || bracketSpeedsMph(),
  };
  if (shot.windZonesOn) s.windZones = zonesForRange(shot.windZones, num(shot.rangeM)) || undefined;
  const zw = zeroWith(gun, load, env);
  const shift = activeShift(gun);
  let fired = zw ? zw.load : load;
  if (Number(shift?.mvFps)) fired = { ...fired, mvChangeFps: Number(shift.mvFps) };
  let res = solve(gun, fired, env, s, rangesM);
  if (zw) res = { ...res, rows: applyZeroShift(res.rows, zw.shift), zeroWith: zw.zeroLoad };
  return shift ? { ...res, rows: applyZeroShift(res.rows, shift), shift } : res;
}

/**
 * The load as fired when it's shot on another load's zero (see zeroedWith),
 * or null. Never throws: a broken zero load just means "own zero".
 */
export function zeroWith(gun, load, env = envFromConditions()) {
  try {
    return zeroedWith(gun, load, env);
  } catch {
    return null;
  }
}

/** For truing: the load as fired and the elevation to add to a DOPE entry to undo the measured offset. */
export function truingLoad(gun, load) {
  const zw = zeroWith(gun, load);
  return zw ? { load: zw.load, addRad: Math.atan2(zw.shift.upIn, 3600) } : { load, addRad: 0 };
}

/**
 * The solution for the shot about to be fired: computeAt plus the cold-bore
 * correction when this is the rifle's first shot of the day and its cold-bore
 * shift is known (impact high → dial less). Range cards don't use it.
 */
export function computeShot(rangesM, gun, load, shot = state.shot) {
  const res = computeAt(rangesM, gun, load, shot);
  const cb = store.coldBoreNow(gun);
  if (!cb) return res;
  const rows = res.rows.map((r) => ({
    ...r,
    elevRad: r.elevRad - cb.upRad,
    windRad: r.windRad - cb.rightRad,
    windBrackets: (r.windBrackets || []).map((w) => ({ ...w, windRad: w.windRad - cb.rightRad })),
  }));
  return { ...res, rows, coldBore: cb };
}

/**
 * Turret tracking: the fraction of the dialed amount the scope really moves
 * (from a tall-target test; 1 when untested). Dial values are divided by it.
 */
export function trackingOf(gun) {
  const p = num(gun?.optic?.elevationTracking);
  return p >= 80 && p <= 120 ? p / 100 : 1;
}

/** Elevation to dial, in turret units, for a true angle. */
export const dialElev = (gun, rad) => radTo(gun.optic.turretUnits, rad) / trackingOf(gun);

/**
 * When a shot needs more elevation than the turret has: dial the top of the
 * turret and hold the rest in the reticle. Returns null when it fits (or the
 * travel is not set), else { dial, hold, tu, rtu } with dial in turret units
 * and hold in reticle units (a true angle: tracking only affects the dial).
 */
export function travelSplit(gun, rad) {
  if (holdOptic(gun) || bdcOptic(gun)) return null;
  const o = gun?.optic || {};
  const max = num(o.maxElevation);
  const e = dialElev(gun, rad);
  if (!(max > 0) || !(e > max + 1e-9)) return null;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const restRad = toRad(tu, (e - max) * trackingOf(gun));
  return { dial: max, hold: radTo(rtu, restRad) * retScale(gun), tu, rtu };
}

/** A red dot or a digital scope: no turret to dial in a string, so holds are shown as a length at the target. */
export const holdOptic = (gun) => gun?.optic?.kind === 'dot' || gun?.optic?.kind === 'digital';
/** A scope with a BDC reticle: elevation is held on the marks, not dialed. */
export const bdcOptic = (gun) => !holdOptic(gun) && gun?.optic?.reticleStyle === 'bdc';
export const bdcOf = (gun) => ({ dot: gun.optic.bdcDot, ring: gun.optic.bdcRing, arc: gun.optic.bdcArc, marks: gun.optic.bdcMarks });
/**
 * Second focal plane: the reticle's marks cover more at less than the
 * calibrated power. Multiply a true angle (in reticle units) by this to
 * get the reticle reading to hold at the power in use (1 when it doesn't apply).
 */
export function retScale(gun) {
  const o = gun?.optic;
  if (!o || holdOptic(gun) || o.focalPlane !== 'SFP') return 1;
  const cal = Number(o.calibratedMag);
  const now = Number(o.powerNow);
  return cal > 0 && now > 0 && now !== cal ? now / cal : 1;
}
/** A hold as the reticle reads at the power in use. */
export const retHold = (gun, rad) => radTo(gun.optic.reticleUnits || gun.optic.turretUnits, rad) * retScale(gun);
/** The powers to offer for a second focal plane scope: from its name (e.g. "1-6x24") and the calibrated power. */
export function powerChoices(gun) {
  const o = gun?.optic;
  if (!o || holdOptic(gun) || o.focalPlane !== 'SFP' || !(Number(o.calibratedMag) > 0)) return [];
  const m = String(o.name || '').match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*x/i);
  const cal = Number(o.calibratedMag);
  if (!m) return [cal];
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  // At most about six buttons, so they fit on one row of a phone.
  const build = (step) => {
    const set = new Set([lo, hi, cal]);
    // Skip a step that lands right next to the lowest or highest power.
    for (let p = Math.ceil(lo / step) * step; p < hi; p += step) if (p - lo >= step / 2 && hi - p >= step / 2) set.add(p);
    return [...set].filter((p) => p >= lo && p <= hi).sort((a, b) => a - b);
  };
  // Prefer a step that ends on the top power (5, 10, 15, 20, 25 on a 5-25).
  const steps = [1, 2, 3, 4, 5, 10];
  for (const step of [...steps.filter((x) => hi % x === 0), ...steps]) {
    const list = build(step);
    if (list.length <= 6) return list;
  }
  return build(10);
}
/** "at 4×" when the holds are converted for a power other than the calibrated one. */
export function powerNote(gun) {
  return retScale(gun) !== 1 ? `at ${gun.optic.powerNow}×` : '';
}

/** Column heading for elevation on a card: what you do with the number. */
export const elevHead = (gun) =>
  holdOptic(gun) ? `Hold ${holdUnit()}` : bdcOptic(gun) ? `Hold ${gun.optic.reticleUnits || gun.optic.turretUnits}` : `Elev ${gun.optic.turretUnits}`;
/** The unit holds are shown in for those optics: inches, or cm in metric. */
export const holdUnit = () => (metric() ? 'cm' : 'in');
/** An angle as a length at the target (+ = high / right), in holdUnit(). */
export function holdLen(rad, rangeM) {
  const m = Math.tan(rad) * rangeM;
  return metric() ? m * 100 : m / 0.0254;
}
/** A hold length for a card: 0.1 below 10, whole numbers above. */
export const fmtHold = (v) => fmt(v, Math.abs(v) >= 10 ? 0 : 1);
/** A wind cell (signed): reticle units, or a length at the target for a hold optic. */
export function windCell(gun, rad, rangeM, rd) {
  return holdOptic(gun) ? fmtHold(holdLen(rad, rangeM)) : fmt(retHold(gun, rad), rd);
}

/**
 * A red dot hold in the dot's own terms, or ''. upMoa: how far to hold high
 * (negative = low). With a ring: "bottom of the ring on the target"; else in
 * dot widths when that is a handy count.
 */
export function dotPhrase(optic, upMoa) {
  if (optic?.kind !== 'dot') return '';
  const a = Math.abs(upMoa);
  const dot = num(optic.dotMoa);
  const ring = num(optic.ringMoa);
  const below = upMoa > 0; // holding high puts the target below the dot
  if (a < Math.max(dot > 0 ? dot / 2 : 0.5, 0.5)) return 'Dot on the target.';
  if (ring > 0) {
    const f = a / (ring / 2);
    if (f >= 0.85 && f <= 1.15) return `Put the ${below ? 'bottom' : 'top'} of the ring on the target.`;
    if (f >= 0.4 && f <= 0.6) return `Put the target halfway between the dot and the ${below ? 'bottom' : 'top'} of the ring.`;
    if (f > 0.6 && f < 1.3) return `Put the target ${fmt(f * 100, 0)}% of the way from the dot to the ${below ? 'bottom' : 'top'} of the ring.`;
  }
  if (dot > 0 && a / dot <= 8) {
    const n = Math.round((a / dot) * 2) / 2;
    return `Put the target about ${n} dot width${n === 1 ? '' : 's'} ${below ? 'below' : 'above'} the dot.`;
  }
  return '';
}

/** Elevation for a card cell: "12.3", or "45.0+2.3" (dial the top, then hold the rest); "↑6.2" (a hold) for a red dot. */
export function cardElev(gun, rad, d, rangeM) {
  if (holdOptic(gun) && rangeM > 0) return `${rad >= 0 ? '↑' : '↓'}${fmtHold(Math.abs(holdLen(rad, rangeM)))}`;
  if (bdcOptic(gun) && Math.abs(retHold(gun, rad)) < 0.05) return '0';
  if (bdcOptic(gun)) return `${rad >= 0 ? '↑' : '↓'}${fmt(Math.abs(retHold(gun, rad)), 1)}`;
  const sp = travelSplit(gun, rad);
  return sp ? `${fmt(sp.dial, d)}+${fmt(sp.hold, sp.rtu === 'MIL' ? 1 : 2)}` : fmt(dialElev(gun, rad), d);
}

/** The point-of-impact setup in use on this rifle (suppressor etc.), or null. */
export function activeShift(gun) {
  return (gun?.zeroShifts || []).find((z) => z.id === gun.activeShift) || null;
}

export function scopeSelect(gun) {
  if (!gun?.altScopes?.length) return '';
  return `<label class="full">Scope<select data-action="select-scope">
    <option value="" selected>${esc(store.scopeName(gun.optic))} (on now)</option>
    ${gun.altScopes.map((x) => `<option value="${x.id}">${esc(store.scopeName(x.optic))}</option>`).join('')}
  </select></label>`;
}

/** What a card says about the setup it was worked out for. */
export function setupText(gun) {
  const s = activeShift(gun);
  if (!s) return 'As zeroed (no setup)';
  const mv = Number(s.mvFps) || 0;
  return `Setup: ${s.name}${mv ? ` (${mv > 0 ? '+' : ''}${mv} fps)` : ''}`;
}

/** The load as fired with the picked setup's velocity change, for hunting limits. */
export function setupLoad(gun, load) {
  const mv = Number(activeShift(gun)?.mvFps) || 0;
  return mv ? { ...load, mvChangeFps: mv } : load;
}

export function shiftSelect(gun) {
  if (!gun?.zeroShifts?.length) return '';
  return `<label class="full">Setup<select data-action="select-shift">
    <option value="">As zeroed</option>
    ${gun.zeroShifts.map((z) => `<option value="${z.id}" ${z.id === gun.activeShift ? 'selected' : ''}>${esc(z.name)} (${fmtSigned(z.upIn)} up, ${fmtSigned(z.rightIn)} right @100 ${metric() ? 'm' : 'yd'}${Number(z.mvFps) ? `, ${z.mvFps > 0 ? '+' : ''}${z.mvFps} fps` : ''})</option>`).join('')}
  </select></label>`;
}

export const fmtSigned = (v) => {
  const n = Number(fmtIn(showShift(Number(v) || 0), 1)) || 0;
  return `${n > 0 ? '+' : ''}${n}${metric() ? ' cm' : '"'}`;
};

/** Wind bracket speeds from Settings, in mph (entered in the user's wind unit). */
export function bracketSpeedsMph() {
  return String(S().windBrackets ?? '')
    .split(/[ ,;/]+/)
    .map(Number)
    .filter((x) => Number.isFinite(x) && x > 0)
    .slice(0, 5)
    .map((v) => readWind(v));
}

export const windLabel = (mph) => `${fmt(showWind(mph), S().windUnit === 'm/s' ? 1 : 0)}`.replace(/\.0$/, '');

/** Full-value (90°) crosswind holds for the bracket speeds: pure wind, no spin drift. */
export function fullValueBrackets(rangesM, gun, load, env = envFromConditions()) {
  const res = computeAt(rangesM, gun, load, { ...state.shot, windMph: 0, windZonesOn: false, windFromDeg: 90, spinDrift: false, coriolis: false }, env);
  return res.rows.map((r) => r.windBrackets.map((b) => ({ mph: b.mph, rad: Math.abs(b.windRad) })));
}

export function dirLabel(rad, pos, neg) {
  if (Math.abs(rad) < 1e-7) return '';
  return rad > 0 ? pos : neg;
}
