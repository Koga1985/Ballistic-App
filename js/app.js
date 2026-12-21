import * as store from './store.js';
import { solve, zonesForRange, trueMuzzleVelocity, trueBallisticCoefficient, fitMvBc, trackingPercent, applyZeroShift } from './solver.js';
import { pointBlank, ethicalRange, leadRad } from './hunting.js';
import { reticleSvg } from './reticle.js';
import { distanceBearing, slant, compassPoint, fetchElevations } from './geo.js';
import { encodeGun, decodeGun, shareUrl, gunFileJson, QR_COMFORTABLE, QR_MAX } from './share.js';
import { analyze as analyzeDev, chartSvg as devChartSvg, groupMoa } from './loaddev.js';
import { parseChrono, guessUnit, stats as chronoStats, tempSensitivity } from './chrono.js';
import { airProperties, standardAt } from './atmosphere.js';
import { sunTimes, legalLight } from './sun.js';
import { parseKestrel } from './kestrel.js';
import { errorBudget, hitProbability } from './wez.js';
import { parseCommand, spokenSolution } from './voice.js';
import { getPosition, fetchConditions, relativeWindDeg, degToClock } from './weather.js';
import { readHeading, readTilt } from './compass.js';
import { searchLibrary, loadFieldsFrom, bulletLabel, factoryLabel, barrelNote, CARTRIDGES } from './bullets.js';
import { radTo, toRad, rangeToM, mToRange, fToC, cToF, hPaToInHg, inHgToHPa } from './units.js';

let state = store.load();
const app = document.getElementById('app');
const tabs = document.getElementById('tabs');
let pendingDope = null; // prefilled entry when coming from the Shoot screen
let pendingImport = null; // a backup file read and waiting for merge / replace
let storagePersisted = null; // true when Chrome promised not to clear our data
let offlineReady = false; // service worker installed, app cached

const persist = () => store.save(state);

// ---------- helpers ----------

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmt = (v, d = 1) => {
  if (!Number.isFinite(v)) return '–';
  const t = v.toFixed(d);
  return Number(t) === 0 ? (0).toFixed(d) : t; // no "-0.0"
};
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));

function toast(msg, bad = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = bad ? 'show bad' : 'show';
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.className = ''), 3500);
}

const S = () => state.settings;
const ru = () => S().rangeUnit;
const showTemp = (f) => (S().tempUnit === 'C' ? fToC(f) : f);
const readTemp = (v) => (S().tempUnit === 'C' ? cToF(v) : v);
const showPress = (p) => (S().pressureUnit === 'hPa' ? inHgToHPa(p) : p);
const readPress = (v) => (S().pressureUnit === 'hPa' ? hPaToInHg(v) : v);
const showWind = (mph) => (S().windUnit === 'm/s' ? mph * 0.44704 : mph);
const readWind = (v) => (S().windUnit === 'm/s' ? v / 0.44704 : v);
const tempLabel = () => `°${S().tempUnit}`;

function selected() {
  const gun = store.findGun(state, state.selection.gunId);
  const load = gun ? gun.loads.find((l) => l.id === state.selection.loadId) || null : null;
  return { gun, load };
}

function ensureSelection() {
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

function envFromConditions(c = state.conditions) {
  return {
    tempF: num(c.tempF),
    pressureInHg: num(c.pressureInHg),
    humidity: Number.isFinite(num(c.humidity)) ? num(c.humidity) : 0,
    latitude: num(c.latitude),
  };
}

function profileSelect(id = 'profile') {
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

function noProfiles() {
  return `<div class="card empty">
    <h2>No rifle yet</h2>
    <p>Add a rifle with its scope, then a load (bullet and muzzle velocity). Each load keeps its own DOPE.</p>
    <a class="btn primary" href="#gun/new">Add a rifle</a>
  </div>`;
}

// ---------- solution ----------

function computeAt(rangesM, gun, load, shot = state.shot, env = envFromConditions()) {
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
  const res = solve(gun, load, env, s, rangesM);
  const shift = activeShift(gun);
  return shift ? { ...res, rows: applyZeroShift(res.rows, shift), shift } : res;
}

/**
 * Turret tracking: the fraction of the dialed amount the scope really moves
 * (from a tall-target test; 1 when untested). Dial values are divided by it.
 */
function trackingOf(gun) {
  const p = num(gun?.optic?.elevationTracking);
  return p >= 80 && p <= 120 ? p / 100 : 1;
}

/** Elevation to dial, in turret units, for a true angle. */
const dialElev = (gun, rad) => radTo(gun.optic.turretUnits, rad) / trackingOf(gun);

/** The point-of-impact setup in use on this rifle (suppressor etc.), or null. */
function activeShift(gun) {
  return (gun?.zeroShifts || []).find((z) => z.id === gun.activeShift) || null;
}

function scopeSelect(gun) {
  if (!gun?.altScopes?.length) return '';
  return `<label class="full">Scope<select data-action="select-scope">
    <option value="" selected>${esc(store.scopeName(gun.optic))} (on now)</option>
    ${gun.altScopes.map((x) => `<option value="${x.id}">${esc(store.scopeName(x.optic))}</option>`).join('')}
  </select></label>`;
}

function shiftSelect(gun) {
  if (!gun?.zeroShifts?.length) return '';
  return `<label class="full">Setup<select data-action="select-shift">
    <option value="">As zeroed</option>
    ${gun.zeroShifts.map((z) => `<option value="${z.id}" ${z.id === gun.activeShift ? 'selected' : ''}>${esc(z.name)} (${fmtSigned(z.upIn)} up, ${fmtSigned(z.rightIn)} right @100 yd)</option>`).join('')}
  </select></label>`;
}

const fmtSigned = (v) => {
  const n = Number(v) || 0;
  return `${n > 0 ? '+' : ''}${n}"`;
};

/** Wind bracket speeds from Settings, in mph (entered in the user's wind unit). */
function bracketSpeedsMph() {
  return String(S().windBrackets ?? '')
    .split(/[ ,;/]+/)
    .map(Number)
    .filter((x) => Number.isFinite(x) && x > 0)
    .slice(0, 5)
    .map((v) => readWind(v));
}

const windLabel = (mph) => `${fmt(showWind(mph), S().windUnit === 'm/s' ? 1 : 0)}`.replace(/\.0$/, '');

/** Full-value (90°) crosswind holds for the bracket speeds: pure wind, no spin drift. */
function fullValueBrackets(rangesM, gun, load, env = envFromConditions()) {
  const res = computeAt(rangesM, gun, load, { ...state.shot, windMph: 0, windZonesOn: false, windFromDeg: 90, spinDrift: false, coriolis: false }, env);
  return res.rows.map((r) => r.windBrackets.map((b) => ({ mph: b.mph, rad: Math.abs(b.windRad) })));
}

function dirLabel(rad, pos, neg) {
  if (Math.abs(rad) < 1e-7) return '';
  return rad > 0 ? pos : neg;
}

// ---------- trigger view ----------

/** Dial and hold for the shot set now, or { error }. */
function dialNow() {
  const { gun, load } = selected();
  if (!gun || !load) return { error: 'Pick a rifle and load.' };
  const rangeM = num(state.shot.rangeM);
  if (!(rangeM > 0)) return { error: 'Enter a range.' };
  let res;
  try {
    res = computeAt([rangeM], gun, load);
  } catch (e) {
    return { error: e.message };
  }
  const row = res.rows[0];
  if (!row) return { error: 'The bullet does not reach that range.' };
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const click = num(o.clickValue) || (tu === 'MIL' ? 0.1 : 0.25);
  const elev = dialElev(gun, row.elevRad);
  const tMph = (num(state.shot.targetMph) || 0) * (state.shot.targetDir === 'L' ? -1 : 1);
  const lead = leadRad(tMph, row.time, rangeM);
  return {
    gun,
    load,
    res,
    row,
    rangeM,
    tu,
    rtu,
    elev,
    elevClicks: Math.round(Math.abs(elev) / click),
    windClicks: Math.round(Math.abs(radTo(tu, row.windRad)) / click),
    windHold: radTo(rtu, row.windRad + lead),
    lead,
    d: tu === 'MIL' ? 1 : 2,
    rd: rtu === 'MIL' ? 1 : 2,
  };
}

function viewQuick() {
  const { gun, load } = selected();
  const sh = state.shot;
  const clock = degToClock(num(sh.windFromDeg) || 0);
  const tg = store.stageTargets(state, state.targetStage || '');
  return `<div class="quick">
    <div class="row space quick-bar">
      <span class="small muted">${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(load))}</span>
      <button class="btn small" data-action="quick-view" data-on="0">Full view</button>
    </div>
    <div class="stepper big">
      <button class="btn" data-action="range-step" data-step="-25">−25</button>
      <input inputmode="decimal" data-bind="shot.range" aria-label="Range (${ru()})" value="${esc(fmtIn(mToRange(num(sh.rangeM), ru()), 0))}">
      <button class="btn" data-action="range-step" data-step="25">+25</button>
    </div>
    <div class="quick-wind">
      <label>Wind ${S().windUnit}<input inputmode="decimal" data-bind="shot.wind" value="${esc(fmtIn(showWind(num(sh.windMph) || 0), 1))}" ${sh.windZonesOn ? 'disabled' : ''}></label>
      <label>From<select data-action="quick-clock" ${sh.windZonesOn ? 'disabled' : ''}>${[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
        .map((h) => `<option value="${(h % 12) * 30}" ${h === clock ? 'selected' : ''}>${h} o'clock</option>`)
        .join('')}</select></label>
      <div class="row tight">${talkButtons()}</div>
    </div>
    ${sh.windZonesOn ? '<p class="hint">Wind by distance is on: change it in Full view.</p>' : ''}
    <div id="quick-sol">${quickSolHtml()}</div>
    ${
      tg.length
        ? `<div class="chips quick-targets">${tg
            .map(
              (t) =>
                `<button class="btn small ${sh.targetId === t.id ? 'primary' : ''}" data-action="target-use" data-id="${t.id}">${esc(t.name)} · ${fmt(mToRange(t.rangeM, ru()), 0)}</button>`,
            )
            .join('')}</div>`
        : ''
    }
    <div class="card" id="shotlog">${shotLogHtml()}</div>
  </div>`;
}

function quickSolHtml() {
  const s = dialNow();
  if (s.error) return `<p class="bad">${esc(s.error)}</p>`;
  const { row, res, tu, rtu, elev, elevClicks, windHold, windClicks, d, rd, lead, gun, load } = s;
  const warn = [];
  if (row.mach < 1.2) warn.push(row.mach < 0.9 ? 'Subsonic' : 'Transonic');
  const maxElev = num(gun.optic.maxElevation);
  if (Number.isFinite(maxElev) && elev > maxElev) warn.push(`Past scope travel (${maxElev} ${tu})`);
  if (num(load.minVelocity) > 0 && row.velocityFps < num(load.minVelocity)) warn.push('Below minimum velocity');
  if (res.shift) warn.push(res.shift.name);
  if (lead) warn.push('Hold includes lead');
  return `<div class="quick-sol">
      <div><small>Dial</small><b>${row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(elev), d)}</b><span>${tu} · ${elevClicks} clicks</span></div>
      <div><small>Wind</small><b>${Math.abs(windHold) < 0.05 ? '0' : `${dirLabel(row.windRad + lead, 'R', 'L')} ${fmt(Math.abs(windHold), rd)}`}</b><span>${rtu} hold${lead ? '' : ` · or ${windClicks} clicks`}</span></div>
    </div>
    ${bracketsLine(row, rtu, rd)}
    <div class="quick-facts small muted">${fmt(row.velocityFps, 0)} fps · ${fmt(row.time, 2)} s · DA ${fmt(res.air.densityAltitudeFt, 0)} ft</div>
    ${warn.length ? `<div class="warn">${esc(warn.join(' · '))}</div>` : ''}`;
}

// ---------- voice ----------

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;

function talkButtons() {
  const canSpeak = typeof speechSynthesis !== 'undefined';
  return `${SpeechRec ? '<button class="btn small talk" data-action="talk">🎤 Talk</button>' : ''}${canSpeak ? '<button class="btn small" data-action="speak" aria-label="Read the solution aloud">🔊 Read</button>' : ''}`;
}

function speak(text) {
  if (typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95;
  speechSynthesis.speak(u);
  lastSpoken = text;
}
let lastSpoken = '';

function speakSolution(includeWind) {
  const s = dialNow();
  if (s.error) return speak(s.error);
  const sh = state.shot;
  speak(
    spokenSolution({
      range: mToRange(s.rangeM, ru()),
      rangeUnit: ru(),
      units: s.tu,
      elev: (s.row.elevRad >= 0 ? 1 : -1) * Math.abs(s.elev),
      elevClicks: s.elevClicks,
      wind: s.windHold,
      windClicks: s.windClicks,
      windMph: includeWind && !sh.windZonesOn ? showWind(num(sh.windMph) || 0) : undefined,
      windClock: degToClock(num(sh.windFromDeg) || 0),
      holdOnly: !!s.lead,
    }),
  );
}

function talk(btn) {
  if (!SpeechRec) return speakSolution(true);
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  const rec = new SpeechRec();
  rec.lang = navigator.language || 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  const old = btn.textContent;
  btn.textContent = 'Listening…';
  btn.classList.add('primary');
  let handled = false;
  rec.onresult = (e) => {
    handled = true;
    const alts = [...e.results[0]].map((a) => a.transcript);
    const parsed =
      alts.map((t) => parseCommand(t, state.targets)).find((p) => p.rangeYd !== undefined || p.targetId) || parseCommand(alts[0] || '', state.targets);
    applyVoice(parsed);
  };
  rec.onerror = (e) => {
    handled = true;
    const msg =
      e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? 'Microphone permission is off for this app.'
        : e.error === 'network'
          ? 'Speech recognition needs signal on this phone, or offline speech installed.'
          : e.error === 'no-speech'
            ? 'Did not hear anything.'
            : `Voice input failed (${e.error}).`;
    toast(msg, true);
    speak(msg);
  };
  rec.onend = () => {
    btn.textContent = old;
    btn.classList.remove('primary');
    if (!handled) toast('Did not hear anything.', true);
  };
  try {
    rec.start();
  } catch {
    btn.textContent = old;
    btn.classList.remove('primary');
  }
}

/** Use a parsed voice command: set the shot, then read the answer back. */
function applyVoice(p) {
  const sh = state.shot;
  if (p.targetId) {
    const t = state.targets.find((x) => x.id === p.targetId);
    sh.rangeM = t.rangeM;
    sh.lookAngleDeg = num(t.lookAngleDeg) || 0;
    if (Number.isFinite(num(t.azimuthDeg))) sh.azimuthDeg = num(t.azimuthDeg);
    sh.targetId = t.id;
  } else if (p.rangeYd !== undefined) {
    const max = ru() === 'm' ? 2500 : 2700;
    if (!(p.rangeYd >= 25 && p.rangeYd <= max)) {
      const msg = `I heard ${p.heard}. Say the range again.`;
      toast(msg, true);
      return speak(msg);
    }
    sh.rangeM = rangeToM(p.rangeYd, ru());
    sh.targetId = null;
  } else {
    const msg = `I heard ${p.heard || 'nothing'}. Say a range, like six hundred, or a target name.`;
    toast(msg, true);
    return speak(msg);
  }
  if (p.windMph !== undefined) {
    sh.windMph = S().windUnit === 'm/s' ? p.windMph * 2.23694 : p.windMph;
    sh.windZonesOn = false;
  }
  if (p.windClock !== undefined) sh.windFromDeg = (p.windClock % 12) * 30;
  persist();
  rerender();
  toast(`Heard: ${p.heard}`);
  speakSolution(p.windMph !== undefined);
}

/** The BC in force at a speed (fps) from solver bands. */
function bandBcAt(bands, fps) {
  const mps = fps * 0.3048;
  for (const b of bands) if (mps >= b.minMps) return b.bc;
  return bands[bands.length - 1].bc;
}

function solutionHtml() {
  const { gun, load } = selected();
  const sh = state.shot;
  if (!gun || !load) return '';
  const rangeM = num(state.shot.rangeM);
  if (!(rangeM > 0)) return '<p class="muted">Enter a range.</p>';
  let res;
  try {
    res = computeAt([rangeM], gun, load);
  } catch (e) {
    return `<p class="bad">${esc(e.message)}</p>`;
  }
  const row = res.rows[0];
  if (!row) return '<p class="bad">The bullet does not reach that range.</p>';
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const click = num(o.clickValue) || (tu === 'MIL' ? 0.1 : 0.25);
  const elev = dialElev(gun, row.elevRad);
  const wind = radTo(tu, row.windRad);
  const elevClicks = Math.round(Math.abs(elev) / click);
  const windClicks = Math.round(Math.abs(wind) / click);
  const elevHold = radTo(rtu, row.elevRad);
  const windHold = radTo(rtu, row.windRad);
  const perMph = radTo(rtu, row.windPerMphRad);
  const d = tu === 'MIL' ? 1 : 2;
  const rd = rtu === 'MIL' ? 1 : 2;
  const dope = store.dopeNear(load, rangeM, rangeToM(5, ru()), gun);
  const maxElev = num(o.maxElevation);

  const warn = [];
  if (row.mach < 1.2 && row.mach >= 0.9) warn.push('Transonic: bullet is near the speed of sound here, so expect more spread and less accurate predictions.');
  if (row.mach < 0.9) warn.push('Subsonic at this range.');
  if (res.stability !== null && res.stability < 1.4)
    warn.push(`Stability factor ${fmt(res.stability, 2)} is marginal (under 1.4). Check bullet length and twist.`);
  if (Number.isFinite(maxElev) && elev > maxElev)
    warn.push(`Needs ${fmt(elev, d)} ${tu}, past your scope's ${maxElev} ${tu} of travel. Hold over for the rest.`);
  if (o.focalPlane === 'SFP') {
    const mag = num(o.calibratedMag);
    warn.push(`Second focal plane: reticle holds are true only at ${Number.isFinite(mag) ? mag + '×' : 'the calibrated power'}.`);
  }
  if (state.shot.coriolis && !res.coriolisApplied) warn.push('Coriolis is on but needs your latitude and shot direction.');

  const minV = num(load.minVelocity);
  const minE = num(load.minEnergy);
  if (minV > 0 && row.velocityFps < minV) warn.unshift(`Below this load's minimum velocity (${minV} fps): the bullet may not expand.`);
  if (minE > 0 && row.energyFtLb < minE) warn.unshift(`Below your minimum energy for this load (${minE} ft-lb).`);
  if (state.shot.windZonesOn && Array.isArray(state.shot.windZones)) {
    warn.push(
      `Wind by distance: ${state.shot.windZones.map((z, i) => `${ZONE_NAMES[i].toLowerCase()} ${windLabel(num(z.mph) || 0)} from ${degToClock(num(z.fromDeg) || 0)} o'clock`).join(', ')} (${S().windUnit}). Brackets below are for one wind all the way.`,
    );
  }
  if (trackingOf(gun) !== 1) warn.push(`Elevation dial corrected for your turret's ${fmt(trackingOf(gun) * 100, 1)}% tracking.`);
  if (res.shift) warn.push(`Setup "${res.shift.name}" applied (${fmtSigned(res.shift.upIn)} up, ${fmtSigned(res.shift.rightIn)} right at 100 yd).`);

  const tMph = (num(state.shot.targetMph) || 0) * (state.shot.targetDir === 'L' ? -1 : 1);
  const lead = leadRad(tMph, row.time, rangeM);
  const leadHold = radTo(rtu, lead);
  const totalWind = radTo(rtu, row.windRad + lead);
  const holdElev = !!state.shot.holdElev;
  const leadHtml = lead
    ? `<div class="lead"><b>Lead ${dirLabel(lead, 'R', 'L')} ${fmt(Math.abs(leadHold), rd)} ${rtu}</b> (${fmt((Math.abs(Math.tan(lead)) * rangeM) / 0.3048, 1)} ft ahead, ${fmt(Math.abs(tMph), 0)} mph target).
        Wind + lead: <b>${dirLabel(row.windRad + lead, 'R', 'L')} ${fmt(Math.abs(totalWind), rd)} ${rtu}</b> — hold it, don't dial it.</div>`
    : '';
  const reticle = `<div class="reticle-box">
      ${reticleSvg({ units: rtu, elev: holdElev ? elevHold : 0, wind: totalWind })}
      <div class="reticle-side">
        <div class="lbl">Put the target on the circle</div>
        <p class="small muted">${holdElev ? 'Holding elevation and wind in the reticle.' : `Dial ${row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(elev), d)} ${tu}, then hold wind${lead ? ' and lead' : ''}.`}</p>
        <label class="check small"><input type="checkbox" data-action="hold-elev" ${holdElev ? 'checked' : ''}> Hold elevation too (no dialing)</label>
      </div>
    </div>`;

  const wdir = dirLabel(row.windRad, 'R', 'L');
  return `
    <div class="sol">
      <div class="big">
        <div class="lbl">Elevation</div>
        <div class="val">${row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(elev), d)} <small>${tu}</small></div>
        <div class="sub">${elevClicks} clicks ${row.elevRad >= 0 ? 'up' : 'down'}${rtu !== tu ? ` · hold ${fmt(Math.abs(elevHold), rd)} ${rtu}` : ''}</div>
      </div>
      <div class="big">
        <div class="lbl">Wind</div>
        <div class="val">${wdir} ${fmt(Math.abs(wind), d)} <small>${tu}</small></div>
        <div class="sub">${windClicks} clicks ${wdir === 'R' ? 'right' : wdir === 'L' ? 'left' : ''} · hold ${fmt(Math.abs(windHold), rd)} ${rtu}</div>
      </div>
    </div>
    ${leadHtml}
    ${bracketsLine(row, rtu, rd)}
    ${reticle}
    <div class="facts">
      <span>Each 1 ${S().windUnit} full value: <b>${fmt(perMph * (S().windUnit === 'm/s' ? 2.23694 : 1), rd + 1)} ${rtu}</b></span>
      <span>Drop ${fmt(row.dropM / 0.0254, 1)} in · drift ${fmt(Math.abs(row.windM) / 0.0254, 1)} in ${dirLabel(row.windM, 'R', 'L')}</span>
      <span>${fmt(row.velocityFps, 0)} fps · ${fmt(row.energyFtLb, 0)} ft-lb · ${fmt(row.time, 2)} s</span>
      <span>MV ${fmt(res.muzzleVelocityFps, 0)} fps · DA ${fmt(res.air.densityAltitudeFt, 0)} ft${res.stability !== null ? ` · Sg ${fmt(res.stability, 2)}` : ''}${res.bcBands ? ` · BC ${fmt(bandBcAt(res.bcBands, row.velocityFps), 3)} here (speed bands)` : ''}</span>
      ${
        Math.abs(res.aeroJumpRad || 0) > 1e-6
          ? `<span>Aero jump: crosswind moves impact ${fmt(Math.abs(radTo(rtu, res.aeroJumpRad)), rd + 1)} ${rtu} ${res.aeroJumpRad > 0 ? 'up' : 'down'} (in the elevation above)</span>`
          : sh.aeroJump !== false && (num(sh.windMph) || sh.windZonesOn) && !(num(load.length) > 0)
            ? '<span class="muted">Add bullet length to the load for aero jump.</span>'
            : ''
      }
    </div>
    ${
      dope
        ? `<div class="dope-hit">Your DOPE at ${fmt(mToRange(dope.rangeM, ru()), 0)} ${ru()}: <b>${esc(dope.elev)} ${esc(dope.units)}</b>${dope.wind ? `, wind ${esc(dope.wind)}` : ''} <span class="muted">(${esc(dope.date || '')}${dope.conditions?.densityAltitudeFt !== undefined ? `, DA ${Math.round(dope.conditions.densityAltitudeFt)} ft` : ''})</span></div>`
        : ''
    }
    ${warn.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
    <div class="row">
      <button class="btn" data-action="dope-from-shot">Save to DOPE</button>
      <a class="btn" href="#card">Range card</a>
    </div>`;
}

function bracketsLine(row, rtu, rd) {
  if (!row.windBrackets?.length) return '';
  const deg = num(state.shot.windFromDeg) || 0;
  const cross = Math.abs(Math.sin((deg * Math.PI) / 180));
  return `<div class="brackets">
    <div class="lbl">Wind brackets · from ${degToClock(deg)} o'clock${cross < 0.26 ? ' (mostly head/tail wind)' : ''}</div>
    <div class="bracket-row">${row.windBrackets
      .map((b) => {
        const v = radTo(rtu, b.windRad);
        const on = Math.abs(b.mph - (num(state.shot.windMph) || 0)) < 0.05;
        return `<div class="${on ? 'on' : ''}"><small>${windLabel(b.mph)} ${S().windUnit}</small><b>${dirLabel(b.windRad, 'R', 'L')} ${fmt(Math.abs(v), rd)}</b></div>`;
      })
      .join('')}</div>
  </div>`;
}

function backupBanner() {
  if (!store.shouldRemindBackup(state)) return '';
  const last = state.meta.lastBackupAt;
  return `<div class="card banner no-print">
    <div><b>Back up your data</b><div class="muted small">${
      last
        ? `Changes since your last backup on ${esc(new Date(last).toLocaleDateString())}.`
        : 'Your rifles and DOPE are only on this phone and have never been backed up.'
    }</div></div>
    <button class="btn primary small" data-action="share-backup">Back up</button>
  </div>`;
}

// ---------- views ----------

function viewShoot() {
  ensureSelection();
  if (S().quickView && selected().load) return viewQuick();
  const { gun, load } = selected();
  if (!gun || !load) {
    if (state.guns.length) {
      return `<div class="card empty"><h2>Add a load</h2><p>Your rifle needs a load (bullet, BC, muzzle velocity) before it can call a shot.</p><a class="btn primary" href="#load/${state.guns[0].id}/new">Add a load</a></div>`;
    }
    return noProfiles();
  }
  const c = state.conditions;
  const sh = state.shot;
  const air = safeAir();
  const az = num(sh.azimuthDeg);

  return `${backupBanner()}
    <div class="row quick-bar">
      <button class="btn small" data-action="quick-view" data-on="1">Trigger view</button>
      ${talkButtons()}
      <a class="btn small" href="#timer">Stage timer</a>
    </div>
    <div class="card">
      <label class="full">Rifle · load ${profileSelect()}</label>
      ${scopeSelect(gun)}
      ${shiftSelect(gun)}
      ${store.ammoLow(load) ? `<p class="warn-text small">Low on ammo: ${esc(load.ammo.onHand)} rounds of this load left. <a href="#ammo/${gun.id}/${load.id}">Ammo</a></p>` : ''}
    </div>

    <div class="card">
      <h2>Conditions</h2>
      <div class="grid">
        <label>Temp ${tempLabel()}<input inputmode="decimal" data-bind="cond.temp" value="${esc(fmtIn(showTemp(num(c.tempF)), 1))}"></label>
        <label>Station pressure ${S().pressureUnit}<input inputmode="decimal" data-bind="cond.pressure" value="${esc(fmtIn(showPress(num(c.pressureInHg)), S().pressureUnit === 'hPa' ? 1 : 2))}"></label>
        <label>Humidity %<input inputmode="decimal" data-bind="cond.humidity" value="${esc(c.humidity ?? '')}"></label>
        <label>Latitude<input inputmode="decimal" data-bind="cond.latitude" value="${esc(fmtIn(num(c.latitude), 4))}"></label>
      </div>
      <div class="hint" id="air">${air}</div>
      <div class="row">
        <button class="btn primary" data-action="weather">Get weather here</button>
        <label class="btn">Import Kestrel file<input type="file" accept=".csv,text/csv,text/plain" data-action="kestrel" hidden></label>
      </div>
      <div class="hint">${esc(conditionsSource())}</div>
      <div class="sun" id="sun">${sunHtml()}</div>
    </div>

    <div class="card">
      <h2>Shot</h2>
      <label class="full">Range (${ru()})
        <div class="stepper">
          <button class="btn" data-action="range-step" data-step="-50">−50</button>
          <button class="btn" data-action="range-step" data-step="-10">−10</button>
          <input inputmode="decimal" data-bind="shot.range" value="${esc(fmtIn(mToRange(num(sh.rangeM), ru()), 0))}">
          <button class="btn" data-action="range-step" data-step="10">+10</button>
          <button class="btn" data-action="range-step" data-step="50">+50</button>
        </div>
      </label>
      ${sh.windZonesOn ? windZonesHtml() : windSingleHtml()}
      <label class="check"><input type="checkbox" data-action="wind-zones" ${sh.windZonesOn ? 'checked' : ''}> Wind changes along the way (near / middle / at target)</label>
      ${windGuideHtml(!sh.windZonesOn)}
      <div class="grid">
        <label>Shot direction (° true)<div class="inline"><input inputmode="decimal" data-bind="shot.azimuth" value="${esc(fmtIn(az, 0))}"><button class="btn small" data-action="compass">Compass</button><a class="btn small" href="#map">Map</a></div></label>
        <label>Up/down angle (°)<div class="inline"><input inputmode="decimal" data-bind="shot.look" value="${esc(fmtIn(num(sh.lookAngleDeg) || 0, 0))}"><button class="btn small" data-action="level">Level</button></div></label>
      </div>
      <div id="wx">${weatherWindHtml()}</div>
      <div class="row toggles">
        <label class="check"><input type="checkbox" data-bind="shot.spinDrift" ${sh.spinDrift !== false ? 'checked' : ''}> Spin drift</label>
        <label class="check"><input type="checkbox" data-bind="shot.aeroJump" ${sh.aeroJump !== false ? 'checked' : ''}> Aero jump</label>
        <label class="check"><input type="checkbox" data-bind="shot.coriolis" ${sh.coriolis ? 'checked' : ''}> Coriolis</label>
      </div>
      <details class="mover" ${num(sh.targetMph) > 0 ? 'open' : ''}>
        <summary>Moving target</summary>
        <div class="grid">
          <label>Target speed (mph)<input inputmode="decimal" data-bind="shot.targetMph" value="${esc(fmtIn(num(sh.targetMph) || 0, 1))}"></label>
          <label>Moving<div class="seg">
            <button class="${sh.targetDir === 'L' ? 'on' : ''}" data-action="target-dir" data-dir="L">← Left</button>
            <button class="${sh.targetDir !== 'L' ? 'on' : ''}" data-action="target-dir" data-dir="R">Right →</button>
          </div></label>
        </div>
        <div class="row tight">
          ${[
            ['Stop', 0],
            ['Walk 3', 3],
            ['Trot 8', 8],
            ['Run 15', 15],
          ]
            .map(([t, v]) => `<button class="btn small" data-action="target-speed" data-mph="${v}">${t}</button>`)
            .join('')}
        </div>
      </details>
    </div>

    <div class="card solution" id="solution">${solutionHtml()}</div>
    ${wezCard()}
    <div class="card" id="shotlog">${shotLogHtml()}</div>
    ${spotCard()}
    ${targetsCard()}`;
}

/** Today's sunrise, sunset and legal shooting light at the GPS spot. */
function sunHtml() {
  const lat = num(state.conditions.latitude);
  const lon = num(state.conditions.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon))
    return '<span class="muted small">Sunrise, sunset and legal light show here after <b>Get weather here</b> finds your location.</span>';
  const t = sunTimes(new Date(), lat, lon);
  if (t.polar) return `<span class="muted small">${t.polar === 'day' ? 'The sun does not set today.' : 'The sun does not rise today.'}</span>`;
  const hm = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const pick = (v) => (Number.isFinite(num(v)) ? num(v) : 30);
  const before = pick(S().legalBeforeMin);
  const after = pick(S().legalAfterMin);
  const legal = legalLight(t, before, after);
  const now = Date.now();
  let status;
  if (now < legal.start) status = `Legal light starts in ${dur(legal.start - now)}.`;
  else if (now <= legal.end) status = `<b>Legal light</b> for ${dur(legal.end - now)} more.`;
  else status = 'Past legal light for today.';
  return `<div class="sun-row"><span>☀ Sunrise <b>${hm(t.sunrise)}</b></span><span>Sunset <b>${hm(t.sunset)}</b></span></div>
    <div class="sun-row"><span>Legal light <b>${hm(legal.start)} – ${hm(legal.end)}</b></span><span class="small">${status}</span></div>
    <div class="hint">Worked out on the phone for your GPS spot, no signal needed. Rule in Settings: ${before} min before sunrise to ${after} min after sunset. Check your state's regulations.</div>`;
}

function dur(ms) {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

function windSingleHtml() {
  const sh = state.shot;
  const clock = degToClock(num(sh.windFromDeg) || 0);
  return `      <div class="grid">
        <label>Wind ${S().windUnit}<input inputmode="decimal" data-bind="shot.wind" value="${esc(fmtIn(showWind(num(sh.windMph) || 0), 1))}"></label>
        <label>Wind from (°, 0 = head-on)<input inputmode="decimal" data-bind="shot.windFrom" value="${esc(fmtIn(num(sh.windFromDeg), 0))}"></label>
      </div>
      <div class="clock" aria-label="Wind from clock direction">
        ${[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
          .map((h) => `<button class="${h === clock ? 'on' : ''}" style="--a:${h * 30}deg" data-action="wind-clock" data-deg="${(h % 12) * 30}">${h}</button>`)
          .join('')}
        <span class="clock-you">YOU<br>↑ target</span>
      </div>`;
}

// Field cues for wind speed (mph), after the Beaufort scale and common
// military marksmanship guidance. [low, high, set to, ground cues, mirage]
const WIND_CUES = [
  [0, 3, 2, 'Hardly felt. Smoke drifts; grass still.', 'Boils straight up'],
  [3, 5, 4, 'Felt on your face. Leaves rustle.', 'Leans slightly'],
  [5, 8, 7, 'Leaves and small twigs keep moving. Light flags stand out.', 'Leans hard, runs'],
  [8, 12, 10, 'Dust and loose paper lift. Small branches move.', 'Runs almost flat'],
  [12, 15, 13, 'Small trees sway. Grass lies over.', 'Usually gone'],
  [15, 20, 18, 'Big branches move; wind whistles. Hard to stay steady.', 'Gone'],
];

/** Flag method: wind speed (mph) is about the flag's angle from the pole divided by 4. */
const flagMph = (angleDeg) => Math.min(Math.max(angleDeg, 0), 90) / 4;

function windGuideHtml(withButtons) {
  return `<details class="mover guide">
    <summary>Judging the wind</summary>
    <table class="guide-table"><thead><tr><th>mph</th><th>What you see</th><th>Mirage</th></tr></thead><tbody>
      ${WIND_CUES.map(
        ([lo, hi, set, cue, mirage]) => `<tr>
          <td>${withButtons ? `<button class="btn small" data-action="wind-guide" data-mph="${set}">${lo}–${hi}</button>` : `${lo}–${hi}`}</td>
          <td>${cue}</td><td>${mirage}</td></tr>`,
      ).join('')}
    </tbody></table>
    <div class="grid">
      <label>Flag angle from the pole (°)<div class="inline"><input inputmode="decimal" data-flag-angle placeholder="e.g. 40">${withButtons ? '<button class="btn small" data-action="flag-wind">Use</button>' : ''}</div></label>
      <p class="hint" id="flag-out">Wind ≈ angle ÷ 4 (40° ≈ 10 mph). A flag straight out is 20+ mph.</p>
    </div>
    <ul class="hint">
      <li>Read mirage with the scope focused a little short of the target (about two-thirds of the way), where it tells you most about the wind near the target.</li>
      <li>Set the clock direction too: wind from 3 or 9 o'clock counts in full, 1, 5, 7 and 11 o'clock about half. The app does that math.</li>
      <li>Watch for wind changing along the way: trees near you can say something different from grass at the target. Use "Wind changes along the way" then.</li>
    </ul>
    ${withButtons ? '<p class="hint">Tap a speed to put it in the wind box.</p>' : ''}
  </details>`;
}

const CLOCK_OPTIONS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => [(h % 12) * 30, `${h} o'clock`]);
const ZONE_NAMES = ['Near you', 'Middle', 'At target'];

function windZonesHtml() {
  const zones = state.shot.windZones;
  return `<div class="zones">
    <p class="hint">Each zone is a third of the way to the target. Wind near you moves the bullet most.</p>
    ${zones
      .map(
        (z, i) => `<div class="zone-row">
        <span class="zone-name">${ZONE_NAMES[i]}</span>
        <label>${S().windUnit}<input inputmode="decimal" data-zone-mph="${i}" value="${esc(fmtIn(showWind(num(z.mph) || 0), 1))}"></label>
        <label>From<select data-zone-from="${i}">${CLOCK_OPTIONS.map(([deg, t]) => `<option value="${deg}" ${Math.round((num(z.fromDeg) || 0) / 30) % 12 === deg / 30 ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      </div>`,
      )
      .join('')}
  </div>`;
}

function weatherWindHtml() {
  const c = state.conditions;
  const az = num(state.shot.azimuthDeg);
  return Number.isFinite(num(c.weatherWindMph))
    ? `<div class="hint">${c.source === 'kestrel' ? 'Kestrel wind (where you stood)' : 'Weather wind (10 m up)'}: ${fmt(showWind(c.weatherWindMph), 0)} ${S().windUnit} ${Number.isFinite(num(c.weatherWindFromDeg)) ? `from ${fmt(c.weatherWindFromDeg, 0)}°` : '(no direction in the file)'}${Number.isFinite(num(c.weatherGustMph)) ? `, gusts ${fmt(showWind(c.weatherGustMph), 0)}` : ''}.
        ${!Number.isFinite(num(c.weatherWindFromDeg)) ? '' : Number.isFinite(az) ? `<button class="btn small" data-action="use-weather-wind">Use it</button>` : 'Set shot direction to use it.'}
        Wind at the target is often lighter or different: trust what you see.</div>`
    : '';
}

function fmtIn(v, d) {
  return Number.isFinite(v) ? String(Number(v.toFixed(d))) : '';
}

function safeAir() {
  const env = envFromConditions();
  if (!Number.isFinite(env.tempF) || !(env.pressureInHg > 0)) return 'Enter temperature and pressure.';
  const a = airProperties(env);
  return `Density altitude <b>${fmt(a.densityAltitudeFt, 0)} ft</b> · air ${fmt(a.density, 3)} kg/m³`;
}

function ago(iso) {
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h ago`;
  return new Date(iso).toLocaleDateString();
}

function conditionsSource() {
  const c = state.conditions;
  const off = navigator.onLine === false ? ' No signal now: enter changes by hand.' : '';
  if (c.source === 'weather' && c.fetchedAt) {
    const old = Date.now() - new Date(c.fetchedAt) > 3 * 3600 * 1000 ? ' These may be out of date.' : '';
    return `From Open-Meteo ${ago(c.fetchedAt)}${Number.isFinite(num(c.elevationFt)) ? `, ground elevation ${Math.round(c.elevationFt)} ft` : ''}.${old} Edit any value with your own readings.${off}`;
  }
  if (c.source === 'kestrel' && c.fetchedAt) {
    return `From your Kestrel, reading of ${new Date(c.fetchedAt).toLocaleString()} (${ago(c.fetchedAt)}).${c.kestrelNote ? ` ${c.kestrelNote}` : ''} Edit any value by hand.${off}`;
  }
  return `Entered by hand. Pressure must be station pressure (not the sea-level number on a forecast).${off}`;
}

function refreshDerived() {
  const air = document.getElementById('air');
  if (air) air.innerHTML = safeAir();
  const wx = document.getElementById('wx');
  if (wx) wx.innerHTML = weatherWindHtml();
  const sol = document.getElementById('solution');
  if (sol) sol.innerHTML = solutionHtml();
  const card = document.getElementById('card-table');
  if (card) card.innerHTML = cardTable();
  refreshTargets();
  const so = document.getElementById('spot-out');
  if (so) so.innerHTML = spotOutHtml();
  const wz = document.getElementById('wez-out');
  if (wz) wz.innerHTML = wezOutHtml();
  const q = document.getElementById('quick-sol');
  if (q) q.innerHTML = quickSolHtml();
}

function refreshTargets() {
  const list = document.getElementById('target-list');
  if (list) list.innerHTML = targetListHtml();
}

// ---------- spotting corrections ----------

// Where the last shot hit compared with the aim point. Kept while the app
// is open, not saved.
const spot = { up: '', upDir: 'high', side: '', sideDir: 'left', units: '' };

// ---------- hit probability ----------

const WEZ_DEFAULTS = { widthIn: 12, heightIn: 18, windPm: 2, rangePm: 5, groupMoa: 1, mvSd: '' };
const wezSet = () => ({ ...WEZ_DEFAULTS, ...(S().wez || {}) });

/** Muzzle velocity SD to use: entered, or the newest chronograph session's. */
function wezMvSd(load) {
  const v = num(wezSet().mvSd);
  if (Number.isFinite(v)) return { sd: v, from: 'entered' };
  const last = [...(load.chrono || [])]
    .filter((x) => Number.isFinite(x.sd))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .pop();
  return last ? { sd: last.sd, from: `chrono ${last.date}` } : { sd: 10, from: 'assumed' };
}

/** Hit probability at each range (metres): [{ rangeM, p, pH, pV, worst }]. */
function wezAt(rangesM, gun, load) {
  const w = wezSet();
  const shot = { ...state.shot, windMph: 0, windZonesOn: false };
  const base = computeAt(rangesM, gun, load, shot).rows;
  const mv = num(load.muzzleVelocity);
  const fast = computeAt(rangesM, gun, { ...load, muzzleVelocity: mv + 10 }, shot).rows;
  const far = computeAt(
    rangesM.map((r) => r + 10),
    gun,
    load,
    shot,
  ).rows;
  const { sd } = wezMvSd(load);
  const precisionRad = ((num(w.groupMoa) || 0) * Math.PI) / (180 * 60) / 3;
  const rangeSigmaM = rangeToM(num(w.rangePm) || 0, ru());
  const windSigmaMph = (num(w.windPm) || 0) * (S().windUnit === 'm/s' ? 2.23694 : 1);
  const widthM = (num(w.widthIn) || 0) * 0.0254;
  const heightM = (num(w.heightIn) || 0) * 0.0254;
  return base.map((r, i) => {
    const b = errorBudget({
      precisionRad,
      windSigmaMph,
      windPerMphRad: r.windPerMphRad,
      mvSdFps: sd,
      elevPerFpsRad: fast[i] ? (fast[i].elevRad - r.elevRad) / 10 : 0,
      rangeSigmaM,
      elevPerMRad: far[i] ? (far[i].elevRad - r.elevRad) / 10 : 0,
    });
    return { rangeM: r.rangeM, ...hitProbability(widthM, heightM, r.rangeM, b) };
  });
}

const WEZ_WORST = {
  wind: 'your wind call: a tighter call (or waiting for a steady wind) helps most',
  range: 'range error: a laser range (not a map or guess) helps most',
  velocity: 'muzzle velocity spread (SD): more consistent ammo helps most',
  precision: 'rifle and shooter precision: steadier position or a more accurate load helps most',
};

function wezCard() {
  const w = wezSet();
  const inp = (k, label, help = '') =>
    `<label>${label}<input inputmode="decimal" data-wez="${k}" value="${esc(w[k])}">${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  return `<details class="card" id="wez" ${S().wezOpen ? 'open' : ''}>
    <summary data-action="wez-toggle"><h2>Hit probability</h2></summary>
    <div class="grid">
      ${inp('widthIn', 'Target width (in)')}
      ${inp('heightIn', 'Target height (in)')}
      ${inp('windPm', `Wind call ± (${S().windUnit})`, 'How far off your calls usually are')}
      ${inp('rangePm', `Range ± (${ru()})`, 'Laser: 1–5. Map or guess: 20+')}
      ${inp('groupMoa', 'Your group (MOA)', '5-shot group size from the position you shoot')}
      ${inp('mvSd', 'MV SD (fps)', 'Blank: newest chrono session')}
    </div>
    <div id="wez-out">${S().wezOpen ? wezOutHtml() : ''}</div>
  </details>`;
}

function wezOutHtml() {
  const { gun, load } = selected();
  if (!gun || !load) return '';
  const rangeM = num(state.shot.rangeM);
  if (!(rangeM > 0)) return '<p class="muted">Enter a range.</p>';
  let now;
  let scan;
  const scanYd = [];
  for (let yd = 100; yd <= 1500; yd += 25) scanYd.push(yd);
  try {
    now = wezAt([rangeM], gun, load)[0];
    scan = wezAt(
      scanYd.map((y) => y * 0.9144),
      gun,
      load,
    );
  } catch (e) {
    return `<p class="bad">${esc(e.message)}</p>`;
  }
  if (!now) return '<p class="bad">The bullet does not reach that range.</p>';
  const pct = (p) => `${Math.round(p * 100)}%`;
  const reach = (lim) => {
    let last = null;
    for (const r of scan) {
      if (r.p >= lim) last = r;
      else break;
    }
    return last ? `${fmt(mToRange(last.rangeM, ru()), 0)} ${ru()}` : `under ${ru() === 'm' ? '90 m' : '100 yd'}`;
  };
  const mv = wezMvSd(load);
  const cls = now.p >= 0.8 ? 'hit-text' : now.p >= 0.5 ? '' : 'warn-text';
  return `<div class="stats">
      <div><b class="${cls}">${pct(now.p)}</b><small>first-round hit at ${fmt(mToRange(rangeM, ru()), 0)} ${ru()}</small></div>
      <div><b>${pct(now.pH)}</b><small>left/right OK</small></div>
      <div><b>${pct(now.pV)}</b><small>up/down OK</small></div>
    </div>
    ${now.worst && now.p < 0.995 ? `<p>Biggest cause of misses: <b>${WEZ_WORST[now.worst]}</b> (removing it would make it ${pct(now.p + now.worstGain)}).</p>` : ''}
    <p>80% hits out to <b>${reach(0.8)}</b> · 50% out to <b>${reach(0.5)}</b>.</p>
    <p class="hint">An estimate, not a promise: it assumes each error is random and you aim at the center. Velocity SD ${fmt(mv.sd, 1)} fps (${esc(mv.from)}). Compare with your real first-round hit rates (Record the shot → Hit rates).</p>`;
}

// ---------- range-session log ----------

function shotLogHtml() {
  const { gun } = selected();
  if (!gun) return '';
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const todays = (gun.shots || []).filter((x) => x.date === todayKey);
  const hits = todays.filter((x) => x.hit).length;
  const cold = store.nextShotCold(gun);
  const t = state.targets.find((x) => x.id === state.shot.targetId);
  return `<div class="row space"><h2>Record the shot</h2><a class="btn small" href="#shots/${gun.id}">Hit rates</a></div>
    <div class="row hitmiss">
      <button class="btn hit" data-action="shot-record" data-hit="1">Hit</button>
      <button class="btn miss" data-action="shot-record" data-hit="0">Miss</button>
    </div>
    <p class="hint">${cold ? '<b>Next shot is a cold-bore shot</b> (nothing fired with this rifle today). ' : ''}${
      todays.length
        ? `Today: ${todays.length} shot${todays.length === 1 ? '' : 's'}, ${hits} hit${hits === 1 ? '' : 's'}. <button class="btn small" data-action="shot-undo">Undo last</button>`
        : 'Records the range'
    }${todays.length ? '' : `${t ? `, target ${esc(t.name)}` : ''} and hold with the result, for first-round hit rates by distance.`}</p>`;
}

function viewShots(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const st = store.shotStats(gun);
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–');
  const un = store.unloggedShots(gun);
  const unN = un.reduce((n, g) => n + g.shots.length, 0);
  const loadName = (id) => {
    const l = gun.loads.find((x) => x.id === id);
    return l ? store.loadLabel(l) : 'no load';
  };
  const recent = [...(gun.shots || [])].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40);
  return `
    <div class="card">
      <div class="row space"><h2>${esc(store.gunLabel(gun))}: hit rates</h2><a class="btn small" href="#shoot">Shoot</a></div>
      <div class="stats">
        <div><b>${pct(st.firstHits, st.firsts)}</b><small>first-round hits (${st.firstHits}/${st.firsts})</small></div>
        <div><b>${pct(st.hits, st.total)}</b><small>all shots (${st.hits}/${st.total})</small></div>
        <div><b>${pct(st.cold.filter((x) => x.hit).length, st.cold.length)}</b><small>cold bore (${st.cold.filter((x) => x.hit).length}/${st.cold.length})</small></div>
      </div>
      ${
        st.bands.length
          ? `<table class="dope-table"><thead><tr><th>${ru() === 'm' ? 'Yards (band)' : 'Yards'}</th><th>First round</th><th>All shots</th></tr></thead><tbody>${st.bands
              .map(
                (b) =>
                  `<tr><td>${b.from}–${b.to - 1}</td><td><b>${pct(b.firstHits, b.firsts)}</b> <span class="muted small">${b.firstHits}/${b.firsts}</span></td><td>${pct(b.hits, b.shots)} <span class="muted small">${b.hits}/${b.shots}</span></td></tr>`,
              )
              .join('')}</tbody></table>
             <p class="hint">A first-round shot is the cold-bore shot, the first of the day, or the first at a new target or range. That rate is what you can count on for one shot.</p>`
          : '<p class="muted">No shots recorded yet. Use Hit / Miss under the solution on the Shoot tab.</p>'
      }
    </div>
    ${
      unN
        ? `<div class="card"><h2>Add to the rifle log</h2>
            <p>${unN} recorded shot${unN === 1 ? '' : 's'} not in the log yet: ${un.map((g) => `${esc(g.date)} · ${g.shots.length} × ${esc(loadName(g.loadId))}`).join('; ')}.</p>
            <button class="btn primary" data-action="shots-log" data-gun="${gun.id}">Add ${unN} round${unN === 1 ? '' : 's'} to the log</button>
            <p class="hint">Adds to the round count and barrel life, and takes them off each load's ammo count.</p></div>`
        : ''
    }
    ${
      st.cold.length
        ? `<div class="card"><h2>Cold-bore record</h2><ul class="log-list">${st.cold
            .slice(0, 20)
            .map(
              (x) =>
                `<li><div><b class="${x.hit ? 'hit-text' : 'warn-text'}">${x.hit ? 'Hit' : 'Miss'}</b> · ${fmt(mToRange(x.rangeM, ru()), 0)} ${ru()}${x.elev !== undefined && x.elev !== '' ? ` · dialed ${esc(x.elev)} ${esc(x.units || '')}` : ''}<div class="muted small">${esc(x.date)}${x.target ? ` · ${esc(x.target)}` : ''} · ${esc(loadName(x.loadId))}</div></div></li>`,
            )
            .join('')}</ul></div>`
        : ''
    }
    <div class="card"><h2>Recent shots</h2>${
      recent.length
        ? `<ul class="log-list">${recent
            .map(
              (
                x,
              ) => `<li><div><b class="${x.hit ? 'hit-text' : 'warn-text'}">${x.hit ? 'Hit' : 'Miss'}</b> · ${fmt(mToRange(x.rangeM, ru()), 0)} ${ru()}${x.cold ? ' · cold bore' : ''}${x.target ? ` · ${esc(x.target)}` : ''}
              <div class="muted small">${esc(new Date(x.at).toLocaleString())}${x.logged ? ' · in log' : ''}</div></div>
              <button class="btn small danger" data-action="shot-delete" data-gun="${gun.id}" data-shot="${x.id}">✕</button></li>`,
            )
            .join('')}</ul>`
        : '<p class="muted">None yet.</p>'
    }</div>`;
}

function spotCard() {
  const { gun } = selected();
  const rtu = gun.optic.reticleUnits || gun.optic.turretUnits;
  if (!spot.units) spot.units = rtu;
  const seg = (key, a, b, la, lb) => `<div class="seg">
      <button class="${spot[key] === a ? 'on' : ''}" data-action="spot-dir" data-key="${key}" data-val="${a}">${la}</button>
      <button class="${spot[key] === b ? 'on' : ''}" data-action="spot-dir" data-key="${key}" data-val="${b}">${lb}</button>
    </div>`;
  return `<details class="card spot" id="spot" ${spot.up || spot.side ? 'open' : ''}>
    <summary><h2>Missed? Correct from the impact</h2></summary>
    <p class="hint">Read where the shot hit compared with where you aimed (reticle or spotter), for the shot above.</p>
    <div class="grid">
      <label>Units<select data-spot="units">${[[rtu, rtu], ...(rtu === 'MIL' ? [['MOA', 'MOA']] : [['MIL', 'MIL']]), ['in', 'inches']]
        .map(([v, t]) => `<option value="${v}" ${spot.units === v ? 'selected' : ''}>${t}</option>`)
        .join('')}</select></label>
      <span></span>
      <label>Hit this far<input inputmode="decimal" data-spot="up" value="${esc(spot.up)}" placeholder="0.3"></label>
      <div class="seg-end">${seg('upDir', 'high', 'low', 'High', 'Low')}</div>
      <label>And this far<input inputmode="decimal" data-spot="side" value="${esc(spot.side)}" placeholder="0.2"></label>
      <div class="seg-end">${seg('sideDir', 'left', 'right', 'Left', 'Right')}</div>
    </div>
    <div id="spot-out">${spotOutHtml()}</div>
  </details>`;
}

/** The miss as angles (+ = high / right), or null. */
function spotMissRad(rangeM) {
  const up = num(spot.up) || 0;
  const side = num(spot.side) || 0;
  if (!up && !side) return null;
  const toAngle = (v) => (spot.units === 'in' ? Math.atan2(v * 0.0254, rangeM) : toRad(spot.units, v));
  return { up: toAngle(up) * (spot.upDir === 'low' ? -1 : 1), right: toAngle(side) * (spot.sideDir === 'left' ? -1 : 1) };
}

/** Corrected hold, the wind speed that explains the miss, and the shot's row. */
function spotCorrection() {
  const { gun, load } = selected();
  const rangeM = num(state.shot.rangeM);
  if (!(rangeM > 0)) return null;
  const miss = spotMissRad(rangeM);
  if (!miss) return null;
  const sh = state.shot;
  const row = computeAt([rangeM], gun, load).rows[0];
  const calm = computeAt([rangeM], gun, load, { ...sh, windMph: 0, windZonesOn: false }).rows[0];
  if (!row || !calm) return null;
  const elevRad = row.elevRad - miss.up;
  const windRad = row.windRad - miss.right;
  // Crosswind needed for that wind hold (spin drift and Coriolis stay).
  const needed = windRad - calm.windRad;
  let windFix = null;
  const speed = num(sh.windMph) || 0;
  const cross = Math.sin(((num(sh.windFromDeg) || 0) * Math.PI) / 180);
  if (!sh.windZonesOn && row.windPerMphRad > 0) {
    if (speed > 0 && Math.abs(cross) > 0.3 && Math.sign(needed) === Math.sign(cross)) {
      windFix = { mph: Math.abs(needed / (row.windPerMphRad * cross)), fromDeg: num(sh.windFromDeg) || 0 };
    } else {
      windFix = { mph: Math.abs(needed / row.windPerMphRad), fromDeg: needed >= 0 ? 90 : 270 };
    }
  }
  return { row, elevRad, windRad, windFix, miss };
}

function spotOutHtml() {
  const { gun } = selected();
  if (!gun) return '';
  let c;
  try {
    c = spotCorrection();
  } catch (e) {
    return `<p class="bad">${esc(e.message)}</p>`;
  }
  if (!c) return '<p class="muted">Enter how far off the shot hit.</p>';
  const tu = gun.optic.turretUnits;
  const rtu = gun.optic.reticleUnits || tu;
  const d = tu === 'MIL' ? 1 : 2;
  const rd = rtu === 'MIL' ? 1 : 2;
  const click = num(gun.optic.clickValue) || (tu === 'MIL' ? 0.1 : 0.25);
  const e = dialElev(gun, c.elevRad);
  const elevMoveClicks = Math.round((dialElev(gun, c.elevRad) - dialElev(gun, c.row.elevRad)) / click);
  const w = radTo(rtu, c.windRad);
  const wf = c.windFix;
  return `<div class="sol">
      <div class="big"><div class="lbl">New elevation</div><div class="val">${c.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(e), d)} <small>${tu}</small></div>
        <div class="sub">${elevMoveClicks ? `${Math.abs(elevMoveClicks)} clicks ${elevMoveClicks > 0 ? 'more up' : 'down'} from now` : 'no change'}</div></div>
      <div class="big"><div class="lbl">New wind hold</div><div class="val">${dirLabel(c.windRad, 'R', 'L')} ${fmt(Math.abs(w), rd)} <small>${rtu}</small></div>
        <div class="sub">was ${dirLabel(c.row.windRad, 'R', 'L')} ${fmt(Math.abs(radTo(rtu, c.row.windRad)), rd)}</div></div>
    </div>
    ${
      wf
        ? `<p class="hint">That wind hold matches about <b>${windLabel(wf.mph)} ${S().windUnit} from ${degToClock(wf.fromDeg)} o'clock</b>. If the wind is steady, use it for the next targets.</p>`
        : ''
    }
    <p class="hint">One shot can be your own error: correct elevation fully only when you trust the shot, and confirm with a second.</p>
    <div class="row">
      ${wf ? '<button class="btn" data-action="spot-use-wind">Use that wind</button>' : ''}
      <button class="btn" data-action="spot-dope">Save the new elevation to DOPE</button>
      <button class="btn" data-action="spot-clear">Clear</button>
    </div>`;
}

// ---------- saved targets ----------

let editingTargets = false; // show move / delete buttons

function targetsCard() {
  const stages = store.targetStages(state);
  if (!stages.includes(state.targetStage || '')) state.targetStage = stages[0] || '';
  const stage = state.targetStage || '';
  const stageName = (x) => x || 'Targets';
  return `<div class="card" id="targets">
    <div class="row space"><h2>Saved targets</h2>
      ${
        stages.length > 1
          ? `<select data-action="select-stage" aria-label="Stage or spot">${stages.map((x) => `<option value="${esc(x)}" ${x === stage ? 'selected' : ''}>${esc(stageName(x))}</option>`).join('')}</select>`
          : stages.length
            ? `<span class="muted">${esc(stageName(stage))}</span>`
            : ''
      }
    </div>
    <div id="target-list">${targetListHtml()}</div>
    ${store.stageTargets(state, stage).length ? `<div class="row tight"><button class="btn small" data-action="targets-edit">${editingTargets ? 'Done' : 'Reorder / delete'}</button><a class="btn small" href="#stagecard">Print stage card</a></div>` : ''}
    <details class="mover" ${state.targets.length ? '' : 'open'}>
      <summary>Save this shot as a target</summary>
      <p class="hint">Saves the range, up/down angle and shot direction above. Group targets by match stage or hunting spot.</p>
      <div class="grid">
        <label>Name<input data-target-name placeholder="T${store.stageTargets(state, stage).length + 1}, e.g. steel ram"></label>
        <label>Stage / spot<input data-target-stage list="stage-names" value="${esc(stage)}" placeholder="e.g. Stage 3, north ridge"></label>
      </div>
      <datalist id="stage-names">${stages
        .filter(Boolean)
        .map((x) => `<option value="${esc(x)}">`)
        .join('')}</datalist>
      <div class="row">
        <button class="btn primary" data-action="target-save">Save target</button>
        ${store.stageTargets(state, stage).length ? `<button class="btn danger" data-action="stage-clear">Delete ${esc(stageName(stage))}</button>` : ''}
      </div>
    </details>
  </div>`;
}

function targetListHtml() {
  const { gun, load } = selected();
  const list = store.stageTargets(state, state.targetStage || '');
  if (!list.length) return '<p class="muted">None yet. Set up a shot above, then save it here to get every target\'s holds at a glance.</p>';
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const d = tu === 'MIL' ? 1 : 2;
  const rd = rtu === 'MIL' ? 1 : 2;
  const sh = state.shot;
  const items = list
    .map((t, i) => {
      let hold = '<span class="bad">–</span>';
      try {
        const shot = {
          ...sh,
          rangeM: t.rangeM,
          lookAngleDeg: num(t.lookAngleDeg) || 0,
          azimuthDeg: Number.isFinite(num(t.azimuthDeg)) ? num(t.azimuthDeg) : sh.azimuthDeg,
        };
        const row = computeAt([t.rangeM], gun, load, shot).rows[0];
        if (row) {
          const e = dialElev(gun, row.elevRad);
          const w = radTo(rtu, row.windRad);
          hold = `<b>${row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(e), d)}</b> · ${dirLabel(row.windRad, 'R', 'L')} ${fmt(Math.abs(w), rd)}${row.mach < 1.2 ? ' <span class="warn-dot" title="Transonic or slower">•</span>' : ''}`;
        }
      } catch {
        /* shown as a dash */
      }
      const angle = num(t.lookAngleDeg) ? ` · ${num(t.lookAngleDeg) > 0 ? '+' : ''}${fmt(num(t.lookAngleDeg), 0)}°` : '';
      const on = sh.targetId === t.id && Math.abs(num(sh.rangeM) - t.rangeM) < 0.5;
      return `<li class="tgt${on ? ' on' : ''}">
        <button class="tgt-main" data-action="target-use" data-id="${t.id}">
          <span class="tgt-name">${i + 1}. ${esc(t.name)}</span>
          <span class="tgt-range">${fmt(mToRange(t.rangeM, ru()), 0)} ${ru()}${angle}</span>
          <span class="tgt-hold">${hold}</span>
        </button>
        ${
          editingTargets
            ? `<span class="tgt-tools">
          <button class="btn small" data-action="target-move" data-id="${t.id}" data-dir="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>▲</button>
          <button class="btn small" data-action="target-move" data-id="${t.id}" data-dir="1" aria-label="Move down" ${i === list.length - 1 ? 'disabled' : ''}>▼</button>
          <button class="btn small danger" data-action="target-delete" data-id="${t.id}" aria-label="Delete">✕</button>
        </span>`
            : ''
        }
      </li>`;
    })
    .join('');
  return `<p class="hint">Dial ${tu} · wind hold ${rtu} for the wind set above${sh.windMph ? '' : ' (none now)'}. Tap a target to load it.</p>
    <ul class="tgt-list">${items}</ul>`;
}

// ---------- range card ----------

function viewCard() {
  ensureSelection();
  const { gun, load } = selected();
  if (!gun || !load) return noProfiles();
  const cd = S().card;
  return `
    <div class="card no-print">
      <label class="full">Rifle · load ${profileSelect()}</label>
      <div class="grid three">
        <label>From (${ru()})<input inputmode="decimal" data-bind="card.from" value="${esc(cd.from)}"></label>
        <label>To<input inputmode="decimal" data-bind="card.to" value="${esc(cd.to)}"></label>
        <label>Step<input inputmode="decimal" data-bind="card.step" value="${esc(cd.step)}"></label>
      </div>
      <p class="hint">Uses the conditions and wind on the Shoot tab. ${safeAir()}</p>
      <div class="row"><button class="btn" data-action="print">Print / save PDF</button><a class="btn" href="#minicard">Small DOPE card</a></div>
    </div>
    <div class="card">
      <h2 class="print-only">${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(load))}</h2>
      <div id="card-table">${cardTable()}</div>
    </div>
    ${huntingCard(gun, load)}`;
}

function huntingCard(gun, load) {
  const vital = num(load.vitalIn);
  const hasMin = num(load.minVelocity) > 0 || num(load.minEnergy) > 0;
  if (!(vital > 0) && !hasMin) {
    return `<div class="card no-print"><h2>Hunting</h2><p class="muted small">Set a vital zone size and minimum velocity or energy on the load (Rifles → Edit load → Hunting) to see point-blank range and your maximum ethical range here.</p><a class="btn small" href="#load/${gun.id}/${load.id}">Edit load</a></div>`;
  }
  const env = envFromConditions();
  const yd = (v) => `${fmt(mToRange(v * 0.9144, ru()), 0)} ${ru()}`;
  const parts = [];
  try {
    if (vital > 0) {
      const pb = pointBlank(gun, load, env, vital);
      const r = vital / 2;
      parts.push(`<p><b>Point-blank range, ${vital}" vital zone</b></p>
        <ul class="facts-list">
          <li>With your ${Number(load.zeroRange) || Number(gun.zeroRange) || 100} yd zero: hold dead-on from ${yd(pb.current.near ?? 0)} to <b>${yd(pb.current.far ?? 0)}</b>.</li>
          <li>Best zero: <b>${yd(pb.best.zeroYd)}</b> (${fmt(pb.best.heightAt100, 1)}" high at 100 yd). Then dead-on to <b>${yd(pb.best.far)}</b>, never more than ${fmt(r, 1)}" high (peak at ${yd(pb.best.peak.yd)}).</li>
        </ul>`);
    }
    if (hasMin) {
      const er = ethicalRange(gun, load, env);
      const lim = [num(load.minVelocity) > 0 ? `${load.minVelocity} fps` : '', num(load.minEnergy) > 0 ? `${load.minEnergy} ft-lb` : '']
        .filter(Boolean)
        .join(' and ');
      parts.push(
        er
          ? `<p><b>Maximum ethical range: ${yd(er.yd)}</b> <span class="muted">(${er.limitedBy} drops below your minimum of ${esc(lim)})</span></p>`
          : `<p><b>Meets your minimums (${esc(lim)}) past 1,500 yd.</b></p>`,
      );
    }
  } catch (e) {
    parts.push(`<p class="bad">${esc(e.message)}</p>`);
  }
  return `<div class="card"><h2>Hunting</h2>${parts.join('')}<p class="hint">Uses today's conditions, no wind. Range card rows past your ethical range are struck through.</p></div>`;
}

function cardRanges() {
  const cd = S().card;
  const from = num(cd.from);
  const to = num(cd.to);
  const step = num(cd.step);
  if (!(from >= 0 && to > from && step > 0)) return [];
  const out = [];
  for (let r = from; r <= to + 1e-9 && out.length < 200; r += step) out.push(r);
  return out;
}

function cardTable() {
  const { gun, load } = selected();
  if (!gun || !load) return '';
  const ranges = cardRanges();
  if (!ranges.length) return '<p class="muted">Set from, to and step.</p>';
  let res;
  try {
    res = computeAt(
      ranges.map((r) => rangeToM(r, ru())),
      gun,
      load,
    );
  } catch (e) {
    return `<p class="bad">${esc(e.message)}</p>`;
  }
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const click = num(o.clickValue) || (tu === 'MIL' ? 0.1 : 0.25);
  const d = tu === 'MIL' ? 1 : 2;
  const rd = rtu === 'MIL' ? 1 : 2;
  const windMph = num(state.shot.windMph) || 0;
  let limitYd = null;
  try {
    limitYd = ethicalRange(gun, load, envFromConditions())?.yd ?? null;
  } catch {
    /* shown elsewhere */
  }
  const fv = fullValueBrackets(
    ranges.map((r) => rangeToM(r, ru())),
    gun,
    load,
  );
  const body = res.rows
    .map((r, i) => {
      const e = dialElev(gun, r.elevRad);
      const w = radTo(rtu, r.windRad);
      const dope = store.dopeNear(load, r.rangeM, 2, gun);
      const beyond = limitYd !== null && r.rangeM / 0.9144 > limitYd + 0.5;
      const cls = `${r.mach < 0.9 ? 'sub' : r.mach < 1.2 ? 'trans' : ''}${beyond ? ' beyond' : ''}`;
      return `<tr class="${cls}">
        <td>${fmt(mToRange(r.rangeM, ru()), 0)}</td>
        <td><b>${fmt(e, d)}</b></td>
        <td>${Math.round(e / click)}</td>
        <td>${windMph ? `${dirLabel(r.windRad, 'R', 'L')} ${fmt(Math.abs(w), rd)}` : '–'}</td>
        ${(fv[i] || []).map((b) => `<td>${fmt(radTo(rtu, b.rad), rd)}</td>`).join('')}
        <td>${fmt(r.velocityFps, 0)}</td>
        <td>${fmt(r.energyFtLb, 0)}</td>
        <td>${fmt(r.time, 2)}</td>
        <td>${dope ? `<b>${esc(dope.elev)}</b>` : ''}</td>
      </tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table class="card-table">
    <thead><tr><th>${ru()}</th><th>Elev ${tu}</th><th>Clicks</th><th>Wind now${windMph ? ` @${fmt(showWind(windMph), 0)}` : ''}</th>${bracketSpeedsMph()
      .map((m) => `<th>${windLabel(m)} ${S().windUnit}</th>`)
      .join('')}<th>fps</th><th>ft-lb</th><th>TOF</th><th>DOPE</th></tr></thead>
    <tbody>${body}</tbody></table></div>
    <p class="hint">Wind columns: ${rtu} hold for a full-value (3 or 9 o'clock) wind at each speed, without spin drift; "Wind now" uses the Shoot tab's wind and includes spin drift. Shaded rows: transonic (orange) and subsonic (red). DOPE column: your saved elevation at that range.</p>`;
}

// ---------- small DOPE cards ----------

const CARD_SIZES = {
  cap: { label: 'Scope cap (2.25 × 1.5 in)', w: 2.25, h: 1.5 },
  stock: { label: 'Stock / business card (3.5 × 2 in)', w: 3.5, h: 2 },
  wrist: { label: 'Wrist coach (4.5 × 3 in)', w: 4.5, h: 3 },
  index: { label: 'Index card (5 × 3 in)', w: 5, h: 3 },
};
const DA_COLUMNS = [0, 2500, 5000, 7500];

function viewMiniCard() {
  ensureSelection();
  const { gun, load } = selected();
  if (!gun || !load) return noProfiles();
  const m = S().minicard;
  const sel = (key, value, options) =>
    `<select data-minicard="${key}">${options.map(([v, t]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `
    <div class="card no-print">
      <h2>Small DOPE card</h2>
      <label class="full">Rifle · load ${profileSelect()}</label>
      <div class="grid">
        <label>Size${sel(
          'size',
          m.size,
          Object.entries(CARD_SIZES).map(([k, v]) => [k, v.label]),
        )}</label>
        <label>Elevation for${sel('layout', m.layout, [
          ['today', "Today's conditions"],
          ['da', 'Density altitudes 0 / 2.5k / 5k / 7.5k ft'],
        ])}</label>
      </div>
      <div class="grid three">
        <label>From (${ru()})<input inputmode="decimal" data-minicard="from" value="${esc(m.from)}"></label>
        <label>To<input inputmode="decimal" data-minicard="to" value="${esc(m.to)}"></label>
        <label>Step<input inputmode="decimal" data-minicard="step" value="${esc(m.step)}"></label>
      </div>
      <div class="grid">
        <label>Copies per page${sel('copies', m.copies, [
          [1, '1'],
          [2, '2'],
          [4, '4'],
          [6, '6'],
        ])}</label>
      </div>
      <p class="hint">Wind columns are full-value (3 or 9 o'clock) holds at your bracket speeds (Settings). Print at 100% scale ("Actual size", not "Fit to page") so the card comes out the real size, then cut on the lines.</p>
      <div class="row"><button class="btn primary" data-action="print">Print / save PDF</button><a class="btn" href="#card">Back to range card</a></div>
    </div>
    <div id="minicard-sheet">${miniCards()}</div>`;
}

function miniCardRanges() {
  const m = S().minicard;
  const from = num(m.from);
  const to = num(m.to);
  const step = num(m.step);
  if (!(from > 0 && to >= from && step > 0)) return [];
  const out = [];
  for (let r = from; r <= to + 1e-9 && out.length < 40; r += step) out.push(r);
  return out;
}

function miniCards() {
  const { gun, load } = selected();
  const m = S().minicard;
  const size = CARD_SIZES[m.size] || CARD_SIZES.stock;
  const ranges = miniCardRanges();
  if (!ranges.length) return '<p class="muted card">Set from, to and step.</p>';
  const rangesM = ranges.map((r) => rangeToM(r, ru()));
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const d = tu === 'MIL' ? 1 : 2;
  const rd = rtu === 'MIL' ? 1 : 2;
  const env = envFromConditions();
  let head;
  let rows;
  let sub;
  try {
    // Narrow cards only have room for two wind columns.
    const speeds = bracketSpeedsMph().slice(0, size.w < 3 ? 1 : m.layout === 'da' ? 2 : 3);
    const shotFv = { ...state.shot, windBracketsMph: speeds };
    if (m.layout === 'da') {
      const cols = DA_COLUMNS.map((alt) => computeAt(rangesM, gun, load, { ...state.shot, windMph: 0, windZonesOn: false }, standardAt(alt)).rows);
      const wind = fullValueBrackets(rangesM, gun, load, standardAt(5000));
      head = [ru(), ...DA_COLUMNS.map((a) => (a ? `${a / 1000}k` : 'DA 0')), ...speeds.map((x) => `W${windLabel(x)}`)];
      rows = ranges.map((r, i) => [
        fmt(r, 0),
        ...cols.map((c) => (c[i] ? fmt(dialElev(gun, c[i].elevRad), d) : '–')),
        ...(wind[i] || []).slice(0, speeds.length).map((b) => fmt(radTo(rtu, b.rad), rd)),
      ]);
      sub = `elev ${tu} by DA · wind ${rtu} full value, ${S().windUnit}`;
    } else {
      const res = computeAt(rangesM, gun, load, { ...shotFv, windMph: 0, windZonesOn: false });
      const wind = fullValueBrackets(rangesM, gun, load).map((w) => w.slice(0, speeds.length));
      head = [ru(), `Elev`, ...speeds.map((x) => `W${windLabel(x)}`)];
      rows = ranges.map((r, i) => [
        fmt(r, 0),
        res.rows[i] ? fmt(dialElev(gun, res.rows[i].elevRad), d) : '–',
        ...(wind[i] || []).map((b) => fmt(radTo(rtu, b.rad), rd)),
      ]);
      const a = airProperties(env);
      sub = `DA ${fmt(a.densityAltitudeFt, 0)} ft · ${fmt(showTemp(env.tempF), 0)}${tempLabel()} · ${tu} · wind ${S().windUnit}`;
    }
  } catch (e) {
    return `<p class="bad card">${esc(e.message)}</p>`;
  }

  // Fit the rows to the card height.
  const headerIn = 0.34;
  const lineIn = (size.h - 0.16 - headerIn) / (rows.length + 1);
  const fontPt = Math.min(10, (lineIn * 72) / 1.18);
  const tooSmall = fontPt < 5;
  const title = `${store.gunLabel(gun)} · ${store.loadLabel(load)}`;
  const zero = Number(load.zeroRange) || Number(gun.zeroRange) || 100;
  const one = `<div class="minicard" style="width:${size.w}in;height:${size.h}in;--fs:${fontPt.toFixed(2)}pt">
      <div class="mc-title">${esc(title)}</div>
      <div class="mc-sub">${esc(`${fmt(Number(load.muzzleVelocity), 0)} fps · ${zero} yd zero · ${sub}`)}</div>
      <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c, j) => `<td${j === 1 && m.layout !== 'da' ? ' class="b"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </div>`;
  const copies = Math.max(1, Math.min(6, Number(m.copies) || 1));
  return `${tooSmall ? '<p class="warn no-print">Too many rows for this card: the text will be tiny. Use a bigger step or a bigger card.</p>' : ''}
    <div class="minicard-page">${Array.from({ length: copies }, () => one).join('')}</div>`;
}

// ---------- stage timer ----------

const TIMER_DEFAULTS = { par: '', delayMin: 2, delayMax: 4, random: true };
const timerSet = () => ({ ...TIMER_DEFAULTS, ...(S().timer || {}) });

// The run in progress: { phase: 'delay'|'running', startAt, parAt, shots: [{ targetId, target, rangeM, hit, t }] }
let timerRun = null;
let timerTick = null;
let audio = null;

function beep(freq = 2000, ms = 250, at = 0) {
  if (!audio) return;
  const t0 = audio.currentTime + at;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.5, t0 + 0.01);
  gain.gain.setValueAtTime(0.5, t0 + ms / 1000 - 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
  osc.connect(gain).connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + ms / 1000 + 0.02);
}

function viewTimer() {
  ensureSelection();
  const { gun, load } = selected();
  const t = timerSet();
  const stage = state.targetStage || '';
  const stages = store.targetStages(state);
  const runs = (state.timerRuns || [])
    .filter((r) => r.stage === stage)
    .slice(-10)
    .reverse();
  const best = runs.filter((r) => r.shots.length).reduce((b, r) => (!b || r.total < b.total ? r : b), null);
  const running = !!timerRun;
  return `
    <div class="card">
      <div class="row space"><h2>Stage timer</h2><a class="btn small" href="#shoot">Shoot</a></div>
      ${gun && load ? `<p class="muted small">${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(load))}</p>` : '<p class="warn">Pick a rifle and load on the Shoot tab to record hits.</p>'}
      <div class="timer-clock" id="timer-clock">${timerClockText()}</div>
      <div class="row timer-main">
        ${running ? '<button class="btn danger big" data-action="timer-stop">Stop</button>' : '<button class="btn primary big" data-action="timer-start">Start</button>'}
      </div>
      <div id="timer-live">${timerLiveHtml()}</div>
    </div>
    ${
      running
        ? ''
        : `<div class="card">
      <h2>Settings</h2>
      <div class="grid">
        <label>Stage${
          stages.length
            ? `<select data-timer="stage">${stages.map((x) => `<option value="${esc(x)}" ${x === stage ? 'selected' : ''}>${esc(x || 'Targets')}</option>`).join('')}</select>`
            : '<span class="muted small">Save targets on the Shoot tab</span>'
        }</label>
        <label>Par time (s)<input inputmode="decimal" data-timer="par" value="${esc(t.par)}" placeholder="e.g. 90"></label>
        <label>Start delay from (s)<input inputmode="decimal" data-timer="delayMin" value="${esc(t.delayMin)}"></label>
        <label>to (s)<input inputmode="decimal" data-timer="delayMax" value="${esc(t.delayMax)}"></label>
      </div>
      <p class="hint">After Start, the timer waits a random time in that window, then beeps: go. A double beep marks the par time. Tap the target you are on, then Hit or Miss after each shot: each shot gets its time. Stop when you're done (or it stops by itself 2 minutes past par). Keep the phone's sound on.</p>
    </div>`
    }
    ${
      runs.length
        ? `<div class="card"><h2>${esc(stage || 'Targets')}: runs</h2>
        ${best ? `<p>Best: <b>${fmt(best.total, 2)} s</b>, ${best.shots.filter((x) => x.hit).length}/${best.shots.length} hits (${esc(best.date)}).</p>` : ''}
        <ul class="log-list">${runs
          .map(
            (
              r,
            ) => `<li><div><b>${fmt(r.total, 2)} s</b> · ${r.shots.filter((x) => x.hit).length}/${r.shots.length} hits${num(r.par) > 0 ? ` · par ${esc(r.par)} s${r.total > num(r.par) ? ' (over)' : ''}` : ''}
              <div class="muted small">${esc(new Date(r.at).toLocaleString())} · ${r.shots.map((x) => `${esc(x.target || fmt(mToRange(x.rangeM, ru()), 0))} ${x.hit ? '✓' : '✗'} ${fmt(x.t, 1)}`).join(' · ')}</div></div>
              <button class="btn small danger" data-action="timer-run-delete" data-run="${r.id}">✕</button></li>`,
          )
          .join('')}</ul></div>`
        : ''
    }`;
}

function timerClockText() {
  if (!timerRun) {
    const last = (state.timerRuns || []).at(-1);
    return last && last.stage === (state.targetStage || '') ? fmt(last.total, 2) : '0.00';
  }
  if (timerRun.phase === 'delay') return 'Ready…';
  return fmt((performance.now() - timerRun.startAt) / 1000, 2);
}

function timerLiveHtml() {
  if (!timerRun || timerRun.phase !== 'running') return '';
  const tg = store.stageTargets(state, state.targetStage || '');
  const cur = state.shot.targetId;
  const shots = timerRun.shots;
  return `${
    tg.length
      ? `<div class="chips">${tg.map((t) => `<button class="btn small ${cur === t.id ? 'primary' : ''}" data-action="timer-target" data-id="${t.id}">${esc(t.name)} · ${fmt(mToRange(t.rangeM, ru()), 0)}</button>`).join('')}</div>`
      : ''
  }
    <div class="row hitmiss">
      <button class="btn hit" data-action="timer-shot" data-hit="1">Hit</button>
      <button class="btn miss" data-action="timer-shot" data-hit="0">Miss</button>
    </div>
    <p class="small">${shots.length ? shots.map((x) => `${esc(x.target || fmt(mToRange(x.rangeM, ru()), 0))} ${x.hit ? '✓' : '✗'} ${fmt(x.t, 1)}s`).join(' · ') : 'Shots show here.'}</p>
    ${timerTargetSolution()}`;
}

/** The dial for the selected target, so the timer page is enough on its own. */
function timerTargetSolution() {
  const s = dialNow();
  if (s.error) return '';
  return `<p class="timer-dial">${fmt(mToRange(s.rangeM, ru()), 0)} ${ru()}: dial <b>${s.row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(s.elev), s.d)}</b>, wind <b>${Math.abs(s.windHold) < 0.05 ? '0' : `${dirLabel(s.row.windRad + s.lead, 'R', 'L')} ${fmt(Math.abs(s.windHold), s.rd)}`}</b> ${s.rtu}</p>`;
}

function timerStart() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume?.();
  } catch {
    audio = null;
  }
  const t = timerSet();
  const lo = Math.max(0, num(t.delayMin) || 0);
  const hi = Math.max(lo, num(t.delayMax) || lo);
  const delay = t.random === false ? lo : lo + Math.random() * (hi - lo);
  timerRun = { phase: 'delay', shots: [], par: num(t.par) > 0 ? num(t.par) : null };
  const first = store.stageTargets(state, state.targetStage || '')[0];
  if (first) {
    state.shot.rangeM = first.rangeM;
    state.shot.lookAngleDeg = num(first.lookAngleDeg) || 0;
    state.shot.targetId = first.id;
  }
  rerender();
  timerRun.goTimer = setTimeout(() => {
    if (!timerRun) return;
    timerRun.phase = 'running';
    timerRun.startAt = performance.now();
    timerRun.at = new Date().toISOString();
    beep(2200, 350);
    navigator.vibrate?.(200);
    if (timerRun.par) {
      timerRun.parTimer = setTimeout(() => {
        beep(2200, 150);
        beep(2200, 150, 0.25);
        navigator.vibrate?.([100, 100, 100]);
      }, timerRun.par * 1000);
    }
    const live = document.getElementById('timer-live');
    if (live) live.innerHTML = timerLiveHtml();
    timerTick = setInterval(() => {
      const el = document.getElementById('timer-clock');
      if (el) el.textContent = timerClockText();
      const limit = (timerRun?.par || 300) + 120;
      if (timerRun && (performance.now() - timerRun.startAt) / 1000 > limit) timerStop();
    }, 50);
  }, delay * 1000);
}

function timerStop() {
  if (!timerRun) return;
  clearTimeout(timerRun.goTimer);
  clearTimeout(timerRun.parTimer);
  clearInterval(timerTick);
  const run = timerRun;
  timerRun = null;
  if (run.phase === 'running') {
    beep(1200, 200);
    const total = (performance.now() - run.startAt) / 1000;
    state.timerRuns = [
      ...(state.timerRuns || []),
      {
        id: store.newId(),
        at: run.at,
        date: new Date().toISOString().slice(0, 10),
        stage: state.targetStage || '',
        gunId: state.selection.gunId,
        par: run.par || '',
        total: Number(total.toFixed(2)),
        shots: run.shots,
      },
    ].slice(-100);
    persist();
    toast(`${fmt(total, 2)} s · ${run.shots.filter((x) => x.hit).length}/${run.shots.length} hits${run.par && total > run.par ? ' · over par' : ''}.`);
  }
  rerender();
}

function timerShot(hit) {
  if (!timerRun || timerRun.phase !== 'running') return;
  const { gun, load } = selected();
  const t = (performance.now() - timerRun.startAt) / 1000;
  const tg = state.targets.find((x) => x.id === state.shot.targetId);
  const rangeM = num(state.shot.rangeM);
  timerRun.shots.push({ targetId: tg?.id || null, target: tg?.name || '', rangeM, hit, t: Number(t.toFixed(2)) });
  if (gun && load && rangeM > 0) {
    let elev = '';
    try {
      const row = computeAt([rangeM], gun, load).rows[0];
      if (row) elev = Number(dialElev(gun, row.elevRad).toFixed(2));
    } catch {
      /* keep the shot */
    }
    store.recordShot(gun, {
      loadId: load.id,
      rangeM,
      targetId: tg?.id || null,
      target: tg?.name || '',
      hit,
      elev,
      units: gun.optic.turretUnits,
      stageT: Number(t.toFixed(2)),
    });
    persist();
  }
  navigator.vibrate?.(30);
  // A hit moves on to the next target in the stage.
  if (hit && tg) {
    const list = store.stageTargets(state, state.targetStage || '');
    const next = list[list.findIndex((x) => x.id === tg.id) + 1];
    if (next) {
      state.shot.rangeM = next.rangeM;
      state.shot.lookAngleDeg = num(next.lookAngleDeg) || 0;
      state.shot.targetId = next.id;
    }
  }
  const live = document.getElementById('timer-live');
  if (live) live.innerHTML = timerLiveHtml();
}

// ---------- stage card ----------

const STAGE_DEFAULTS = { size: 'wrist', copies: 2, extraMph: 5 };
const stageSet = () => ({ ...STAGE_DEFAULTS, ...(S().stagecard || {}) });

function viewStageCard() {
  ensureSelection();
  const { gun, load } = selected();
  if (!gun || !load) return noProfiles();
  const stages = store.targetStages(state);
  const m = stageSet();
  const sel = (key, value, options) =>
    `<select data-stagecard="${key}">${options.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  return `
    <div class="card no-print">
      <div class="row space"><h2>Stage card</h2><a class="btn small" href="#shoot">Shoot</a></div>
      <label class="full">Rifle · load ${profileSelect()}</label>
      <div class="grid">
        <label>Stage / spot${sel(
          'stage',
          state.targetStage || '',
          stages.map((x) => [x, x || 'Targets']),
        )}</label>
        <label>Size${sel(
          'size',
          m.size,
          Object.entries(CARD_SIZES).map(([k, v]) => [k, v.label]),
        )}</label>
        <label>Copies per page${sel('copies', m.copies, [
          [1, '1'],
          [2, '2'],
          [4, '4'],
        ])}</label>
        <label>Extra wind column (${S().windUnit})<input inputmode="decimal" data-stagecard="extraMph" value="${esc(m.extraMph)}"></label>
      </div>
      <p class="hint">One line per saved target, in stage order: range, up/down angle, elevation to dial (with the angle), the wind hold for the wind set on the Shoot tab, and the hold for the extra speed (full value). Print at 100% scale ("Actual size"), then cut on the lines.</p>
      <div class="row"><button class="btn primary" data-action="print">Print / save PDF</button></div>
    </div>
    <div id="minicard-sheet">${stageCards()}</div>`;
}

function stageCards() {
  const { gun, load } = selected();
  const m = stageSet();
  const size = CARD_SIZES[m.size] || CARD_SIZES.wrist;
  const stage = state.targetStage || '';
  const targets = store.stageTargets(state, stage);
  if (!targets.length) return '<p class="muted card">No saved targets in this stage. Save targets on the Shoot tab first.</p>';
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const d = tu === 'MIL' ? 1 : 2;
  const rd = rtu === 'MIL' ? 1 : 2;
  const extra = num(m.extraMph) > 0 ? num(m.extraMph) * (S().windUnit === 'm/s' ? 2.23694 : 1) : 0;
  const windNow = num(state.shot.windMph) || 0;
  let rows;
  try {
    rows = targets.map((t) => {
      const shot = { ...state.shot, lookAngleDeg: num(t.lookAngleDeg) || 0, rangeM: t.rangeM };
      if (Number.isFinite(num(t.azimuthDeg))) shot.azimuthDeg = num(t.azimuthDeg);
      const r = computeAt([t.rangeM], gun, load, shot).rows[0];
      if (!r) return [t.name, fmt(mToRange(t.rangeM, ru()), 0), '', '–', '–', '–'];
      const w = radTo(rtu, r.windRad);
      return [
        t.name,
        fmt(mToRange(t.rangeM, ru()), 0),
        num(t.lookAngleDeg) ? `${num(t.lookAngleDeg) > 0 ? '+' : ''}${fmt(num(t.lookAngleDeg), 0)}°` : '',
        fmt(dialElev(gun, r.elevRad), d),
        windNow || state.shot.windZonesOn ? `${dirLabel(r.windRad, 'R', 'L')}${fmt(Math.abs(w), rd)}` : '0',
        ...(extra ? [fmt(radTo(rtu, r.windPerMphRad * extra), rd)] : []),
      ];
    });
  } catch (e) {
    return `<p class="bad card">${esc(e.message)}</p>`;
  }
  const head = ['Tgt', ru(), '∠', 'Elev', 'Wind', ...(extra ? [`+${windLabel(extra)}`] : [])];
  const env = envFromConditions();
  const a = airProperties(env);
  const windTxt = state.shot.windZonesOn
    ? 'wind by zone'
    : `wind ${fmt(showWind(windNow), 0)} ${S().windUnit} from ${degToClock(num(state.shot.windFromDeg) || 0)} o'clock`;
  const headerIn = 0.34;
  const lineIn = (size.h - 0.16 - headerIn) / (rows.length + 1);
  const fontPt = Math.min(10, (lineIn * 72) / 1.18);
  const one = `<div class="minicard" style="width:${size.w}in;height:${size.h}in;--fs:${fontPt.toFixed(2)}pt">
      <div class="mc-title">${esc(`${stage || 'Targets'} · ${store.gunLabel(gun)}`)}</div>
      <div class="mc-sub">${esc(`${store.loadLabel(load)} · DA ${fmt(a.densityAltitudeFt, 0)} ft · ${windTxt} · ${tu}`)}</div>
      <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c, j) => `<td${j === 3 ? ' class="b"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </div>`;
  const copies = Math.max(1, Math.min(4, Number(m.copies) || 1));
  return `${fontPt < 5 ? '<p class="warn no-print">Too many targets for this card size: the text will be tiny. Use a bigger card.</p>' : ''}
    <div class="minicard-page">${Array.from({ length: copies }, () => one).join('')}</div>`;
}

// ---------- guns ----------

function viewGuns() {
  const list = state.guns
    .map((g) => {
      const o = g.optic;
      const loads = g.loads
        .map(
          (l) => `<li>
            <div><b>${esc(store.loadLabel(l))}</b><div class="muted">${esc(l.dragModel)} ${esc(l.bc)}${(l.bcBands || []).length > 1 ? ' (speed bands)' : ''} · ${esc(l.muzzleVelocity)} fps · ${l.dope.length} DOPE</div></div>
            <div class="row tight">
              <button class="btn small" data-action="use-load" data-gun="${g.id}" data-load="${l.id}">Use</button>
              <a class="btn small" href="#dope/${g.id}/${l.id}">DOPE</a>
              <a class="btn small" href="#chrono/${g.id}/${l.id}">Chrono</a>
              <a class="btn small${store.ammoLow(l) ? ' low' : ''}" href="#ammo/${g.id}/${l.id}">Ammo${l.ammo.onHand !== '' ? ` · ${esc(l.ammo.onHand)}` : ''}</a>
              <a class="btn small" href="#load/${g.id}/${l.id}">Edit</a>
            </div></li>`,
        )
        .join('');
      return `<div class="card">
        <div class="row space"><h2>${esc(store.gunLabel(g))}</h2><div class="row tight"><a class="btn small" href="#log/${g.id}">Log · ${store.roundCount(g)} rds</a><a class="btn small" href="#dev/${g.id}">Load dev</a><a class="btn small" href="#sharegun/${g.id}">Share</a><a class="btn small" href="#gun/${g.id}">Edit rifle</a></div></div>
        <p class="muted">${esc([g.caliber, g.barrelLength && g.barrelLength + '" bbl', g.twist && `1:${g.twist} ${g.twistDir === 'L' ? 'LH' : 'RH'}`, `zero ${g.zeroRange} yd`].filter(Boolean).join(' · '))}<br>
        ${esc([o.name, `${o.turretUnits} turrets, ${o.clickValue}/click`, o.focalPlane, `sight height ${g.sightHeight}"`].filter(Boolean).join(' · '))}${g.altScopes?.length ? ` <span class="muted small">(+${g.altScopes.length} other scope${g.altScopes.length > 1 ? 's' : ''})</span>` : ''}</p>
        <ul class="loads">${loads || '<li class="muted">No loads yet.</li>'}</ul>
        <a class="btn" href="#load/${g.id}/new">Add load</a>
      </div>`;
    })
    .join('');
  return `${backupBanner()}${list || noProfiles()}${state.guns.length ? '<a class="btn primary wide" href="#gun/new">Add a rifle</a>' : ''}`;
}

function field(label, name, value, attrs = '', help = '') {
  return `<label>${label}<input name="${name}" value="${esc(value ?? '')}" ${attrs}>${help ? `<small class="muted">${help}</small>` : ''}</label>`;
}

function select(label, name, value, options) {
  return `<label>${label}<select name="${name}">${options.map(([v, t]) => `<option value="${v}" ${String(value) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
}

const NUM = 'inputmode="decimal"';

function viewGunForm(id) {
  const existing = id !== 'new' ? store.findGun(state, id) : null;
  if (id !== 'new' && !existing) return '<div class="card">Rifle not found.</div>';
  const g = existing || store.newGun();
  const o = g.optic;
  return `<form class="card" data-form="gun" data-id="${esc(id)}">
    <h2>${existing ? 'Edit rifle' : 'New rifle'}</h2>
    <div class="grid">
      ${field('Name', 'name', g.name, 'placeholder="e.g. Tikka CTR 6.5"')}
      ${field('Caliber', 'caliber', g.caliber, 'placeholder="6.5 Creedmoor"')}
      ${field('Make', 'make', g.make)}
      ${field('Model', 'model', g.model)}
      ${field('Barrel length (in)', 'barrelLength', g.barrelLength, NUM)}
      ${field('Twist (in per turn)', 'twist', g.twist, NUM, 'e.g. 8 for 1:8')}
      ${select('Twist direction', 'twistDir', g.twistDir, [
        ['R', 'Right hand'],
        ['L', 'Left hand'],
      ])}
      ${field('Zero range (yd)', 'zeroRange', g.zeroRange, `${NUM} required`)}
      ${field('Sight height (in)', 'sightHeight', g.sightHeight, `${NUM} required`, 'Center of bore to center of scope')}
    </div>
    <h3>Optic</h3>
    <div class="grid">
      ${field('Scope', 'optic.name', o.name, 'placeholder="e.g. Vortex Razor HD Gen III 6-36x56"')}
      ${select('Turret units', 'optic.turretUnits', o.turretUnits, [
        ['MIL', 'MIL (MRAD)'],
        ['MOA', 'MOA'],
      ])}
      ${field('Click value', 'optic.clickValue', o.clickValue, `${NUM} required`, '0.1 MIL, 0.25 MOA, 0.125 MOA ...')}
      ${select('Reticle units', 'optic.reticleUnits', o.reticleUnits, [
        ['MIL', 'MIL'],
        ['MOA', 'MOA'],
      ])}
      ${select('Focal plane', 'optic.focalPlane', o.focalPlane, [
        ['FFP', 'First (FFP)'],
        ['SFP', 'Second (SFP)'],
      ])}
      ${field('SFP calibrated power', 'optic.calibratedMag', o.calibratedMag, NUM, 'Only for SFP')}
      ${field('Elevation travel (turret units)', 'optic.maxElevation', o.maxElevation, NUM, 'Optional: warns when a shot needs more')}
      ${field('Elevation tracking (%)', 'optic.elevationTracking', o.elevationTracking, NUM, '100 = moves what it says. From a tall-target test; blank if untested')}
    </div>
    <details class="mover">
      <summary>Tall-target test calculator</summary>
      <p class="hint">Hang a tall target with a plumb line at a measured distance (100 yd is typical). Shoot a group at your zero, dial up a lot (10 MIL or 30 MOA), and shoot a second group. Measure between the group centers.</p>
      <div class="grid">
        <label>Dialed (turret units)<input data-tt="dialed" ${NUM} placeholder="10"></label>
        <label>Groups moved (in)<input data-tt="measured" ${NUM} placeholder="35.6"></label>
        <label>Distance (yd)<input data-tt="distance" ${NUM} value="100"></label>
      </div>
      <button class="btn small" type="button" data-action="tall-target">Work out tracking</button>
    </details>
    ${existing ? otherScopesHtml(g) : ''}
    <h3>Barrel</h3>
    <div class="grid">
      ${field('Expected barrel life (rounds)', 'barrelLife', g.barrelLife, NUM, 'e.g. 3000 for 6.5 Creedmoor')}
      ${field('Rounds fired before the log', 'roundsBeforeLog', g.roundsBeforeLog, NUM, 'Starting count')}
    </div>
    <h3>Setups that move the point of impact</h3>
    <p class="hint">E.g. suppressor on: shoot a group at 100 yd and enter how far impact moved from your zero (+ up / + right). Pick the setup on the Shoot tab.</p>
    ${[0, 1, 2]
      .map((i) => {
        const z = g.zeroShifts[i] || {};
        return `<div class="grid three shift-row">
          <input type="hidden" name="shift_${i}_id" value="${esc(z.id || '')}">
          <label>Name<input name="shift_${i}_name" value="${esc(z.name || '')}" placeholder="${i === 0 ? 'Suppressor' : ''}"></label>
          <label>Up (in)<input name="shift_${i}_up" inputmode="decimal" value="${esc(z.upIn ?? '')}"></label>
          <label>Right (in)<input name="shift_${i}_right" inputmode="decimal" value="${esc(z.rightIn ?? '')}"></label>
        </div>`;
      })
      .join('')}
    <label class="full">Notes<textarea name="notes" rows="3">${esc(g.notes)}</textarea></label>
    <div class="row">
      <button class="btn primary" type="submit">Save</button>
      <a class="btn" href="#guns">Cancel</a>
      ${existing ? `<button class="btn danger" type="button" data-action="delete-gun" data-gun="${g.id}">Delete rifle</button>` : ''}
    </div>
  </form>`;
}

function otherScopesHtml(g) {
  const list = g.altScopes || [];
  return `<h3>Other scopes for this rifle</h3>
    <p class="hint">The fields above are the scope on the rifle now. Keep others here (a hunting and a match scope, say), each with its own sight height, zero, turrets and tracking. DOPE you save records the scope it was shot with.</p>
    ${
      list.length
        ? `<ul class="snap-list">${list
            .map(
              (
                x,
              ) => `<li><div><b>${esc(store.scopeName(x.optic))}</b><div class="muted small">${esc(x.optic.turretUnits)} ${esc(x.optic.clickValue)}/click · sight height ${esc(x.sightHeight)}" · zero ${esc(x.zeroRange)} yd</div></div>
        <div class="row tight"><button class="btn small" type="button" data-action="scope-use" data-scope="${x.id}">Put on</button><button class="btn small danger" type="button" data-action="scope-delete" data-scope="${x.id}">Delete</button></div></li>`,
            )
            .join('')}</ul>`
        : ''
    }
    <button class="btn small" type="button" data-action="scope-add">Keep this scope and add another</button>`;
}

function viewLoadForm(gunId, loadId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const existing = loadId !== 'new' ? gun.loads.find((l) => l.id === loadId) : null;
  if (loadId !== 'new' && !existing) return '<div class="card">Load not found.</div>';
  const l = existing || store.newLoad();
  return `<div class="card">
      <h2>Bullet library</h2>
      <div class="chips">${CARTRIDGES.map(([label, q]) => `<button type="button" class="btn small" data-action="lib-cartridge" data-q="${esc(q)}">${esc(label)}</button>`).join('')}</div>
      <input data-lib-search placeholder="Search: 6.5 147, berger 30, 308 175 gold medal…" autocomplete="off">
      <div id="lib-results" class="lib-results"><p class="hint">Fills in the bullet, weight, diameter and BC (plus the box velocity for factory ammo). Works offline.</p></div>
    </div>
    <form class="card" data-form="load" data-gun="${esc(gunId)}" data-id="${esc(loadId)}">
    <h2>${existing ? 'Edit load' : 'New load'} <span class="muted">for ${esc(store.gunLabel(gun))}</span></h2>
    <div class="grid">
      ${field('Name', 'name', l.name, 'placeholder="e.g. Hornady ELD-M factory"')}
      ${field('Bullet', 'bullet', l.bullet, 'placeholder="140 gr ELD-M"')}
      ${field('Weight (gr)', 'weight', l.weight, `${NUM} required`)}
      ${field('Diameter (in)', 'diameter', l.diameter, NUM, '.264 for 6.5 mm, .308 for .30 cal')}
      ${field('Bullet length (in)', 'length', l.length, NUM, 'Needed for spin drift and stability')}
      ${select('Drag model', 'dragModel', l.dragModel, [
        ['G7', 'G7 (boat-tail, long range)'],
        ['G1', 'G1'],
      ])}
      ${field('Ballistic coefficient', 'bc', l.bc, `${NUM} required`, 'For the drag model above, from the box or maker')}
      ${field('Muzzle velocity (fps)', 'muzzleVelocity', l.muzzleVelocity, `${NUM} required`, 'Chronograph it in your rifle')}
      ${field('MV measured at temp (°F)', 'mvTempF', l.mvTempF, NUM, 'Optional')}
      ${field('MV change per °F (fps)', 'mvTempSensitivity', l.mvTempSensitivity, NUM, 'Optional, e.g. 1.0')}
    </div>
    <details class="mover" id="bc-bands" ${(l.bcBands || []).length ? 'open' : ''}>
      <summary>BC by speed (Sierra-style bands)</summary>
      <p class="hint">Some makers (Sierra) publish a BC for each speed band, e.g. .462 at 2600 fps and above, .447 down to 2100 ... Enter them fastest first; the last band runs down to 0 fps. The BC above should be the first band's: if you change it (or true the BC), every band scales with it.</p>
      ${[0, 1, 2, 3]
        .map((i) => {
          const b = (l.bcBands || [])[i] || {};
          return `<div class="grid">
            <label>Band ${i + 1} BC<input name="band_${i}_bc" ${NUM} value="${esc(b.bc ?? '')}"></label>
            <label>From (fps and above)<input name="band_${i}_fps" ${NUM} value="${esc(b.minFps ?? '')}" placeholder="${i === 0 ? '2600' : ''}"></label>
          </div>`;
        })
        .join('')}
    </details>
    <h3>Hunting (optional)</h3>
    <div class="grid">
      ${field('Vital zone (in)', 'vitalIn', l.vitalIn, NUM, 'e.g. 6 for deer, 8 for elk')}
      ${field('Minimum velocity (fps)', 'minVelocity', l.minVelocity, NUM, "Bullet maker's expansion minimum")}
      ${field('Minimum energy (ft-lb)', 'minEnergy', l.minEnergy, NUM, 'Your own limit, e.g. 1000 for deer')}
    </div>
    ${existing ? `<p class="hint">Chronograph sessions: <a href="#chrono/${gun.id}/${l.id}">${l.chrono.length} saved</a>.</p>` : ''}
    <h3>Zero for this load</h3>
    <div class="grid">
      ${field('Zero range (yd)', 'zeroRange', l.zeroRange, NUM, `Blank = rifle's ${gun.zeroRange} yd`)}
      ${field('Zero day temp (°F)', 'zeroTempF', l.zeroTempF, NUM, 'Blank = 59 °F')}
      ${field('Zero day station pressure (inHg)', 'zeroPressureInHg', l.zeroPressureInHg, NUM, 'Blank = 29.92')}
    </div>
    <label class="full">Notes<textarea name="notes" rows="3">${esc(l.notes)}</textarea></label>
    <div class="row">
      <button class="btn primary" type="submit">Save</button>
      <a class="btn" href="#guns">Cancel</a>
      ${existing ? `<button class="btn danger" type="button" data-action="delete-load" data-gun="${gun.id}" data-load="${l.id}">Delete load</button>` : ''}
    </div>
  </form>`;
}

let libResults = [];

function libResultsHtml(query) {
  libResults = searchLibrary(query);
  if (!String(query).trim()) return '<p class="hint">Fills in the bullet, weight, diameter and BC (plus the box velocity for factory ammo). Works offline.</p>';
  if (!libResults.length) return '<p class="hint">Nothing found. Try fewer words, or enter the bullet by hand from the box.</p>';
  return `<ul class="lib-list">${libResults
    .map((x, i) => {
      const b = x.kind === 'factory' ? x.bullet : x;
      const bc = `G1 ${b.g1}${b.g1Bands ? ` (${b.g1Bands.length} speed bands)` : ''}${b.g7 ? ` · G7 ${b.g7}` : ''}`;
      return `<li><button type="button" data-action="lib-pick" data-idx="${i}">
        <span class="lib-kind">${x.kind === 'factory' ? 'Ammo' : 'Bullet'}</span>
        <b>${esc(x.kind === 'factory' ? factoryLabel(x) : bulletLabel(x))}</b>
        <small>${esc(bc)}${x.kind === 'factory' ? ` · ${x.muzzleVelocity} fps box velocity (${barrelNote(x)})${x.subsonic ? ' · subsonic' : ''}` : ''}</small>
      </button></li>`;
    })
    .join('')}</ul>`;
}

function fillLoadForm(entry) {
  const form = document.querySelector('form[data-form="load"]');
  if (!form) return;
  const fields = loadFieldsFrom(entry);
  for (const [k, v] of Object.entries(fields)) {
    const el = form.elements[k];
    if (el && !Array.isArray(v)) el.value = v;
  }
  for (let i = 0; i < 4; i++) {
    const b = fields.bcBands[i];
    form.elements[`band_${i}_bc`].value = b ? b.bc : '';
    form.elements[`band_${i}_fps`].value = b ? b.minFps : '';
  }
  if (fields.bcBands.length) document.getElementById('bc-bands').open = true;
  const notes = [];
  if (entry.kind === 'factory') notes.push(`Box velocity ${entry.muzzleVelocity} fps (${barrelNote(entry)}): chronograph your rifle and enter that instead.`);
  if (entry.subsonic) notes.push('Subsonic: drops fast past 100 yd, so true the velocity at the range you shoot.');
  const lb = entry.kind === 'factory' ? entry.bullet : entry;
  if (lb.g1Bands) notes.push(`Uses Sierra's G1 BCs for ${lb.g1Bands.length} speed bands.`);
  else if (!lb.g7) notes.push('Only a G1 BC is published for this bullet, so the load uses G1.');
  notes.push('Add the bullet length (measure one) for spin drift.');
  toast(notes.join(' '));
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function readForm(form, target) {
  const fd = new FormData(form);
  for (const [k, raw] of fd.entries()) {
    if (k.startsWith('shift_') || k.startsWith('band_')) continue;
    const v = typeof raw === 'string' ? raw.trim() : raw;
    const input = form.elements[k];
    const numeric = input?.getAttribute?.('inputmode') === 'decimal';
    const val = numeric && v !== '' ? Number(v) : v;
    const path = k.split('.');
    let t = target;
    while (path.length > 1) t = t[path.shift()];
    t[path[0]] = val;
  }
}

function validateNumbers(form) {
  for (const el of form.querySelectorAll('input[inputmode="decimal"]')) {
    if (el.value.trim() !== '' && !Number.isFinite(Number(el.value))) {
      el.focus();
      return `${el.parentElement.firstChild.textContent.trim()} must be a number.`;
    }
  }
  return null;
}

// ---------- load development ----------

const DEV_VARIABLES = [
  ['charge', 'Powder charge', 'gr'],
  ['seating', 'Seating depth / jump', 'in'],
  ['other', 'Something else', ''],
];

function viewDevList(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const tests = [...gun.loadDev].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const today = new Date().toISOString().slice(0, 10);
  return `<div class="card">
      <div class="row space"><h2>Load development</h2><a class="btn small" href="#guns">Rifles</a></div>
      <p class="muted">${esc(store.gunLabel(gun))}. A test is one ladder: the same load with one thing changed in steps, such as the powder charge or the seating depth.</p>
      ${
        tests.length
          ? `<ul class="log-list">${tests
              .map((t) => {
                const a = analyzeDev(t);
                const flat = a.flat ? a.rows.find((r) => r.id === a.flat.middle) : null;
                return `<li><a href="#dev/${gun.id}/${t.id}"><b>${esc(t.name)}</b></a>
                  <span class="muted small">${esc(t.date)} · ${t.rows.length} steps${flat ? ` · node near ${esc(flat.value)} ${esc(t.unit)}` : ''}</span></li>`;
              })
              .join('')}</ul>`
          : '<p class="muted">No tests yet.</p>'
      }
    </div>
    <form class="card" data-form="dev-test" data-gun="${gun.id}">
      <h2>New test</h2>
      <div class="grid">
        <label class="full">Name<input name="name" required placeholder="e.g. H4350 ladder, 140 ELD-M"></label>
        <label>What changes<select name="variable">${DEV_VARIABLES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
        <label>Unit<input name="unit" value="gr" placeholder="gr, in, thou"></label>
        <label>Group distance (yd)<input name="distanceYd" inputmode="decimal" value="100"></label>
        <label>For load<select name="loadId"><option value="">None</option>${gun.loads.map((l) => `<option value="${l.id}">${esc(store.loadLabel(l))}</option>`).join('')}</select></label>
        <label>Date<input name="date" type="date" value="${today}"></label>
      </div>
      <label class="full">Notes<input name="notes" placeholder="e.g. Hornady brass, CCI BR-2, 0.020 jump"></label>
      <button class="btn primary" type="submit">Start test</button>
    </form>`;
}

let devDraft = null; // speeds pasted or imported for the next step

function viewDevTest(gunId, testId) {
  const gun = store.findGun(state, gunId);
  const t = gun?.loadDev.find((x) => x.id === testId);
  if (!t) return '<div class="card">Test not found.</div>';
  const a = analyzeDev(t);
  const unit = t.unit || '';
  const load = gun.loads.find((l) => l.id === t.loadId);
  const byId = (id) => a.rows.find((r) => r.id === id);
  const flatMid = a.flat ? byId(a.flat.middle) : null;
  const notes = [];
  if (a.flat) {
    notes.push(
      `<b>Flattest stretch:</b> ${esc(byId(a.flat.start).value)}–${esc(byId(a.flat.end).value)} ${esc(unit)}, velocity changes only ${fmt(a.flat.spread, 0)} fps. A likely node: the middle, <b>${esc(flatMid.value)} ${esc(unit)}</b>, gives room either side for lot and temperature changes.`,
    );
  } else if (a.rows.filter((r) => Number(r.avg) > 0).length >= 4) {
    notes.push('No clearly flat stretch yet: velocity climbs evenly. Try finer steps or a wider range.');
  } else {
    notes.push('Add at least four steps with velocities to look for a flat stretch (node).');
  }
  if (a.bestSd) notes.push(`<b>Lowest SD:</b> ${esc(byId(a.bestSd).value)} ${esc(unit)} (SD ${fmt(byId(a.bestSd).sd, 1)} fps).`);
  if (a.bestGroup) {
    const g = byId(a.bestGroup);
    const moa = groupMoa(g.groupIn, t.distanceYd);
    notes.push(`<b>Smallest group:</b> ${esc(g.value)} ${esc(unit)} (${fmt(g.groupIn, 2)} in${moa ? `, ${fmt(moa, 2)} MOA` : ''}).`);
  }
  notes.push('Three to five shots per step can mislead: confirm the pick with a longer string before you load a batch.');
  const steps = new Map(a.steps.map((s) => [s.toId, s]));
  const rows = a.rows
    .map((r) => {
      const moa = groupMoa(r.groupIn, t.distanceYd);
      const st = steps.get(r.id);
      const inFlat = a.flat && [a.flat.start, a.flat.middle, a.flat.end].includes(r.id);
      return `<tr class="${inFlat ? 'ld-node' : ''}">
        <td><b>${esc(r.value)}</b></td>
        <td>${Number(r.avg) > 0 ? fmt(r.avg, 0) : '–'}</td>
        <td>${st ? `${st.dv >= 0 ? '+' : ''}${fmt(st.dv, 0)}` : ''}</td>
        <td class="${r.id === a.bestSd ? 'ld-best' : ''}">${Number.isFinite(Number(r.sd)) && r.sd !== '' && r.sd !== null ? fmt(r.sd, 1) : '–'}</td>
        <td>${Number.isFinite(Number(r.es)) && r.es !== '' && r.es !== null ? fmt(r.es, 0) : '–'}</td>
        <td class="${r.id === a.bestGroup ? 'ld-best' : ''}">${Number(r.groupIn) > 0 ? `${fmt(r.groupIn, 2)}"${moa ? `<br><small>${fmt(moa, 2)} MOA</small>` : ''}` : '–'}</td>
        <td><div class="row tight">
          ${load && Number(r.avg) > 0 ? `<button class="btn small" data-action="dev-use" data-gun="${gun.id}" data-test="${t.id}" data-row="${r.id}" title="Use as ${esc(store.loadLabel(load))} MV">MV</button>` : ''}
          <button class="btn small danger" data-action="dev-row-delete" data-gun="${gun.id}" data-test="${t.id}" data-row="${r.id}" aria-label="Delete step">✕</button>
        </div></td>
      </tr>${r.notes ? `<tr class="ld-note"><td></td><td colspan="6" class="muted small">${esc(r.notes)}</td></tr>` : ''}`;
    })
    .join('');
  return `<div class="card">
      <div class="row space"><h2>${esc(t.name)}</h2><a class="btn small" href="#dev/${gun.id}">All tests</a></div>
      <p class="muted">${esc(store.gunLabel(gun))}${load ? ` · ${esc(store.loadLabel(load))}` : ''} · ${esc(t.date)} · groups at ${esc(t.distanceYd)} yd${t.notes ? ` · ${esc(t.notes)}` : ''}</p>
      ${devChartSvg(t, a)}
      ${
        a.rows.length
          ? `<div class="table-wrap"><table class="card-table ld-table">
              <thead><tr><th>${esc(unit || 'Step')}</th><th>Avg fps</th><th>Δ</th><th>SD</th><th>ES</th><th>Group</th><th></th></tr></thead>
              <tbody>${rows}</tbody></table></div>
            <div class="ld-notes">${notes.map((n) => `<p>${n}</p>`).join('')}</div>`
          : '<p class="muted">No steps yet. Shoot each step over the chronograph and/or for a group, then add it below.</p>'
      }
    </div>
    <form class="card" data-form="dev-row" data-gun="${gun.id}" data-test="${t.id}">
      <h2>Add a step</h2>
      <div class="grid">
        <label>${esc(DEV_VARIABLES.find((v) => v[0] === t.variable)?.[1] || 'Value')}${unit ? ` (${esc(unit)})` : ''}<input name="value" inputmode="decimal" required></label>
        <label>Group (in, center to center)<input name="groupIn" inputmode="decimal"></label>
      </div>
      <label class="btn">Import chronograph file (CSV)<input type="file" accept=".csv,.txt,text/csv,text/plain" data-action="dev-file" hidden></label>
      <p class="hint">Or type / paste this step's speeds (fps), one per line. No chronograph? Leave it blank and enter just the group.</p>
      <textarea name="paste" rows="3" data-dev-paste placeholder="2701&#10;2695&#10;2704"></textarea>
      <div id="dev-preview">${devPreview()}</div>
      <label class="full">Notes<input name="notes" placeholder="e.g. flyer, pressure signs, sticky bolt"></label>
      <div class="row">
        <button class="btn primary" type="submit">Add step</button>
        <button class="btn danger" type="button" data-action="dev-delete" data-gun="${gun.id}" data-test="${t.id}">Delete test</button>
      </div>
    </form>`;
}

function devPreview() {
  const v = devDraft?.velocities || [];
  if (!v.length) return '';
  const st = chronoStats(v);
  return `<p class="hint">${st.n} shots · avg ${fmt(st.avg, 0)} · SD ${fmt(st.sd, 1)} · ES ${fmt(st.es, 0)} fps</p>`;
}

// ---------- map ranging ----------

const LAYERS = {
  topo: {
    name: 'Topo',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    opts: {
      subdomains: 'abc',
      maxZoom: 17,
      attribution:
        'Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM · Style © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
    },
  },
  street: {
    name: 'Street',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    opts: { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' },
  },
};

let leafletMap = null;
let mapLayers = {};
const elevCache = new Map(); // "lat,lon" -> metres
let mapCalc = null; // last result: { horizontalM, bearingDeg, rangeM, angleDeg, riseM }

function viewMap() {
  const m = state.map;
  const seg = (key, val, label) => `<button class="${m[key] === val ? 'on' : ''}" data-action="map-set" data-key="${key}" data-val="${val}">${label}</button>`;
  return `<div class="card map-card">
      <div class="row space"><h2>Map ranging</h2><a class="btn small" href="#shoot">Shoot</a></div>
      <div id="map" class="map"><p class="muted">Loading the map…</p></div>
      <div class="grid">
        <label>Tap the map to set<div class="seg">${seg('tapSets', 'target', 'Target')}${seg('tapSets', 'me', 'My position')}</div></label>
        <label>Map<div class="seg">${seg('layer', 'topo', 'Topo')}${seg('layer', 'street', 'Street')}</div></label>
      </div>
      <button class="btn" data-action="map-gps">Put me at my GPS position</button>
      <div id="map-out">${mapOutHtml()}</div>
      <p class="hint">Map areas you have looked at stay available offline. Angles come from a 90 m terrain model, so they can be a degree or two off on steep or broken ground: check with the Level when you're there.</p>
    </div>`;
}

async function initMap() {
  const el = document.getElementById('map');
  try {
    await loadScript('vendor/leaflet/leaflet.js');
  } catch {
    el.innerHTML = '<p class="bad">The map needs signal the first time it opens.</p>';
    return;
  }
  const L = globalThis.L;
  el.innerHTML = '';
  const m = state.map;
  const start = m.view || (m.me ? { lat: m.me.lat, lon: m.me.lon, zoom: 15 } : null);
  leafletMap = L.map(el, { zoomControl: true, attributionControl: true });
  mapLayers = Object.fromEntries(Object.entries(LAYERS).map(([k, v]) => [k, L.tileLayer(v.url, { ...v.opts, crossOrigin: true })]));
  (mapLayers[m.layer] || mapLayers.topo).addTo(leafletMap);
  if (start) leafletMap.setView([start.lat, start.lon], start.zoom || 15);
  else leafletMap.setView([39.5, -98.35], 4); // the whole US until there is a position
  leafletMap.on('moveend', () => {
    const c = leafletMap.getCenter();
    state.map.view = { lat: c.lat, lon: c.lng, zoom: leafletMap.getZoom() };
    persist();
  });
  leafletMap.on('click', (e) => {
    const p = { lat: e.latlng.lat, lon: e.latlng.lng };
    state.map[state.map.tapSets === 'me' ? 'me' : 'target'] = p;
    if (state.map.tapSets === 'me') setMapMode('tapSets', 'target'); // then tap the target
    persist();
    drawMap();
  });
  drawMap();
  if (!m.view && !m.me) locateMe(false);
}

function setMapMode(key, val) {
  state.map[key] = val;
  for (const b of document.querySelectorAll(`[data-action="map-set"][data-key="${key}"]`)) b.classList.toggle('on', b.dataset.val === val);
}

let mapShapes = [];
function drawMap() {
  const L = globalThis.L;
  if (!leafletMap || !L) return;
  for (const s of mapShapes) s.remove();
  mapShapes = [];
  const { me, target } = state.map;
  const stage = store.stageTargets(state, state.targetStage || '').filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lon));
  for (const t of stage) {
    const c = L.circleMarker([t.lat, t.lon], { radius: 6, color: '#f0a020', weight: 2, fillOpacity: 0.5 }).bindTooltip(t.name).addTo(leafletMap);
    c.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      state.map.target = { lat: t.lat, lon: t.lon };
      persist();
      drawMap();
    });
    mapShapes.push(c);
  }
  if (me) mapShapes.push(L.circleMarker([me.lat, me.lon], { radius: 8, color: '#3b82f6', weight: 3, fillOpacity: 0.8 }).bindTooltip('You').addTo(leafletMap));
  if (target)
    mapShapes.push(
      L.circleMarker([target.lat, target.lon], { radius: 8, color: '#ff3b30', weight: 3, fillOpacity: 0.8 }).bindTooltip('Target').addTo(leafletMap),
    );
  if (me && target)
    mapShapes.push(
      L.polyline(
        [
          [me.lat, me.lon],
          [target.lat, target.lon],
        ],
        { color: '#ff3b30', weight: 2, dashArray: '6 6' },
      ).addTo(leafletMap),
    );
  updateMapCalc();
}

async function updateMapCalc() {
  const { me, target } = state.map;
  const out = () => {
    const el = document.getElementById('map-out');
    if (el) el.innerHTML = mapOutHtml();
  };
  if (!me || !target) {
    mapCalc = null;
    out();
    return;
  }
  const db = distanceBearing(me, target);
  mapCalc = { horizontalM: db.distanceM, bearingDeg: db.bearingDeg, rangeM: db.distanceM, angleDeg: null, riseM: null, pending: true };
  out();
  const key = (p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
  try {
    const need = [me, target].filter((p) => !elevCache.has(key(p)));
    if (need.length) {
      const hs = await fetchElevations(need);
      need.forEach((p, i) => elevCache.set(key(p), hs[i]));
    }
    // Still the same points?
    if (state.map.me !== me || state.map.target !== target) return;
    const sl = slant(db.distanceM, elevCache.get(key(me)), elevCache.get(key(target)));
    mapCalc = { ...mapCalc, ...sl, pending: false };
  } catch {
    mapCalc = { ...mapCalc, pending: false, noElevation: true };
  }
  out();
}

function mapOutHtml() {
  const { me, target } = state.map;
  if (!me) return '<p class="muted">Set your position: GPS, or choose "My position" and tap the map.</p>';
  if (!target) return '<p class="muted">Now tap the target on the map.</p>';
  if (!mapCalc) return '';
  const c = mapCalc;
  const angle =
    c.angleDeg === null
      ? c.pending
        ? 'getting terrain heights…'
        : c.noElevation
          ? 'unknown (no signal for terrain heights): flat assumed'
          : '–'
      : `${c.angleDeg > 0 ? '+' : ''}${fmt(c.angleDeg, 1)}° (target ${fmt(Math.abs(c.riseM) * (ru() === 'm' ? 1 : 3.28084), 0)} ${ru() === 'm' ? 'm' : 'ft'} ${c.riseM >= 0 ? 'higher' : 'lower'})`;
  const stages = store.targetStages(state).filter(Boolean);
  return `<div class="facts map-facts">
      <span>Range <b>${fmt(mToRange(c.rangeM, ru()), 0)} ${ru()}</b>${c.angleDeg !== null ? ` line of sight (${fmt(mToRange(c.horizontalM, ru()), 0)} flat)` : ''}</span>
      <span>Direction <b>${fmt(c.bearingDeg, 0)}° ${compassPoint(c.bearingDeg)}</b> (true)</span>
      <span>Angle <b>${angle}</b></span>
    </div>
    <div class="row"><button class="btn primary" data-action="map-use" ${c.pending ? 'disabled' : ''}>Use for this shot</button></div>
    <div class="grid">
      <label>Target name<input data-map-name placeholder="e.g. Saddle buck"></label>
      <label>Stage / spot<input data-map-stage list="map-stages" value="${esc(state.targetStage || '')}"></label>
    </div>
    <datalist id="map-stages">${stages.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
    <button class="btn" data-action="map-save" ${c.pending ? 'disabled' : ''}>Save as target</button>`;
}

async function locateMe(announce = true) {
  try {
    const pos = await getPosition();
    state.map.me = { lat: pos.latitude, lon: pos.longitude };
    state.conditions.latitude = Number(pos.latitude.toFixed(4));
    state.conditions.longitude = Number(pos.longitude.toFixed(4));
    persist();
    if (leafletMap) {
      leafletMap.setView([pos.latitude, pos.longitude], Math.max(leafletMap.getZoom(), 15));
      drawMap();
    }
    if (announce) toast('You are on the map. Now tap the target.');
  } catch (err) {
    if (announce) toast(err.message, true);
  }
}

// ---------- sharing a rifle ----------

const shareOpts = { includeDope: false };
let currentShare = null; // { gun, url }
let incomingGun = null;

function loadScript(src) {
  loadScript.cache = loadScript.cache || {};
  if (!loadScript.cache[src]) {
    loadScript.cache[src] = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = () => {
        delete loadScript.cache[src];
        reject(new Error(`Could not load ${src}.`));
      };
      document.head.appendChild(el);
    });
  }
  return loadScript.cache[src];
}

function viewShareGun(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const dope = gun.loads.reduce((n, l) => n + l.dope.length, 0);
  return `<div class="card">
      <div class="row space"><h2>Share ${esc(store.gunLabel(gun))}</h2><a class="btn small" href="#guns">Rifles</a></div>
      <p class="muted">Sends the rifle, scope, setups and its ${gun.loads.length} load${gun.loads.length === 1 ? '' : 's'}. Not your log, load tests or chronograph sessions.</p>
      <label class="check"><input type="checkbox" data-action="share-dope" ${shareOpts.includeDope ? 'checked' : ''} ${dope ? '' : 'disabled'}> Include DOPE (${dope} entries)</label>
      <div id="share-qr" class="share-qr"><p class="muted">Making the code…</p></div>
      <div class="row">
        <button class="btn primary" data-action="share-link">Send link</button>
        <button class="btn" data-action="share-copy">Copy link</button>
        <button class="btn" data-action="share-file">Send as file</button>
      </div>
      <ul class="hint">
        <li><b>QR code:</b> your friend points their phone camera at it and opens the link, then taps Add.</li>
        <li><b>Link:</b> send it by text or email. The rifle data is inside the link itself; nothing goes through a server.</li>
        <li><b>File:</b> they open the app, Settings → Restore from file → Merge. Best for an iPhone with the app on the home screen.</li>
        <li>Their DOPE won't match yours unless the rifles are the same: it's a starting point.</li>
      </ul>
    </div>`;
}

async function renderShareCode(gunId) {
  const gun = store.findGun(state, gunId);
  const box = document.getElementById('share-qr');
  if (!gun || !box) return;
  try {
    const code = await encodeGun(gun, shareOpts);
    const url = shareUrl(location.origin + location.pathname, code);
    currentShare = { gun, url };
    if (url.length > QR_MAX) {
      box.innerHTML = `<p class="warn">Too much for a QR code (${url.length} characters)${shareOpts.includeDope ? ': leave out the DOPE, or' : ':'} send it as a link or file.</p>`;
      return;
    }
    await loadScript('vendor/qrcode.js');
    const qr = globalThis.qrcode(0, 'L');
    qr.addData(url, 'Byte');
    qr.make();
    box.innerHTML = `${qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true, alt: 'QR code for the shared rifle' })}
      ${url.length > QR_COMFORTABLE ? '<p class="hint">A big code: hold steady and close. Leaving out the DOPE makes it easier to scan.</p>' : ''}`;
  } catch (e) {
    box.innerHTML = `<p class="bad">${esc(e.message)}</p>`;
  }
}

async function renderIncoming(code) {
  const box = document.getElementById('incoming');
  if (!box) return;
  try {
    incomingGun = await decodeGun(code);
  } catch (e) {
    incomingGun = null;
    box.innerHTML = `<h2>Shared rifle</h2><p class="bad">${esc(e.message)}</p><a class="btn" href="#guns">Rifles</a>`;
    return;
  }
  const g = incomingGun;
  const mine = store.findGun(state, g.id);
  const dope = g.loads.reduce((n, l) => n + (l.dope?.length || 0), 0);
  box.innerHTML = `<h2>Shared rifle</h2>
    <p><b>${esc(store.gunLabel(g))}</b>${g.caliber ? ` · ${esc(g.caliber)}` : ''}${g.optic?.name ? ` · ${esc(g.optic.name)}` : ''}</p>
    <ul class="log-list">${g.loads.map((l) => `<li>${esc(store.loadLabel(l))} <span class="muted small">${esc(l.dragModel || '')} ${esc(l.bc ?? '')} · ${esc(l.muzzleVelocity ?? '')} fps · ${l.dope?.length || 0} DOPE</span></li>`).join('')}</ul>
    <p class="hint">${
      mine
        ? "You already have this rifle: adding keeps yours as it is and adds only the loads and DOPE you don't have."
        : `Adds a rifle with ${g.loads.length} load${g.loads.length === 1 ? '' : 's'}${dope ? ` and ${dope} DOPE ${dope === 1 ? 'entry' : 'entries'}` : ''}. Check the sight height, zero and muzzle velocity against your own rifle before you trust it.`
    }</p>
    <div class="row"><button class="btn primary" data-action="share-add">Add to my rifles</button><a class="btn" href="#guns">Cancel</a></div>`;
}

// ---------- rifle log ----------

const LOG_TYPES = [
  ['rounds', 'Range session'],
  ['cold', 'Cold-bore shot'],
  ['clean', 'Cleaned'],
  ['zero', 'Zero check / change'],
  ['note', 'Note'],
];

function viewLog(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const total = store.roundCount(gun);
  const since = store.roundsSinceClean(gun);
  const life = num(gun.barrelLife);
  const pct = life > 0 ? Math.min(100, (total / life) * 100) : null;
  const today = new Date().toISOString().slice(0, 10);
  const entries = [...gun.log].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const label = Object.fromEntries(LOG_TYPES);
  return `
    <div class="card">
      <div class="row space"><h2>${esc(store.gunLabel(gun))} log</h2><a class="btn small" href="#guns">Rifles</a></div>
      <div class="stats">
        <div><b>${total}</b><small>rounds fired</small></div>
        <div><b>${since === null ? '–' : since}</b><small>since cleaning</small></div>
        <div><b>${pct === null ? '–' : `${fmt(pct, 0)}%`}</b><small>${life > 0 ? `of ${life} barrel life` : 'set barrel life on the rifle'}</small></div>
      </div>
      ${pct !== null ? `<div class="gauge"><span style="width:${pct}%"></span></div>` : ''}
    </div>
    <form class="card" data-form="log" data-gun="${gun.id}">
      <h2>Add entry</h2>
      <div class="grid">
        <label>Date<input name="date" type="date" value="${today}"></label>
        <label>Type<select name="type">${LOG_TYPES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
        <label>Rounds fired<input name="rounds" inputmode="decimal" placeholder="0"></label>
        ${
          gun.loads.length
            ? `<label>Load fired<select name="loadId"><option value="">—</option>${gun.loads
                .map(
                  (l) =>
                    `<option value="${l.id}" ${l.id === state.selection.loadId ? 'selected' : ''}>${esc(store.loadLabel(l))}${l.ammo.onHand !== '' ? ` (${esc(l.ammo.onHand)} left)` : ''}</option>`,
                )
                .join('')}</select><small class="muted">Rounds come off its ammo count</small></label>`
            : ''
        }
      </div>
      <label class="full">Note<input name="text" placeholder="e.g. cold bore 0.1 MIL high, new load workup, 40 rds"></label>
      <button class="btn primary" type="submit">Add</button>
    </form>
    <div class="card">
      <h2>History</h2>
      ${
        entries.length
          ? `<ul class="log-list">${entries
              .map(
                (
                  e,
                ) => `<li><div><b>${esc(label[e.type] || e.type)}</b>${Number(e.rounds) ? ` · ${esc(e.rounds)} rds` : ''}<div class="muted small">${esc(e.date)}${e.text ? ` · ${esc(e.text)}` : ''}</div></div>
                <button class="btn small danger" data-action="delete-log" data-gun="${gun.id}" data-entry="${e.id}">✕</button></li>`,
              )
              .join('')}</ul>`
          : '<p class="muted">No entries yet.</p>'
      }
    </div>`;
}

// ---------- ammo inventory ----------

function viewAmmo(gunId, loadId) {
  const gun = store.findGun(state, gunId);
  const load = gun?.loads.find((l) => l.id === loadId);
  if (!load) return '<div class="card">Load not found.</div>';
  const a = load.ammo;
  const byLot = store.chronoByLot(load);
  const today = new Date().toISOString().slice(0, 10);
  const lots = [...a.lots].sort((x, y) => String(y.date).localeCompare(String(x.date)));
  return `
    <div class="card">
      <div class="row space"><h2>Ammo</h2><a class="btn small" href="#guns">Rifles</a></div>
      <p class="muted">${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(load))}</p>
      <div class="stats">
        <div><b class="${store.ammoLow(load) ? 'warn-text' : ''}">${a.onHand === '' ? '–' : esc(a.onHand)}</b><small>rounds on hand</small></div>
        <div><b>${a.lots.length}</b><small>lot${a.lots.length === 1 ? '' : 's'}</small></div>
      </div>
      ${store.ammoLow(load) ? `<p class="warn-text"><b>Running low</b> (warning at ${esc(a.lowWarn)}).</p>` : ''}
      <form data-form="ammo-count" data-gun="${gun.id}" data-load="${load.id}">
        <div class="grid">
          <label>Rounds on hand<input name="onHand" inputmode="decimal" value="${esc(a.onHand)}" placeholder="e.g. 140"></label>
          <label>Warn at or below<input name="lowWarn" inputmode="decimal" value="${esc(a.lowWarn)}" placeholder="e.g. 40"></label>
        </div>
        <button class="btn small" type="submit">Save count</button>
      </form>
      <p class="hint">Rounds logged against this load (rifle log or range session) come off the count.</p>
    </div>
    <form class="card" data-form="ammo-lot" data-gun="${gun.id}" data-load="${load.id}">
      <h2>Add ammo</h2>
      <div class="grid">
        <label>Lot number<input name="lot" placeholder="from the box"></label>
        <label>Rounds<input name="count" inputmode="decimal" placeholder="20"></label>
        <label>Date<input name="date" type="date" value="${today}"></label>
        <label>Notes<input name="notes" placeholder="e.g. bought at …, handloaded"></label>
      </div>
      <button class="btn primary" type="submit">Add to count</button>
    </form>
    <div class="card">
      <h2>Lots</h2>
      ${
        lots.length
          ? `<ul class="log-list">${lots
              .map((x) => {
                const c = byLot.find((y) => y.lot === x.lot);
                return `<li><div><b>${esc(x.lot || 'No lot number')}</b> · ${esc(x.count)} rds
                  <div class="muted small">${esc(x.date || '')}${x.notes ? ` · ${esc(x.notes)}` : ''}${c ? ` · chrono ${fmt(c.avg, 0)} fps, SD ${fmt(c.sd, 1)} (${c.shots} shots)` : ''}</div></div>
                  <button class="btn small danger" data-action="ammo-lot-delete" data-gun="${gun.id}" data-load="${load.id}" data-lot="${x.id}">✕</button></li>`;
              })
              .join('')}</ul>`
          : '<p class="muted">No lots yet.</p>'
      }
      ${
        byLot.length > 1
          ? `<p class="hint">Lots differ by ${fmt(Math.max(...byLot.map((x) => x.avg)) - Math.min(...byLot.map((x) => x.avg)), 0)} fps on the chronograph. A new lot that differs by more than about 15 fps is worth a new MV (Chrono → Use as MV).</p>`
          : '<p class="hint">Enter the lot on chronograph sessions to compare lots here.</p>'
      }
    </div>`;
}

// ---------- chronograph ----------

let chronoDraft = null; // { velocities (fps), unit, source }

function viewChrono(gunId, loadId) {
  const gun = store.findGun(state, gunId);
  const load = gun?.loads.find((l) => l.id === loadId);
  if (!load) return '<div class="card">Load not found.</div>';
  state.selection = { gunId, loadId };
  const today = new Date().toISOString().slice(0, 10);
  const sessions = [...load.chrono].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const ts = tempSensitivity(load.chrono);
  const t = num(state.conditions.tempF);
  return `
    <div class="card">
      <div class="row space"><h2>Chronograph</h2><a class="btn small" href="#guns">Rifles</a></div>
      <p class="muted">${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(load))} · MV now ${esc(load.muzzleVelocity)} fps${load.mvTempF !== '' ? ` at ${esc(load.mvTempF)} °F` : ''}</p>
    </div>
    <form class="card" data-form="chrono" data-gun="${gun.id}" data-load="${load.id}">
      <h2>Add a session</h2>
      <label class="btn">Import chronograph file (CSV)<input type="file" accept=".csv,.txt,text/csv,text/plain" data-action="chrono-file" hidden></label>
      <p class="hint">Garmin Xero, LabRadar and most others export CSV. Or type / paste the speeds, one per line:</p>
      <textarea name="paste" rows="4" data-chrono-paste placeholder="2701&#10;2695&#10;2704"></textarea>
      <div class="grid">
        <label>Units<select name="unit" data-chrono-unit><option value="fps">fps</option><option value="m/s">m/s</option></select></label>
        <label>Temperature (°F)<input name="tempF" inputmode="decimal" value="${esc(Number.isFinite(t) ? fmtIn(t, 0) : '')}"></label>
        <label>Date<input name="date" type="date" value="${today}"></label>
        <label>Ammo lot<input name="lot" list="lots-${load.id}" placeholder="optional"><datalist id="lots-${load.id}">${load.ammo.lots.map((x) => `<option value="${esc(x.lot)}">`).join('')}</datalist></label>
        <label>Notes<input name="notes" placeholder="e.g. 25 in barrel"></label>
      </div>
      <div id="chrono-preview">${chronoPreview()}</div>
      <button class="btn primary" type="submit">Save session</button>
    </form>
    ${
      ts
        ? `<div class="card"><h2>Temperature sensitivity</h2>
            <p>From ${ts.sessions} sessions: <b>${fmt(ts.fpsPerF, 2)} fps per °F</b> (${fmt(ts.fpsPerF * 10, 0)} fps per 10 °F).</p>
            <button class="btn" data-action="chrono-use-ts" data-gun="${gun.id}" data-load="${load.id}">Use for this load</button>
            <p class="hint">The calculator then adjusts muzzle velocity for the day's temperature. Powder temperature follows air temperature only roughly: keep ammo out of the sun.</p></div>`
        : load.chrono.length
          ? '<p class="hint card">Save sessions on days at least 15 °F apart to work out temperature sensitivity.</p>'
          : ''
    }
    <div class="card">
      <h2>Sessions</h2>
      ${
        sessions.length
          ? `<ul class="log-list">${sessions
              .map(
                (x) => `<li><div><b>${fmt(x.avg, 0)} fps</b> · SD ${fmt(x.sd, 1)} · ES ${fmt(x.es, 0)} · ${x.n} shots
                  <div class="muted small">${esc(x.date)}${Number.isFinite(x.tempF) ? ` · ${fmt(x.tempF, 0)} °F` : ''}${x.lot ? ` · lot ${esc(x.lot)}` : ''}${x.notes ? ` · ${esc(x.notes)}` : ''}</div></div>
                  <div class="row tight">
                    <button class="btn small" data-action="chrono-use" data-gun="${gun.id}" data-load="${load.id}" data-session="${x.id}">Use as MV</button>
                    <button class="btn small danger" data-action="chrono-delete" data-gun="${gun.id}" data-load="${load.id}" data-session="${x.id}">✕</button>
                  </div></li>`,
              )
              .join('')}</ul>`
          : '<p class="muted">No sessions yet.</p>'
      }
    </div>`;
}

function chronoPreview() {
  if (!chronoDraft?.velocities.length) return '<p class="hint">Speeds will be summarised here.</p>';
  const st = chronoStats(chronoDraft.velocities);
  return `<div class="stats">
      <div><b>${fmt(st.avg, 0)}</b><small>avg fps</small></div>
      <div><b>${fmt(st.sd, 1)}</b><small>SD</small></div>
      <div><b>${fmt(st.es, 0)}</b><small>ES</small></div>
      <div><b>${st.n}</b><small>shots</small></div>
    </div><p class="hint">Read ${st.n} speeds (${esc(chronoDraft.source)}${chronoDraft.unit === 'm/s' ? ', converted from m/s' : ''}).</p>`;
}

function updateChronoDraft(text, unitOverride) {
  const parsed = parseChrono(text);
  const unitSel = document.querySelector('[data-chrono-unit]');
  const unit = unitOverride || parsed.unit || guessUnit(parsed.velocities);
  if (unitSel && !unitOverride) unitSel.value = unit;
  chronoDraft = {
    raw: text,
    unit,
    source: parsed.source,
    velocities: parsed.velocities.map((v) => (unit === 'm/s' ? v / 0.3048 : v)),
  };
  const pv = document.getElementById('chrono-preview');
  if (pv) pv.innerHTML = chronoPreview();
}

// ---------- DOPE ----------

function viewDope(gunId, loadId) {
  if (gunId && loadId) state.selection = { gunId, loadId };
  ensureSelection();
  const { gun, load } = selected();
  if (!gun || !load) return noProfiles();
  const o = gun.optic;
  const tu = o.turretUnits;
  const p = pendingDope || {};
  const entries = [...load.dope].sort((a, b) => a.rangeM - b.rangeM);
  const rows = entries
    .map((d) => {
      const c = d.conditions || {};
      const vel = dopeVelocity(gun, load, d);
      // MV is best trued at mid range, BC far out where the bullet has slowed.
      const farOut = vel !== null && vel < 1600;
      const delta = Number.isFinite(num(d.calcElev)) && Number.isFinite(num(d.elev)) ? num(d.elev) - num(d.calcElev) : NaN;
      return `<li class="dope-entry">
        <div class="dope-main">
          <span class="dope-range">${fmt(mToRange(d.rangeM, ru()), 0)} ${ru()}</span>
          <span><b>${esc(d.elev)}</b> ${esc(d.units)}${d.wind ? ` · wind ${esc(d.wind)}` : ''}</span>
        </div>
        ${store.dopeFromOtherScope(gun, d) ? `<div class="small warn-text">Shot with ${esc(d.scope)}, not the scope on now: not used for truing or the Shoot tab.</div>` : ''}
        <div class="muted small">Calculated ${esc(d.calcElev ?? '–')}${Number.isFinite(delta) ? ` (you were ${delta >= 0 ? '+' : ''}${fmt(delta, 2)})` : ''}
          · ${Number.isFinite(num(c.tempF)) ? `${fmt(showTemp(c.tempF), 0)}${tempLabel()}` : ''}${c.densityAltitudeFt !== undefined ? ` · DA ${Math.round(c.densityAltitudeFt)} ft` : ''} · ${esc(d.date || '')}</div>
        ${d.notes ? `<div class="small">${esc(d.notes)}</div>` : ''}
        <div class="row tight">
          <button class="btn small${vel !== null && !farOut ? ' primary' : ''}" data-action="true-mv" data-dope="${d.id}">True MV</button>
          <button class="btn small${farOut ? ' primary' : ''}" data-action="true-bc" data-dope="${d.id}">True BC</button>
          ${vel !== null ? `<span class="muted small">${fmt(vel, 0)} fps there</span>` : ''}
          <button class="btn small danger" data-action="delete-dope" data-dope="${d.id}">Delete</button>
        </div></li>`;
    })
    .join('');
  const today = new Date().toISOString().slice(0, 10);
  return `${backupBanner()}
    <div class="card">
      <label class="full">Rifle · load ${profileSelect()}</label>
      <p class="muted">DOPE is saved for this rifle and this load only. Record what you actually dialed to hit, with the day's conditions.</p>
    </div>
    <form class="card" data-form="dope">
      <h2>Add DOPE</h2>
      <div class="grid">
        <label>Range (${ru()})<input name="range" inputmode="decimal" required value="${esc(p.range ?? '')}"></label>
        <label>Elevation dialed (${tu})<input name="elev" inputmode="decimal" required value="${esc(p.elev ?? '')}"></label>
        <label>Windage used<input name="wind" value="${esc(p.wind ?? '')}" placeholder="e.g. L 0.4"></label>
        <label>Date<input name="date" type="date" value="${esc(p.date ?? today)}"></label>
      </div>
      <label class="full">Notes<input name="notes" value="${esc(p.notes ?? '')}" placeholder="e.g. first-round hit, 5 shots"></label>
      <p class="hint">Saved with today's conditions from the Shoot tab (${safeAir()}).</p>
      <button class="btn primary" type="submit">Save entry</button>
    </form>
    <div class="card">
      <div class="row space"><h2>Saved DOPE</h2>${entries.length ? '<button class="btn small" data-action="dope-csv">Export CSV</button>' : ''}</div>
      ${
        entries.length
          ? `<ul class="dope-list">${rows}</ul>
             <p class="hint">Truing changes this load so the calculator matches what you really dialed. Use entries you have confirmed with several hits, in this order:</p>
             <ol class="hint">
               <li><b>True MV</b> with an entry at mid range, where the bullet is still fast (roughly 400–600 yd; highlighted).</li>
               <li><b>True BC</b> with an entry far out, where the bullet is under about 1600 fps (highlighted).</li>
             </ol>
             <p class="hint">If your scope's turret doesn't move what it says, set its tracking on the rifle (tall-target test) first: otherwise truing hides a scope error in the bullet data.</p>`
          : '<p class="muted">Nothing saved yet.</p>'
      }
    </div>
    ${fitCard(gun, load)}
    ${truingHistory(load)}`;
}

/** The bullet's velocity at a DOPE entry, in that day's conditions, or null. */
function dopeVelocity(gun, load, d) {
  try {
    return solve(gun, load, dopeEnv(d), { windMph: 0, spinDrift: false }, [d.rangeM]).rows[0]?.velocityFps ?? null;
  } catch {
    return null;
  }
}

function dopeEnv(d) {
  const c = d.conditions || {};
  return {
    tempF: Number.isFinite(num(c.tempF)) ? num(c.tempF) : 59,
    pressureInHg: num(c.pressureInHg) > 0 ? num(c.pressureInHg) : 29.92,
    humidity: num(c.humidity) || 0,
  };
}

const TRUING_KIND = { mv: ['muzzle velocity', 'muzzleVelocity', ' fps'], bc: ['BC', 'bc', ''] };

// ---------- truing from several DOPE entries ----------

let fitState = { loadId: null, exclude: new Set(), result: null };

/** The angle that really hit, for a DOPE entry (tracking and setup undone). */
function dopeElevRad(gun, d) {
  return toRad(d.units, num(d.elev) * trackingOf(gun)) + (d.setup ? Math.atan2(Number(d.setup.upIn) || 0, 3600) : 0);
}

function fitEntries(gun, load) {
  return [...load.dope].filter((d) => d.rangeM > 0 && Number.isFinite(num(d.elev)) && !store.dopeFromOtherScope(gun, d)).sort((a, b) => a.rangeM - b.rangeM);
}

function fitCard(gun, load) {
  if (fitState.loadId !== load.id) fitState = { loadId: load.id, exclude: new Set(), result: null };
  const entries = fitEntries(gun, load);
  if (entries.length < 2) return '';
  const tu = gun.optic.turretUnits;
  const d = tu === 'MIL' ? 2 : 2;
  const r = fitState.result;
  const used = entries.filter((x) => !fitState.exclude.has(x.id));
  let table = '';
  if (r) {
    const idx = new Map(r.ids.map((id, i) => [id, i]));
    const thr = Math.max(2.5 * r.rmsAfter, tu === 'MIL' ? 0.0002 : 0.00023); // ~0.2 MIL floor
    table = `<table class="dope-table"><thead><tr><th>${ru()}</th><th>Hit</th><th>Before</th><th>After</th></tr></thead><tbody>${entries
      .map((x) => {
        const i = idx.get(x.id);
        if (i === undefined) return `<tr class="muted"><td>${fmt(mToRange(x.rangeM, ru()), 0)}</td><td>${esc(x.elev)}</td><td colspan="2">left out</td></tr>`;
        const off = Math.abs(r.after[i]) > thr;
        const v = (rad) => `${rad > 0 ? '+' : ''}${fmt(radTo(tu, rad), d)}`;
        return `<tr class="${off ? 'sub' : ''}"><td>${fmt(mToRange(x.rangeM, ru()), 0)}</td><td>${esc(x.elev)}</td><td>${v(r.before[i])}</td><td><b>${v(r.after[i])}</b>${off ? ' ⚠' : ''}</td></tr>`;
      })
      .join('')}</tbody></table>
      <p class="hint">Before / After: how far the calculator is from what hit, in ${tu} (+ = calculator says dial more). ⚠ marks an entry still off by much more than the rest: probably a misread, a bad shot or a wrong range. Untick it and work it out again.</p>`;
  }
  const change = r
    ? `<p>${r.mode === 'both' ? 'Best fit' : 'Best fit (muzzle velocity only: the entries are too close together to separate BC)'}: <b>MV ${Math.round(r.mv)} fps</b> (now ${esc(load.muzzleVelocity)})${r.mode === 'both' ? `, <b>BC ${r.bc.toFixed(3)}</b> (now ${esc(load.bc)})` : ''}. Average miss ${fmt(radTo(tu, r.rmsBefore), 2)} → <b>${fmt(radTo(tu, r.rmsAfter), 2)} ${tu}</b>.</p>
       ${
         r.atLimit
           ? '<p class="warn-text">The fit ran into its limit (MV ±25%, BC ±35%): the entries don\'t agree with this load. Check sight height, zero, the scope\'s click value and the entries before using it.</p>'
           : Math.abs(r.mv / num(load.muzzleVelocity) - 1) > 0.05 || (r.mode === 'both' && Math.abs(r.bc / num(load.bc) - 1) > 0.1)
             ? '<p class="warn-text">That is a big change (over 5% MV or 10% BC): double-check the entries first.</p>'
             : ''
       }
       <button class="btn primary" data-action="fit-apply">Use these</button>`
    : '';
  return `<div class="card" id="fit">
    <h2>True from all entries</h2>
    <p class="hint">Fits muzzle velocity and BC together to every confirmed entry you tick, instead of one at a time. Entries far apart (say 300 and 800 ${ru()}) separate the two best. Only entries shot with the scope on now are used.</p>
    <ul class="fit-list">${entries
      .map(
        (x) =>
          `<li><label class="check"><input type="checkbox" data-fit-entry="${x.id}" ${fitState.exclude.has(x.id) ? '' : 'checked'}> ${fmt(mToRange(x.rangeM, ru()), 0)} ${ru()} · ${esc(x.elev)} ${esc(x.units)} <span class="muted small">${esc(x.date || '')}</span></label></li>`,
      )
      .join('')}</ul>
    <button class="btn" data-action="fit-run" ${used.length ? '' : 'disabled'}>Work it out (${used.length} entr${used.length === 1 ? 'y' : 'ies'})</button>
    ${table}
    ${change}
  </div>`;
}

function runFit() {
  const { gun, load } = selected();
  const used = fitEntries(gun, load).filter((x) => !fitState.exclude.has(x.id));
  const points = used.map((x) => ({
    rangeM: x.rangeM,
    elevRad: dopeElevRad(gun, x),
    env: dopeEnv(x),
    shot: { lookAngleDeg: 0, windMph: 0, spinDrift: false },
  }));
  const r = fitMvBc(gun, load, points);
  if (!r) {
    toast('No muzzle velocity and BC within range fit those entries. Check sight height, zero and the entries.', true);
    fitState.result = null;
  } else fitState.result = { ...r, ids: used.map((x) => x.id) };
  rerender();
}

function applyFit() {
  const { load } = selected();
  const r = fitState.result;
  if (!r) return;
  const mv = Math.round(r.mv);
  const bc = Number(r.bc.toFixed(3));
  const parts = [];
  if (mv !== Number(load.muzzleVelocity)) parts.push(['mv', Number(load.muzzleVelocity), mv]);
  if (r.mode === 'both' && bc !== Number(load.bc)) parts.push(['bc', Number(load.bc), bc]);
  if (!parts.length) return toast('The load already matches.');
  const text = parts.map(([k, f, t]) => `${TRUING_KIND[k][0]} ${f} → ${t}`).join(', ');
  if (!confirm(`Change ${store.loadLabel(load)}: ${text}?`)) return;
  store.snapshot(state, `Before truing ${store.loadLabel(load)} from ${r.ids.length} entries`);
  const group = store.newId();
  const date = new Date().toISOString().slice(0, 10);
  for (const [kind, from, to] of parts) {
    load[TRUING_KIND[kind][1]] = to;
    load.truing = [...(load.truing || []), { id: store.newId(), date, kind, from, to, group, fitN: r.ids.length }];
  }
  fitState.result = null;
  persist();
  toast(`Set ${text}.`);
  rerender();
}

function truingHistory(load) {
  const list = load.truing || [];
  if (!list.length) return '';
  const last = list[list.length - 1];
  const [, lastKey] = TRUING_KIND[last.kind] || [];
  const undoable = lastKey && Number(load[lastKey]) === Number(last.to);
  return `<div class="card">
    <h2>Truing history</h2>
    <ul class="log-list">${[...list]
      .reverse()
      .map((t) => {
        const [label, , unit] = TRUING_KIND[t.kind] || [t.kind, '', ''];
        return `<li><span>${esc(t.date)}</span><span>${esc(label[0].toUpperCase() + label.slice(1))} ${esc(t.from)}${unit} → <b>${esc(t.to)}${unit}</b> <span class="muted">${t.fitN ? `(fit to ${esc(t.fitN)} entries)` : `(${esc(t.elev)} ${esc(t.units)} at ${fmt(mToRange(t.rangeM, ru()), 0)} ${ru()})`}</span></span></li>`;
      })
      .join('')}</ul>
    ${undoable ? `<button class="btn small" data-action="undo-truing">Undo the last change (${esc(TRUING_KIND[last.kind][0])} back to ${esc(last.from)})</button>` : ''}
  </div>`;
}

function conditionsSnapshot() {
  const env = envFromConditions();
  const snap = { tempF: env.tempF, pressureInHg: env.pressureInHg, humidity: env.humidity };
  if (Number.isFinite(env.tempF) && env.pressureInHg > 0) snap.densityAltitudeFt = airProperties(env).densityAltitudeFt;
  if (Number.isFinite(env.latitude)) snap.latitude = env.latitude;
  return snap;
}

// ---------- settings ----------

function viewSettings() {
  const s = S();
  const opt = (name, value, options) =>
    `<select data-setting="${name}">${options.map(([v, t]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `
    <div class="card">
      <h2>Units</h2>
      <div class="grid">
        <label>Range${opt('rangeUnit', s.rangeUnit, [
          ['yd', 'Yards'],
          ['m', 'Meters'],
        ])}</label>
        <label>Temperature${opt('tempUnit', s.tempUnit, [
          ['F', '°F'],
          ['C', '°C'],
        ])}</label>
        <label>Pressure${opt('pressureUnit', s.pressureUnit, [
          ['inHg', 'inHg'],
          ['hPa', 'hPa / mbar'],
        ])}</label>
        <label>Wind${opt('windUnit', s.windUnit, [
          ['mph', 'mph'],
          ['m/s', 'm/s'],
        ])}</label>
      </div>
      <label class="full">Wind bracket speeds (${s.windUnit})<input data-setting-text="windBrackets" value="${esc(s.windBrackets)}" placeholder="5, 10, 15"><small class="muted">Up to 5 speeds, shown under the solution and as columns on the range card and small DOPE cards.</small></label>
      <label class="check"><input type="checkbox" data-setting="night" ${s.night ? 'checked' : ''}> Night mode (red display)</label>
    </div>
    <div class="card">
      <h2>Legal shooting light</h2>
      <div class="grid">
        <label>Minutes before sunrise<input inputmode="numeric" data-setting-text="legalBeforeMin" value="${esc(s.legalBeforeMin)}"></label>
        <label>Minutes after sunset<input inputmode="numeric" data-setting-text="legalAfterMin" value="${esc(s.legalAfterMin)}"></label>
      </div>
      <p class="hint">Most states use 30 and 30, but some differ by season, species or zone. Set your state's rule; the Shoot tab shows today's times.</p>
    </div>
    ${backupCard()}
    ${restoreCard()}
    <div class="card">
      <h2>About</h2>
      <p class="muted">Point-mass solver with standard G1/G7 drag tables, spin drift (Litz), Coriolis, and air density from temperature, station pressure and humidity. Weather from Open-Meteo.</p>
      <p class="muted">A calculator is a starting point. Confirm your DOPE on paper or steel before relying on it, and always know your target and what is beyond it.</p>
      <button class="btn danger" data-action="wipe">Delete all data</button>
    </div>`;
}

function backupCard() {
  const m = state.meta;
  const unbacked = store.hasUnbackedChanges(state);
  const canShare = !!navigator.canShare;
  const status = [
    state.guns.length ? `On this phone: ${esc(store.countsText(state.guns))}.` : 'Nothing saved yet.',
    m.lastBackupAt
      ? `Last backup ${esc(new Date(m.lastBackupAt).toLocaleString())}${unbacked ? ', with changes since' : ', up to date'}.`
      : state.guns.length
        ? '<b>Never backed up.</b>'
        : '',
    storagePersisted === true
      ? 'Storage is protected: Chrome will not clear it to free space.'
      : storagePersisted === false
        ? 'Storage is not protected yet: install the app to the home screen (Chrome usually protects installed apps).'
        : '',
    offlineReady ? 'Works offline: the app is saved on this phone.' : '',
  ].filter(Boolean);
  const imp = pendingImport
    ? `<div class="import-box">
        <p><b>${esc(pendingImport.name)}</b>: ${esc(store.countsText(pendingImport.data.guns))}${pendingImport.data.exportedAtShown ? `, saved ${esc(pendingImport.data.exportedAtShown)}` : ''}.</p>
        <div class="row tight">
          <button class="btn primary small" data-action="import-merge">Merge</button>
          <button class="btn small danger" data-action="import-replace">Replace all</button>
          <button class="btn small" data-action="import-cancel">Cancel</button>
        </div>
        <p class="hint">Merge adds the rifles, loads and DOPE entries the phone does not have, and keeps everything already here. Replace makes the phone match the backup exactly (a restore point of the current data is kept).</p>
      </div>`
    : '';
  return `<div class="card" id="backup">
      <h2>Backup</h2>
      <p class="muted small">${status.join('<br>')}</p>
      <div class="row">
        <button class="btn primary" data-action="share-backup" ${state.guns.length ? '' : 'disabled'}>${canShare ? 'Back up (share)' : 'Back up'}</button>
        ${canShare ? `<button class="btn" data-action="export" ${state.guns.length ? '' : 'disabled'}>Save file</button>` : ''}
        <label class="btn">Restore from file<input type="file" accept="application/json,.json,text/plain" data-action="import" hidden></label>
      </div>
      ${imp}
      <p class="hint">${canShare ? "<b>Back up (share)</b> opens Android's share menu: pick Google Drive, Gmail or another app to keep a copy off the phone. <b>Save file</b> puts it in Downloads." : 'Saves a backup file to Downloads. Copy it somewhere off the phone (Google Drive, email, a computer).'} To move to a new phone, install the app there and use <b>Restore from file</b>.</p>
      <div class="row"><button class="btn small" data-action="all-dope-csv" ${store.counts(state.guns).dope ? '' : 'disabled'}>Export all DOPE as CSV</button></div>
    </div>`;
}

function restoreCard() {
  const snaps = store.snapshots();
  if (!snaps.length) return '';
  return `<div class="card">
    <h2>Restore points</h2>
    <p class="muted small">Kept automatically on this phone: one a day while you make changes, and one before every delete, restore or muzzle velocity change. They protect against mistakes, not a lost phone: that is what backups are for.</p>
    <ul class="snap-list">${snaps
      .map(
        (x) => `<li><div><b>${esc(new Date(x.at).toLocaleString())}</b><div class="muted small">${esc(x.reason)} · ${esc(store.countsText(x.guns))}</div></div>
        <button class="btn small" data-action="restore-snapshot" data-snap="${esc(x.id)}">Restore</button></li>`,
      )
      .join('')}</ul>
  </div>`;
}

async function shareBackup() {
  const name = store.backupFileName();
  const text = store.exportJson(state);
  const file = typeof File === 'function' ? new File([text], name, { type: 'application/json' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Ballistic App backup', text: `Ballistic App backup: ${store.countsText(state.guns)}` });
      store.markBackedUp(state);
      persist();
      toast('Backup shared.');
      rerender();
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return; // closed the share menu
      // Some targets refuse files: fall back to a download.
    }
  }
  saveBackupFile();
}

function saveBackupFile() {
  download(store.backupFileName(), store.exportJson(state), 'application/json');
  store.markBackedUp(state);
  persist();
  toast('Backup saved to Downloads.');
  rerender();
}

// ---------- routing ----------

function route() {
  const hash = location.hash.replace(/^#/, '') || 'shoot';
  const [name, a, b] = hash.split('/');
  let html;
  let tab = name;
  switch (name) {
    case 'card':
      html = viewCard();
      break;
    case 'minicard':
      html = viewMiniCard();
      tab = 'card';
      break;
    case 'guns':
      html = viewGuns();
      break;
    case 'gun':
      html = viewGunForm(a || 'new');
      tab = 'guns';
      break;
    case 'load':
      html = viewLoadForm(a, b || 'new');
      tab = 'guns';
      break;
    case 'dope':
      html = viewDope(a, b);
      break;
    case 'log':
      html = viewLog(a);
      tab = 'guns';
      break;
    case 'timer':
      html = viewTimer();
      tab = 'shoot';
      break;
    case 'stagecard':
      html = viewStageCard();
      tab = 'shoot';
      break;
    case 'shots':
      html = viewShots(a);
      tab = 'shoot';
      break;
    case 'ammo':
      html = viewAmmo(a, b);
      tab = 'guns';
      break;
    case 'chrono':
      if (name !== route.last) chronoDraft = null;
      html = viewChrono(a, b);
      tab = 'guns';
      break;
    case 'settings':
      html = viewSettings();
      break;
    case 'dev':
      html = b ? viewDevTest(a, b) : viewDevList(a);
      tab = 'guns';
      break;
    case 'map':
      html = viewMap();
      tab = 'shoot';
      break;
    case 'sharegun':
      html = viewShareGun(a);
      tab = 'guns';
      break;
    case 'share':
      html = '<div class="card" id="incoming"><p class="muted">Reading the shared rifle…</p></div>';
      tab = 'guns';
      break;
    default:
      tab = 'shoot';
      // A link such as #shoot/600 opens at that range (for a home-screen or
      // assistant shortcut).
      if (name === 'shoot' && Number(a) > 0) {
        state.shot.rangeM = rangeToM(Number(a), ru());
        state.shot.targetId = null;
        persist();
        history.replaceState(null, '', '#shoot');
      }
      html = viewShoot();
  }
  document.body.classList.toggle('night', !!S().night);
  document.body.classList.toggle('printing-minicard', name === 'minicard' || name === 'stagecard');
  route.last = name;
  app.innerHTML = html;
  if (name === 'sharegun') renderShareCode(a);
  if (name === 'map') initMap();
  if (name === 'share') renderIncoming(hash.slice('share/'.length));
  for (const t of tabs.querySelectorAll('a')) t.classList.toggle('on', t.dataset.tab === tab);
  persist();
}

function rerender() {
  const y = window.scrollY;
  route();
  window.scrollTo(0, y);
}

// ---------- events ----------

app.addEventListener('input', (e) => {
  const el = e.target;
  if (el.hasAttribute('data-dev-paste')) {
    devDraft = { velocities: parseChrono(el.value).velocities.filter((x) => x > 0) };
    document.getElementById('dev-preview').innerHTML = devPreview();
    return;
  }
  if (el.hasAttribute('data-chrono-paste')) {
    updateChronoDraft(el.value);
    return;
  }
  if (el.hasAttribute('data-lib-search')) {
    document.getElementById('lib-results').innerHTML = libResultsHtml(el.value);
    return;
  }
  if (el.dataset.fitEntry) {
    if (el.checked) fitState.exclude.delete(el.dataset.fitEntry);
    else fitState.exclude.add(el.dataset.fitEntry);
    fitState.result = null;
    rerender();
    return;
  }
  if (el.dataset.wez) {
    S().wez = { ...wezSet(), [el.dataset.wez]: el.value.trim() };
    persist();
    const out = document.getElementById('wez-out');
    if (out) out.innerHTML = wezOutHtml();
    return;
  }
  if (el.dataset.spot === 'up' || el.dataset.spot === 'side') {
    spot[el.dataset.spot] = el.value.trim();
    document.getElementById('spot-out').innerHTML = spotOutHtml();
    return;
  }
  if (el.hasAttribute('data-flag-angle')) {
    const n = num(el.value.trim());
    const out = document.getElementById('flag-out');
    if (out) out.textContent = Number.isFinite(n) ? `About ${fmt(flagMph(n), 0)} mph.` : 'Wind ≈ angle ÷ 4 (40° ≈ 10 mph). A flag straight out is 20+ mph.';
    return;
  }
  if (el.hasAttribute('data-zone-mph')) {
    const n = num(el.value.trim());
    state.shot.windZones[Number(el.dataset.zoneMph)].mph = Number.isFinite(n) && n >= 0 ? readWind(n) : 0;
    persist();
    refreshDerived();
    return;
  }
  if (el.dataset.minicard && el.tagName === 'INPUT') {
    S().minicard = { ...S().minicard, [el.dataset.minicard]: el.value.trim() };
    persist();
    const sheet = document.getElementById('minicard-sheet');
    if (sheet) sheet.innerHTML = miniCards();
    return;
  }
  const bind = el.dataset.bind;
  if (!bind) return;
  const v = el.type === 'checkbox' ? el.checked : el.value.trim();
  const n = num(v);
  const c = state.conditions;
  const sh = state.shot;
  switch (bind) {
    case 'cond.temp':
      c.tempF = Number.isFinite(n) ? readTemp(n) : '';
      c.source = 'manual';
      break;
    case 'cond.pressure':
      c.pressureInHg = Number.isFinite(n) ? readPress(n) : '';
      c.source = 'manual';
      break;
    case 'cond.humidity':
      c.humidity = Number.isFinite(n) ? n : '';
      break;
    case 'cond.latitude':
      c.latitude = Number.isFinite(n) ? n : '';
      break;
    case 'shot.range':
      sh.rangeM = Number.isFinite(n) ? rangeToM(n, ru()) : '';
      break;
    case 'shot.wind':
      sh.windMph = Number.isFinite(n) ? readWind(n) : 0;
      break;
    case 'shot.windFrom':
      sh.windFromDeg = Number.isFinite(n) ? n : 0;
      break;
    case 'shot.azimuth':
      sh.azimuthDeg = Number.isFinite(n) ? n : null;
      break;
    case 'shot.targetMph':
      sh.targetMph = Number.isFinite(n) && n >= 0 ? n : 0;
      break;
    case 'shot.look':
      sh.lookAngleDeg = Number.isFinite(n) ? n : 0;
      break;
    case 'shot.spinDrift':
      sh.spinDrift = v;
      break;
    case 'shot.aeroJump':
      sh.aeroJump = v;
      break;
    case 'shot.coriolis':
      sh.coriolis = v;
      break;
    case 'card.from':
    case 'card.to':
    case 'card.step':
      S().card = { ...S().card, [bind.split('.')[1]]: v };
      break;
    default:
      return;
  }
  persist();
  refreshDerived();
});

app.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.action === 'select-profile') {
    const [gunId, loadId] = el.value.split('|');
    state.selection = { gunId, loadId };
    pendingDope = null;
    if (location.hash.startsWith('#dope/')) location.hash = `#dope/${gunId}/${loadId}`;
    else rerender();
    return;
  }
  if (el.dataset.action === 'quick-clock') {
    state.shot.windFromDeg = Number(el.value);
    persist();
    refreshDerived();
    return;
  }
  if (el.dataset.action === 'select-scope') {
    const { gun } = selected();
    if (el.value && store.switchScope(gun, el.value)) {
      persist();
      toast(`Now using ${store.scopeName(gun.optic)}: sight height, zero, turrets and tracking switched.`);
    }
    rerender();
    return;
  }
  if (el.dataset.action === 'select-shift') {
    const { gun } = selected();
    gun.activeShift = el.value || null;
    rerender();
    return;
  }
  if (el.dataset.spot === 'units') {
    spot.units = el.value;
    document.getElementById('spot-out').innerHTML = spotOutHtml();
    return;
  }
  if (el.dataset.action === 'share-dope') {
    shareOpts.includeDope = el.checked;
    const m = location.hash.match(/^#sharegun\/(.+)$/);
    if (m) renderShareCode(m[1]);
    return;
  }
  if (el.dataset.action === 'wind-zones') {
    const sh = state.shot;
    sh.windZonesOn = el.checked;
    if (el.checked && !(Array.isArray(sh.windZones) && sh.windZones.length === 3)) {
      sh.windZones = [0, 1, 2].map(() => ({ mph: num(sh.windMph) || 0, fromDeg: num(sh.windFromDeg) || 0 }));
    }
    persist();
    rerender();
    return;
  }
  if (el.hasAttribute('data-zone-from')) {
    state.shot.windZones[Number(el.dataset.zoneFrom)].fromDeg = Number(el.value);
    persist();
    refreshDerived();
    return;
  }
  if (el.dataset.action === 'select-stage') {
    state.targetStage = el.value;
    persist();
    rerender();
    return;
  }
  if (el.dataset.action === 'hold-elev') {
    state.shot.holdElev = el.checked;
    persist();
    refreshDerived();
    return;
  }
  if (el.hasAttribute('data-chrono-unit')) {
    if (chronoDraft) updateChronoDraft(chronoDraft.raw, el.value);
    return;
  }
  if (el.dataset.action === 'dev-file' && el.files?.[0]) {
    const text = await el.files[0].text();
    el.value = '';
    const parsed = parseChrono(text);
    const metric = (parsed.unit || guessUnit(parsed.velocities)) === 'm/s';
    const fps = parsed.velocities.map((x) => (metric ? x / 0.3048 : x));
    devDraft = { velocities: fps };
    const ta = document.querySelector('[data-dev-paste]');
    if (ta) ta.value = fps.map((x) => fmtIn(x, 1)).join('\n');
    document.getElementById('dev-preview').innerHTML = devPreview();
    if (!fps.length) toast('No speeds found in that file.', true);
    return;
  }
  if (el.dataset.action === 'chrono-file' && el.files?.[0]) {
    const text = await el.files[0].text();
    el.value = '';
    const ta = document.querySelector('[data-chrono-paste]');
    updateChronoDraft(text);
    if (ta) ta.value = chronoDraft.velocities.map((v) => fmtIn(chronoDraft.unit === 'm/s' ? v * 0.3048 : v, 1)).join('\n');
    if (!chronoDraft.velocities.length) toast('No speeds found in that file.', true);
    return;
  }
  if (el.dataset.timer) {
    const k = el.dataset.timer;
    if (k === 'stage') {
      state.targetStage = el.value;
      persist();
      rerender();
    } else {
      S().timer = { ...timerSet(), [k]: el.value.trim() };
      persist();
    }
    return;
  }
  if (el.dataset.stagecard) {
    const k = el.dataset.stagecard;
    if (k === 'stage') state.targetStage = el.value;
    else S().stagecard = { ...stageSet(), [k]: el.value.trim() };
    persist();
    const sheet = document.getElementById('minicard-sheet');
    if (sheet) sheet.innerHTML = stageCards();
    return;
  }
  if (el.dataset.minicard) {
    S().minicard = { ...S().minicard, [el.dataset.minicard]: el.value.trim() };
    persist();
    const sheet = document.getElementById('minicard-sheet');
    if (sheet) sheet.innerHTML = miniCards();
    return;
  }
  if (el.dataset.settingText) {
    S()[el.dataset.settingText] = el.value.trim();
    persist();
    return;
  }
  if (el.dataset.setting) {
    const k = el.dataset.setting;
    S()[k] = el.type === 'checkbox' ? el.checked : el.value;
    rerender();
    return;
  }
  if (el.dataset.action === 'kestrel' && el.files?.[0]) {
    const f = el.files[0];
    el.value = '';
    try {
      const k = parseKestrel(await f.text());
      const c = state.conditions;
      if (k.tempF !== undefined) c.tempF = Number(k.tempF.toFixed(1));
      if (k.pressureInHg !== undefined) c.pressureInHg = Number(k.pressureInHg.toFixed(2));
      if (k.humidity !== undefined) c.humidity = Math.round(k.humidity);
      if (k.windMph !== undefined) {
        c.weatherWindMph = Number(k.windMph.toFixed(1));
        c.weatherWindFromDeg = k.windFromDeg !== undefined ? Math.round(k.windFromDeg) : '';
        c.weatherGustMph = '';
      }
      const notes = [];
      if (k.pressureIsSeaLevel) notes.push('The file had only barometric (sea-level) pressure: replace it with station pressure.');
      if (k.directionIsMagnetic) notes.push('Wind direction is magnetic, not true.');
      c.source = 'kestrel';
      c.fetchedAt = k.at || new Date().toISOString();
      c.kestrelNote = notes.join(' ');
      persist();
      toast(`Kestrel reading loaded (newest of ${k.rows}).`, !!notes.length);
      rerender();
    } catch (err) {
      toast(err.message || 'Could not read the Kestrel file.', true);
    }
    return;
  }
  if (el.dataset.action === 'import' && el.files?.[0]) {
    const f = el.files[0];
    el.value = '';
    try {
      const data = store.importJson(await f.text());
      const raw = JSON.parse(await f.text());
      if (raw.exportedAt) data.exportedAtShown = new Date(raw.exportedAt).toLocaleString();
      pendingImport = { name: f.name, data };
      rerender();
      document.getElementById('backup')?.scrollIntoView({ block: 'center' });
    } catch (err) {
      toast(err.message || 'Could not read that file.', true);
    }
  }
});

app.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.tagName === 'SELECT' || btn.tagName === 'INPUT') return;
  const a = btn.dataset.action;
  const sh = state.shot;
  switch (a) {
    case 'range-step': {
      const cur = mToRange(num(sh.rangeM) || 0, ru());
      const next = Math.max(0, Math.round(cur + Number(btn.dataset.step)));
      sh.rangeM = rangeToM(next, ru());
      rerender();
      break;
    }
    case 'wind-clock':
      sh.windFromDeg = Number(btn.dataset.deg);
      rerender();
      break;
    case 'weather':
      await getWeather(btn);
      break;
    case 'use-weather-wind': {
      const c = state.conditions;
      sh.windMph = Number(c.weatherWindMph) || 0;
      sh.windFromDeg = Math.round(relativeWindDeg(Number(c.weatherWindFromDeg), Number(sh.azimuthDeg)));
      rerender();
      break;
    }
    case 'target-dir':
      sh.targetDir = btn.dataset.dir;
      rerender();
      break;
    case 'target-speed':
      sh.targetMph = Number(btn.dataset.mph);
      rerender();
      break;
    case 'ammo-lot-delete': {
      const l = store.findLoad(state, btn.dataset.gun, btn.dataset.load);
      const x = l?.ammo.lots.find((y) => y.id === btn.dataset.lot);
      if (!x || !confirm(`Delete lot ${x.lot || '(no number)'}? The rounds on hand stay as they are; edit the count if they are gone.`)) return;
      l.ammo.lots = l.ammo.lots.filter((y) => y !== x);
      persist();
      rerender();
      break;
    }
    case 'delete-log': {
      const g = store.findGun(state, btn.dataset.gun);
      if (!confirm('Delete this log entry?')) return;
      store.snapshot(state, 'Before deleting a log entry');
      const entry = g.log.find((x) => x.id === btn.dataset.entry);
      const l = entry?.loadId && g.loads.find((y) => y.id === entry.loadId);
      if (l && entry.ammoTaken) store.useAmmo(l, -entry.ammoTaken); // put the rounds back
      g.log = g.log.filter((x) => x !== entry);
      persist();
      rerender();
      break;
    }
    case 'chrono-use':
    case 'chrono-use-ts':
    case 'map-set':
      setMapMode(btn.dataset.key, btn.dataset.val);
      if (btn.dataset.key === 'layer' && leafletMap) {
        for (const l of Object.values(mapLayers)) l.remove();
        mapLayers[btn.dataset.val].addTo(leafletMap);
      }
      persist();
      break;
    case 'map-gps':
      await locateMe(true);
      break;
    case 'map-use': {
      if (!mapCalc) break;
      sh.rangeM = mapCalc.rangeM;
      sh.lookAngleDeg = mapCalc.angleDeg === null ? 0 : Math.round(mapCalc.angleDeg * 2) / 2;
      sh.azimuthDeg = Math.round(mapCalc.bearingDeg);
      sh.targetId = null;
      if (!Number.isFinite(num(state.conditions.latitude)) && state.map.me) state.conditions.latitude = Number(state.map.me.lat.toFixed(4));
      persist();
      location.hash = '#shoot';
      toast(`Range ${fmt(mToRange(sh.rangeM, ru()), 0)} ${ru()}, angle ${sh.lookAngleDeg}°, direction ${sh.azimuthDeg}°.`);
      break;
    }
    case 'map-save': {
      if (!mapCalc) break;
      const stage = (document.querySelector('[data-map-stage]')?.value || '').trim();
      const name = (document.querySelector('[data-map-name]')?.value || '').trim() || `T${store.stageTargets(state, stage).length + 1}`;
      const { me, target } = state.map;
      state.targets.push({
        id: store.newId(),
        stage,
        name,
        rangeM: mapCalc.rangeM,
        lookAngleDeg: mapCalc.angleDeg === null ? 0 : Math.round(mapCalc.angleDeg * 2) / 2,
        azimuthDeg: Math.round(mapCalc.bearingDeg),
        lat: target.lat,
        lon: target.lon,
        fromLat: me.lat,
        fromLon: me.lon,
        notes: '',
      });
      state.targetStage = stage;
      persist();
      toast(`Saved ${name}${stage ? ` in ${stage}` : ''}. It's on the Shoot tab.`);
      drawMap();
      break;
    }
    case 'share-link':
    case 'share-copy': {
      if (!currentShare) break;
      const title = `${store.gunLabel(currentShare.gun)} for Ballistic App`;
      if (a === 'share-link' && navigator.share) {
        try {
          await navigator.share({ title, text: title, url: currentShare.url });
        } catch {
          /* cancelled */
        }
        break;
      }
      try {
        await navigator.clipboard.writeText(currentShare.url);
        toast('Link copied.');
      } catch {
        toast('Could not copy here. Use Send as file instead.', true);
      }
      break;
    }
    case 'share-file': {
      const m = location.hash.match(/^#sharegun\/(.+)$/);
      const gun = m && store.findGun(state, m[1]);
      if (!gun) break;
      const name = `${
        store
          .gunLabel(gun)
          .replace(/[^A-Za-z0-9 ._-]+/g, '')
          .trim()
          .replace(/\s+/g, '-') || 'rifle'
      }.json`;
      const json = gunFileJson(gun, shareOpts);
      const file = new File([json], name, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: store.gunLabel(gun) });
        } catch {
          /* cancelled */
        }
      } else download(name, json, 'application/json');
      break;
    }
    case 'share-add': {
      if (!incomingGun) break;
      const incoming = store.normalize({ guns: [incomingGun] });
      store.snapshot(state, 'Before adding a shared rifle');
      const existed = !!store.findGun(state, incoming.guns[0].id);
      const { state: merged, added } = store.mergeInto(state, incoming);
      state = merged;
      state.selection = { gunId: incoming.guns[0].id, loadId: incoming.guns[0].loads[0]?.id || null };
      incomingGun = null;
      persist();
      toast(existed ? `Added ${added.loads} loads and ${added.dope} DOPE entries.` : `Added ${store.gunLabel(incoming.guns[0])}.`);
      location.hash = '#guns';
      break;
    }
    case 'dev-row-delete':
    case 'dev-delete':
    case 'dev-use': {
      const gun = store.findGun(state, btn.dataset.gun);
      const t = gun?.loadDev.find((x) => x.id === btn.dataset.test);
      if (!t) break;
      if (a === 'dev-delete') {
        if (!confirm(`Delete the test "${t.name}" and its ${t.rows.length} steps?`)) break;
        store.snapshot(state, `Before deleting load test ${t.name}`);
        gun.loadDev = gun.loadDev.filter((x) => x.id !== t.id);
        persist();
        location.hash = `#dev/${gun.id}`;
        break;
      }
      const r = t.rows.find((x) => x.id === btn.dataset.row);
      if (a === 'dev-row-delete') {
        if (!confirm(`Delete step ${r.value}?`)) break;
        t.rows = t.rows.filter((x) => x.id !== r.id);
      } else {
        const l = gun.loads.find((x) => x.id === t.loadId);
        if (!l || !confirm(`Set ${store.loadLabel(l)} muzzle velocity to ${Math.round(r.avg)} fps (step ${r.value} ${t.unit})?`)) break;
        store.snapshot(state, `Before setting MV from load test (${l.muzzleVelocity} fps)`);
        l.muzzleVelocity = Math.round(r.avg);
        toast(`Muzzle velocity ${l.muzzleVelocity} fps. Note the charge in the load's notes.`);
      }
      persist();
      rerender();
      break;
    }
    case 'chrono-delete': {
      const l = store.findLoad(state, btn.dataset.gun, btn.dataset.load);
      if (a === 'chrono-delete') {
        if (!confirm('Delete this chronograph session?')) return;
        store.snapshot(state, 'Before deleting a chrono session');
        l.chrono = l.chrono.filter((x) => x.id !== btn.dataset.session);
      } else if (a === 'chrono-use') {
        const x = l.chrono.find((c) => c.id === btn.dataset.session);
        if (!confirm(`Set muzzle velocity to ${Math.round(x.avg)} fps${Number.isFinite(x.tempF) ? ` at ${Math.round(x.tempF)} °F` : ''}?`)) return;
        store.snapshot(state, `Before setting MV from chrono (${l.muzzleVelocity} fps)`);
        l.muzzleVelocity = Math.round(x.avg);
        if (Number.isFinite(x.tempF)) l.mvTempF = Math.round(x.tempF);
        toast(`Muzzle velocity ${l.muzzleVelocity} fps.`);
      } else {
        const ts = tempSensitivity(l.chrono);
        store.snapshot(state, 'Before setting temperature sensitivity');
        l.mvTempSensitivity = Number(ts.fpsPerF.toFixed(2));
        if (l.mvTempF === '' || !Number.isFinite(num(l.mvTempF))) {
          l.mvTempF = Math.round(ts.refTempF);
          l.muzzleVelocity = Math.round(ts.refFps);
        }
        toast(`Temperature sensitivity ${l.mvTempSensitivity} fps/°F.`);
      }
      persist();
      rerender();
      break;
    }
    case 'lib-cartridge': {
      const input = document.querySelector('[data-lib-search]');
      input.value = btn.dataset.q;
      document.getElementById('lib-results').innerHTML = libResultsHtml(input.value);
      break;
    }
    case 'lib-pick': {
      const entry = libResults[Number(btn.dataset.idx)];
      if (entry) fillLoadForm(entry);
      break;
    }
    case 'level':
      btn.disabled = true;
      btn.textContent = 'Hold still…';
      try {
        sh.lookAngleDeg = await readTilt();
        toast(`Angle ${sh.lookAngleDeg > 0 ? '+' : ''}${sh.lookAngleDeg}° ${sh.lookAngleDeg > 0 ? 'uphill' : sh.lookAngleDeg < 0 ? 'downhill' : '(level)'}`);
      } catch (err) {
        toast(err.message, true);
      }
      rerender();
      break;
    case 'compass':
      try {
        sh.azimuthDeg = await readHeading();
        toast(`Shot direction ${sh.azimuthDeg}°`);
        rerender();
      } catch (err) {
        toast(err.message, true);
      }
      break;
    case 'dope-from-shot': {
      const { gun, load } = selected();
      const rangeM = num(sh.rangeM);
      try {
        const row = computeAt([rangeM], gun, load).rows[0];
        const tu = gun.optic.turretUnits;
        const d = tu === 'MIL' ? 1 : 2;
        const w = radTo(tu, row.windRad);
        pendingDope = {
          range: fmtIn(mToRange(rangeM, ru()), 0),
          elev: fmtIn(dialElev(gun, row.elevRad), d),
          wind: Math.abs(w) > 0.0001 ? `${dirLabel(row.windRad, 'R', 'L')} ${fmtIn(Math.abs(w), d)}` : '',
        };
        location.hash = `#dope/${gun.id}/${load.id}`;
        toast('Edit the elevation to what actually hit, then save.');
      } catch (err) {
        toast(err.message, true);
      }
      break;
    }
    case 'use-load':
      state.selection = { gunId: btn.dataset.gun, loadId: btn.dataset.load };
      location.hash = '#shoot';
      break;
    case 'delete-gun': {
      const g = store.findGun(state, btn.dataset.gun);
      const dopeCount = g.loads.reduce((n, l) => n + l.dope.length, 0);
      if (!confirm(`Delete ${store.gunLabel(g)}, its ${g.loads.length} loads and ${dopeCount} DOPE entries?`)) return;
      store.snapshot(state, `Before deleting ${store.gunLabel(g)}`);
      state.guns = state.guns.filter((x) => x.id !== g.id);
      ensureSelection();
      location.hash = '#guns';
      break;
    }
    case 'delete-load': {
      const g = store.findGun(state, btn.dataset.gun);
      const l = g.loads.find((x) => x.id === btn.dataset.load);
      if (!confirm(`Delete ${store.loadLabel(l)} and its ${l.dope.length} DOPE entries?`)) return;
      store.snapshot(state, `Before deleting ${store.loadLabel(l)}`);
      g.loads = g.loads.filter((x) => x.id !== l.id);
      ensureSelection();
      location.hash = '#guns';
      break;
    }
    case 'delete-dope': {
      const { load } = selected();
      if (!confirm('Delete this DOPE entry?')) return;
      store.snapshot(state, 'Before deleting a DOPE entry');
      load.dope = load.dope.filter((d) => d.id !== btn.dataset.dope);
      rerender();
      break;
    }
    case 'true-mv':
      trueFromDope(btn.dataset.dope, 'mv');
      break;
    case 'true-bc':
      trueFromDope(btn.dataset.dope, 'bc');
      break;
    case 'undo-truing':
      undoTruing();
      break;
    case 'fit-run':
      btn.disabled = true;
      btn.textContent = 'Working…';
      setTimeout(runFit, 30);
      break;
    case 'fit-apply':
      applyFit();
      break;
    case 'tall-target': {
      const form = btn.closest('form');
      const val = (k) => form.querySelector(`[data-tt="${k}"]`).value.trim();
      const units = form.elements['optic.turretUnits'].value;
      const pct = trackingPercent(units, val('dialed'), val('measured'), val('distance'));
      if (pct === null) {
        toast('Enter the amount dialed, how far the groups moved, and the distance.', true);
        break;
      }
      if (pct < 80 || pct > 120) {
        toast(`That works out to ${fmt(pct, 1)}%, which is too far off to be tracking: check the numbers and the units.`, true);
        break;
      }
      form.elements['optic.elevationTracking'].value = fmtIn(pct, 1);
      toast(`Tracking ${fmt(pct, 1)}%: dialing ${val('dialed')} ${units} moves ${fmt((val('dialed') * pct) / 100, 2)} ${units}. Save the rifle to use it.`);
      break;
    }
    case 'timer-start':
      timerStart();
      break;
    case 'timer-stop':
      timerStop();
      break;
    case 'timer-shot':
      timerShot(btn.dataset.hit === '1');
      break;
    case 'timer-target': {
      const t = state.targets.find((x) => x.id === btn.dataset.id);
      if (t) {
        sh.rangeM = t.rangeM;
        sh.lookAngleDeg = num(t.lookAngleDeg) || 0;
        sh.targetId = t.id;
      }
      const live = document.getElementById('timer-live');
      if (live) live.innerHTML = timerLiveHtml();
      break;
    }
    case 'timer-run-delete':
      state.timerRuns = (state.timerRuns || []).filter((r) => r.id !== btn.dataset.run);
      persist();
      rerender();
      break;
    case 'quick-view':
      S().quickView = btn.dataset.on === '1';
      persist();
      rerender();
      window.scrollTo(0, 0);
      break;
    case 'talk':
      talk(btn);
      break;
    case 'speak':
      speakSolution(true);
      break;
    case 'wez-toggle': {
      // <summary> toggles the <details> itself; remember it and fill it in.
      setTimeout(() => {
        const d = document.getElementById('wez');
        S().wezOpen = !!d?.open;
        persist();
        const out = document.getElementById('wez-out');
        if (out) out.innerHTML = S().wezOpen ? wezOutHtml() : '';
      });
      break;
    }
    case 'shot-record': {
      const { gun, load } = selected();
      const rangeM = num(sh.rangeM);
      if (!gun || !load || !(rangeM > 0)) return toast('Enter a range first.', true);
      let elev = '';
      try {
        const row = computeAt([rangeM], gun, load).rows[0];
        if (row) elev = Number(dialElev(gun, row.elevRad).toFixed(2));
      } catch {
        /* still record the hit or miss */
      }
      const t = state.targets.find((x) => x.id === sh.targetId);
      const shot = store.recordShot(gun, {
        loadId: load.id,
        rangeM,
        targetId: t ? t.id : null,
        target: t ? t.name : '',
        hit: btn.dataset.hit === '1',
        elev,
        units: gun.optic.turretUnits,
      });
      persist();
      toast(`${shot.hit ? 'Hit' : 'Miss'} recorded${shot.cold ? ' (cold bore)' : ''}.`);
      document.getElementById('shotlog').innerHTML = shotLogHtml();
      break;
    }
    case 'shot-undo': {
      const { gun } = selected();
      const last = [...(gun.shots || [])].sort((a, b) => String(a.at).localeCompare(String(b.at))).pop();
      if (!last || last.logged) return toast(last ? 'That shot is already in the rifle log.' : 'Nothing to undo.', true);
      gun.shots = gun.shots.filter((x) => x !== last);
      persist();
      document.getElementById('shotlog').innerHTML = shotLogHtml();
      break;
    }
    case 'shot-delete': {
      const g = store.findGun(state, btn.dataset.gun);
      g.shots = g.shots.filter((x) => x.id !== btn.dataset.shot);
      persist();
      rerender();
      break;
    }
    case 'shots-log': {
      const g = store.findGun(state, btn.dataset.gun);
      const n = store.logShots(g);
      persist();
      toast(`${n} round${n === 1 ? '' : 's'} added to the rifle log.`);
      rerender();
      break;
    }
    case 'target-use': {
      const t = state.targets.find((x) => x.id === btn.dataset.id);
      if (!t) break;
      sh.rangeM = t.rangeM;
      sh.lookAngleDeg = num(t.lookAngleDeg) || 0;
      if (Number.isFinite(num(t.azimuthDeg))) sh.azimuthDeg = num(t.azimuthDeg);
      sh.targetId = t.id;
      rerender();
      document.getElementById('solution')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      break;
    }
    case 'target-save': {
      const rangeM = num(sh.rangeM);
      if (!(rangeM > 0)) {
        toast('Enter a range first.', true);
        break;
      }
      const stage = (document.querySelector('[data-target-stage]')?.value || '').trim();
      const inStage = store.stageTargets(state, stage);
      const name = (document.querySelector('[data-target-name]')?.value || '').trim() || `T${inStage.length + 1}`;
      const t = {
        id: store.newId(),
        stage,
        name,
        rangeM,
        lookAngleDeg: num(sh.lookAngleDeg) || 0,
        azimuthDeg: Number.isFinite(num(sh.azimuthDeg)) ? num(sh.azimuthDeg) : null,
        notes: '',
      };
      state.targets.push(t);
      state.targetStage = stage;
      sh.targetId = t.id;
      persist();
      toast(`Saved ${name}${stage ? ` in ${stage}` : ''}.`);
      rerender();
      break;
    }
    case 'spot-dir':
      spot[btn.dataset.key] = btn.dataset.val;
      for (const b of btn.parentElement.children) b.classList.toggle('on', b === btn);
      document.getElementById('spot-out').innerHTML = spotOutHtml();
      break;
    case 'spot-clear':
      spot.up = '';
      spot.side = '';
      rerender();
      break;
    case 'spot-use-wind': {
      const c = spotCorrection();
      if (!c?.windFix) break;
      sh.windMph = Math.round(c.windFix.mph * 2) / 2;
      sh.windFromDeg = c.windFix.fromDeg;
      spot.up = '';
      spot.side = '';
      persist();
      rerender();
      toast(`Wind set to ${windLabel(sh.windMph)} ${S().windUnit} from ${degToClock(sh.windFromDeg)} o'clock.`);
      break;
    }
    case 'spot-dope': {
      const { gun, load } = selected();
      const c = spotCorrection();
      if (!c) break;
      const tu = gun.optic.turretUnits;
      const d = tu === 'MIL' ? 1 : 2;
      const w = radTo(tu, c.windRad);
      pendingDope = {
        range: fmtIn(mToRange(num(sh.rangeM), ru()), 0),
        elev: fmtIn(dialElev(gun, c.elevRad), d),
        wind: Math.abs(w) > 0.0001 ? `${dirLabel(c.windRad, 'R', 'L')} ${fmtIn(Math.abs(w), d)}` : '',
        notes: 'Corrected from a spotted miss',
      };
      spot.up = '';
      spot.side = '';
      location.hash = `#dope/${gun.id}/${load.id}`;
      toast('Check the entry, then save. Confirm it with another hit.');
      break;
    }
    case 'wind-guide':
      sh.windMph = Number(btn.dataset.mph);
      persist();
      rerender();
      toast(`Wind set to ${windLabel(sh.windMph)} ${S().windUnit}. Set the clock direction too.`);
      break;
    case 'flag-wind': {
      const n = num(document.querySelector('[data-flag-angle]')?.value.trim());
      if (!Number.isFinite(n)) {
        toast('Enter the flag angle first.', true);
        break;
      }
      sh.windMph = Math.round(flagMph(n));
      persist();
      rerender();
      toast(`Wind set to ${windLabel(sh.windMph)} ${S().windUnit}.`);
      break;
    }
    case 'targets-edit':
      editingTargets = !editingTargets;
      rerender();
      break;
    case 'target-move':
      store.moveTarget(state, btn.dataset.id, Number(btn.dataset.dir));
      persist();
      refreshTargets();
      break;
    case 'target-delete': {
      const t = state.targets.find((x) => x.id === btn.dataset.id);
      if (!t || !confirm(`Delete target ${t.name}?`)) break;
      state.targets = state.targets.filter((x) => x.id !== t.id);
      persist();
      refreshTargets();
      break;
    }
    case 'stage-clear': {
      const stage = state.targetStage || '';
      const n = store.stageTargets(state, stage).length;
      if (!n || !confirm(`Delete all ${n} targets in ${stage || 'this list'}?`)) break;
      state.targets = state.targets.filter((x) => (x.stage || '') !== stage);
      state.targetStage = store.targetStages(state)[0] || '';
      persist();
      rerender();
      break;
    }
    case 'dope-csv': {
      const { gun, load } = selected();
      download(`${store.gunLabel(gun)} ${store.loadLabel(load)} DOPE.csv`, store.dopeCsv(gun, load, ru()), 'text/csv');
      break;
    }
    case 'print':
      window.print();
      break;
    case 'export':
      saveBackupFile();
      break;
    case 'share-backup':
      await shareBackup();
      break;
    case 'all-dope-csv':
      download(`All DOPE ${new Date().toISOString().slice(0, 10)}.csv`, store.dopeCsv(null, null, ru(), state.guns), 'text/csv');
      break;
    case 'import-cancel':
      pendingImport = null;
      rerender();
      break;
    case 'import-merge': {
      const { state: merged, added } = store.mergeInto(state, pendingImport.data);
      store.snapshot(state, 'Before merging a backup');
      merged.meta.lastChangeAt = new Date().toISOString();
      state = merged;
      pendingImport = null;
      persist();
      toast(
        added.rifles + added.loads + added.dope + added.log + added.chrono + added.targets + added.shots
          ? `Added ${store.countsText(null, added)}${added.targets ? ` and ${added.targets} saved target${added.targets === 1 ? '' : 's'}` : ''}.`
          : 'Nothing new in that backup: the phone already has all of it.',
      );
      rerender();
      break;
    }
    case 'import-replace': {
      if (!confirm(`Replace everything on this phone with the backup (${store.countsText(pendingImport.data.guns)})?`)) return;
      store.snapshot(state, 'Before replacing with a backup');
      const incoming = pendingImport.data;
      delete incoming.exportedAtShown;
      incoming.meta = { ...incoming.meta, lastChangeAt: new Date().toISOString() };
      state = incoming;
      pendingImport = null;
      ensureSelection();
      persist();
      toast('Backup restored.');
      rerender();
      break;
    }
    case 'restore-snapshot': {
      const snap = store.snapshots().find((x) => x.id === btn.dataset.snap);
      if (!snap || !confirm(`Go back to ${new Date(snap.at).toLocaleString()} (${store.countsText(snap.guns)})? The current data gets a restore point first.`))
        return;
      try {
        state = store.restoreSnapshot(state, snap.id);
        state.meta.lastChangeAt = new Date().toISOString();
        ensureSelection();
        persist();
        toast('Restored.');
        rerender();
      } catch (err) {
        toast(err.message, true);
      }
      break;
    }
    case 'scope-add':
    case 'scope-use':
    case 'scope-delete': {
      const form = btn.closest('form');
      const gun = store.findGun(state, form?.dataset.id);
      if (!gun) return;
      const bad = validateNumbers(form);
      if (bad) return toast(bad, true);
      readForm(form, gun); // keep edits made before the click
      const a = btn.dataset.action;
      if (a === 'scope-add') {
        gun.altScopes.push({ id: store.newId(), sightHeight: gun.sightHeight, zeroRange: gun.zeroRange, optic: { ...gun.optic } });
        gun.optic = { ...store.newGun().optic, turretUnits: gun.optic.turretUnits, reticleUnits: gun.optic.reticleUnits, clickValue: gun.optic.clickValue };
        toast('Scope kept. Enter the new scope, then Save.');
      } else if (a === 'scope-use') {
        store.switchScope(gun, btn.dataset.scope);
        toast(`Now using ${store.scopeName(gun.optic)}.`);
      } else {
        const x = gun.altScopes.find((y) => y.id === btn.dataset.scope);
        if (!x || !confirm(`Delete ${store.scopeName(x.optic)} from this rifle?`)) return;
        gun.altScopes = gun.altScopes.filter((y) => y !== x);
      }
      persist();
      rerender();
      break;
    }
    case 'wipe':
      if (
        !confirm('Delete every rifle, load and DOPE entry on this phone? A restore point is kept, but back up first if you might want them on another phone.')
      )
        return;
      store.snapshot(state, 'Before deleting all data');
      state = store.emptyState();
      state.meta.lastChangeAt = null;
      persist();
      location.hash = '#guns';
      rerender();
      break;
  }
});

app.addEventListener('submit', (e) => {
  const form = e.target;
  e.preventDefault();
  const bad = validateNumbers(form);
  if (bad) {
    toast(bad, true);
    return;
  }
  const kind = form.dataset.form;
  if (kind === 'gun') {
    const id = form.dataset.id;
    let gun = id === 'new' ? store.newGun() : store.findGun(state, id);
    readForm(form, gun);
    const fd = new FormData(form);
    gun.zeroShifts = [0, 1, 2]
      .map((i) => ({
        id: fd.get(`shift_${i}_id`) || store.newId(),
        name: String(fd.get(`shift_${i}_name`) || '').trim(),
        upIn: num(fd.get(`shift_${i}_up`)) || 0,
        rightIn: num(fd.get(`shift_${i}_right`)) || 0,
      }))
      .filter((z) => z.name);
    if (!gun.zeroShifts.some((z) => z.id === gun.activeShift)) gun.activeShift = null;
    if (id === 'new') {
      state.guns.push(gun);
      toast('Rifle saved. Now add a load.');
      location.hash = `#load/${gun.id}/new`;
    } else {
      toast('Rifle saved.');
      location.hash = '#guns';
    }
    persist();
  } else if (kind === 'load') {
    const gun = store.findGun(state, form.dataset.gun);
    const id = form.dataset.id;
    const load = id === 'new' ? store.newLoad() : gun.loads.find((l) => l.id === id);
    readForm(form, load);
    const fdb = new FormData(form);
    load.bcBands = [0, 1, 2, 3]
      .map((i) => ({ bc: num(fdb.get(`band_${i}_bc`)), minFps: num(fdb.get(`band_${i}_fps`)) }))
      .filter((b) => b.bc > 0)
      .map((b) => ({ bc: b.bc, minFps: Number.isFinite(b.minFps) ? b.minFps : 0 }))
      .sort((a, b) => b.minFps - a.minFps);
    if (load.bcBands.length === 1) load.bcBands = [];
    if (id === 'new') gun.loads.push(load);
    state.selection = { gunId: gun.id, loadId: load.id };
    persist();
    toast('Load saved.');
    location.hash = '#guns';
  } else if (kind === 'log') {
    const gun = store.findGun(state, form.dataset.gun);
    const fd = new FormData(form);
    const rounds = num(fd.get('rounds'));
    const text = String(fd.get('text') || '').trim();
    if (!(rounds > 0) && !text && fd.get('type') !== 'clean') {
      toast('Enter rounds fired or a note.', true);
      return;
    }
    const load = gun.loads.find((l) => l.id === fd.get('loadId'));
    const left = load && rounds > 0 ? store.useAmmo(load, rounds) : null;
    gun.log.push({
      id: store.newId(),
      date: fd.get('date') || new Date().toISOString().slice(0, 10),
      type: fd.get('type'),
      rounds: rounds > 0 ? rounds : 0,
      text,
      ...(load ? { loadId: load.id, ammoTaken: left !== null ? rounds : 0 } : {}),
    });
    persist();
    toast(left !== null ? `Logged. ${left} rounds of ${store.loadLabel(load)} left.` : 'Logged.', !!(load && store.ammoLow(load)));
    rerender();
  } else if (kind === 'dev-test') {
    const gun = store.findGun(state, form.dataset.gun);
    const fd = new FormData(form);
    const t = {
      id: store.newId(),
      name: String(fd.get('name') || '').trim() || 'Test',
      date: fd.get('date') || new Date().toISOString().slice(0, 10),
      variable: fd.get('variable'),
      unit: String(fd.get('unit') || '').trim(),
      distanceYd: num(fd.get('distanceYd')) || 100,
      loadId: fd.get('loadId') || null,
      notes: String(fd.get('notes') || '').trim(),
      rows: [],
    };
    gun.loadDev.push(t);
    persist();
    location.hash = `#dev/${gun.id}/${t.id}`;
  } else if (kind === 'dev-row') {
    const gun = store.findGun(state, form.dataset.gun);
    const t = gun.loadDev.find((x) => x.id === form.dataset.test);
    const fd = new FormData(form);
    const value = num(fd.get('value'));
    const v = parseChrono(String(fd.get('paste') || '')).velocities.filter((x) => x > 0);
    const st = v.length ? chronoStats(v) : null;
    const groupIn = num(fd.get('groupIn'));
    if (!Number.isFinite(value)) {
      toast('Enter the value for this step.', true);
      return;
    }
    if (!st && !(groupIn > 0)) {
      toast('Enter speeds, a group size, or both.', true);
      return;
    }
    t.rows.push({
      id: store.newId(),
      value,
      n: st ? st.n : 0,
      avg: st ? Number(st.avg.toFixed(1)) : null,
      sd: st && st.n >= 2 ? Number(st.sd.toFixed(1)) : null,
      es: st ? Number(st.es.toFixed(1)) : null,
      velocities: v.map((x) => Number(x.toFixed(1))),
      groupIn: groupIn > 0 ? groupIn : null,
      notes: String(fd.get('notes') || '').trim(),
    });
    devDraft = null;
    persist();
    toast('Step added.');
    rerender();
  } else if (kind === 'ammo-count' || kind === 'ammo-lot') {
    const load = store.findLoad(state, form.dataset.gun, form.dataset.load);
    const fd = new FormData(form);
    if (kind === 'ammo-count') {
      const n = num(fd.get('onHand'));
      const w = num(fd.get('lowWarn'));
      load.ammo.onHand = Number.isFinite(n) ? Math.max(0, Math.round(n)) : '';
      load.ammo.lowWarn = Number.isFinite(w) ? Math.max(0, Math.round(w)) : '';
      toast('Count saved.');
    } else {
      const count = Math.round(num(fd.get('count')));
      if (!(count > 0)) return toast('Enter how many rounds.', true);
      load.ammo.lots.push({
        id: store.newId(),
        lot: String(fd.get('lot') || '').trim(),
        date: fd.get('date') || new Date().toISOString().slice(0, 10),
        count,
        notes: String(fd.get('notes') || '').trim(),
      });
      load.ammo.onHand = (Number(load.ammo.onHand) || 0) + count;
      toast(`Added. ${load.ammo.onHand} rounds on hand.`);
    }
    persist();
    rerender();
  } else if (kind === 'chrono') {
    const load = store.findLoad(state, form.dataset.gun, form.dataset.load);
    const fd = new FormData(form);
    if (!chronoDraft || chronoDraft.raw !== fd.get('paste')) updateChronoDraft(String(fd.get('paste') || ''), fd.get('unit'));
    const st = chronoStats(chronoDraft.velocities);
    if (!st) {
      toast('No speeds to save.', true);
      return;
    }
    const t = num(fd.get('tempF'));
    load.chrono.push({
      id: store.newId(),
      date: fd.get('date') || new Date().toISOString().slice(0, 10),
      n: st.n,
      avg: Number(st.avg.toFixed(1)),
      sd: Number(st.sd.toFixed(1)),
      es: Number(st.es.toFixed(1)),
      tempF: Number.isFinite(t) ? t : null,
      notes: String(fd.get('notes') || '').trim(),
      lot: String(fd.get('lot') || '').trim(),
      velocities: chronoDraft.velocities.map((v) => Number(v.toFixed(1))),
    });
    chronoDraft = null;
    persist();
    toast('Session saved.');
    rerender();
  } else if (kind === 'dope') {
    const { gun, load } = selected();
    const fd = new FormData(form);
    const range = num(fd.get('range'));
    const elev = num(fd.get('elev'));
    if (!(range > 0) || !Number.isFinite(elev)) {
      toast('Range and elevation are needed.', true);
      return;
    }
    const rangeM = rangeToM(range, ru());
    const tu = gun.optic.turretUnits;
    let calcElev = '';
    try {
      const row = computeAt([rangeM], gun, load, { ...state.shot, windMph: 0, windZonesOn: false }).rows[0];
      if (row) calcElev = Number(dialElev(gun, row.elevRad).toFixed(2));
    } catch {
      /* the entry is still worth keeping */
    }
    load.dope.push({
      id: store.newId(),
      date: fd.get('date') || new Date().toISOString().slice(0, 10),
      rangeM,
      elev,
      wind: String(fd.get('wind') || '').trim(),
      units: tu,
      calcElev,
      conditions: conditionsSnapshot(),
      scope: store.scopeName(gun.optic),
      setup: activeShift(gun) ? { name: activeShift(gun).name, upIn: activeShift(gun).upIn, rightIn: activeShift(gun).rightIn } : null,
      notes: String(fd.get('notes') || '').trim(),
    });
    pendingDope = null;
    persist();
    toast('DOPE saved.');
    rerender();
  }
});

async function getWeather(btn) {
  btn.disabled = true;
  const old = btn.textContent;
  btn.textContent = 'Getting location…';
  let pos;
  try {
    pos = await getPosition();
    // GPS works without signal: keep the latitude for Coriolis either way.
    state.conditions.latitude = Number(pos.latitude.toFixed(4));
    state.conditions.longitude = Number(pos.longitude.toFixed(4));
    persist();
  } catch (err) {
    toast(err.message || 'Could not get your location.', true);
    btn.disabled = false;
    btn.textContent = old;
    return;
  }
  if (navigator.onLine === false) {
    toast('No signal: latitude updated, enter temperature, pressure and wind by hand.', true);
    rerender();
    return;
  }
  try {
    btn.textContent = 'Getting weather…';
    const w = await fetchConditions(pos.latitude, pos.longitude);
    Object.assign(state.conditions, {
      tempF: Number(w.tempF.toFixed(1)),
      pressureInHg: Number(w.pressureInHg.toFixed(2)),
      humidity: w.humidity,
      elevationFt: w.elevationFt,
      weatherWindMph: w.windMph,
      weatherWindFromDeg: w.windFromDeg,
      weatherGustMph: w.windGustMph,
      source: 'weather',
      fetchedAt: new Date().toISOString(),
    });
    persist();
    toast('Conditions updated.');
  } catch (err) {
    toast(
      navigator.onLine === false || err instanceof TypeError
        ? 'No signal: latitude updated, enter the rest by hand.'
        : err.message || 'Could not get the weather.',
      true,
    );
  }
  rerender();
}

/** Change the load's MV or BC so the calculator matches a DOPE entry. */
function trueFromDope(dopeId, kind) {
  const { gun, load } = selected();
  const d = load.dope.find((x) => x.id === dopeId);
  if (!d) return;
  if (store.dopeFromOtherScope(gun, d)) {
    toast(`This entry was shot with ${d.scope}. Put that scope on (Shoot tab or Edit rifle) to true from it.`, true);
    return;
  }
  // What the scope really moved (turret tracking), and an entry shot with
  // a setup (suppressor...) dialed less: undo that shift.
  const elevRad = toRad(d.units, num(d.elev) * trackingOf(gun)) + (d.setup ? Math.atan2(Number(d.setup.upIn) || 0, 3600) : 0);
  const shot = { lookAngleDeg: 0, windMph: 0, spinDrift: false };
  const where = `${d.elev} ${d.units} at ${fmt(mToRange(d.rangeM, ru()), 0)} ${ru()}`;
  let from;
  let to;
  if (kind === 'bc') {
    const bc = trueBallisticCoefficient(gun, load, dopeEnv(d), shot, d.rangeM, elevRad);
    if (!bc) {
      toast('No BC within 35% matches that entry. True the muzzle velocity first, and check sight height and zero.', true);
      return;
    }
    from = Number(load.bc);
    to = Number(bc.toFixed(3));
  } else {
    const mv = trueMuzzleVelocity(gun, load, dopeEnv(d), shot, d.rangeM, elevRad);
    if (!mv) {
      toast('No muzzle velocity within 25% matches that entry. Check the BC, sight height and zero.', true);
      return;
    }
    from = Number(load.muzzleVelocity);
    to = Math.round(mv);
  }
  const [label, key, unit] = TRUING_KIND[kind];
  if (to === from) {
    toast('This entry already matches the calculator.');
    return;
  }
  const pct = Math.abs(to / from - 1) * 100;
  const big = pct > (kind === 'bc' ? 10 : 5) ? `\n\nThat is a ${fmt(pct, 0)}% change: double-check the entry first.` : '';
  if (!confirm(`Change ${store.loadLabel(load)} ${label} from ${from}${unit} to ${to}${unit} so the calculator matches ${where}?${big}`)) return;
  store.snapshot(state, `Before truing ${store.loadLabel(load)} ${label} (${from}${unit})`);
  load[key] = to;
  load.truing = [
    ...(load.truing || []),
    { id: store.newId(), date: new Date().toISOString().slice(0, 10), kind, from, to, rangeM: d.rangeM, elev: d.elev, units: d.units },
  ];
  persist();
  toast(`${label[0].toUpperCase()}${label.slice(1)} set to ${to}${unit}.`);
  rerender();
}

function undoTruing() {
  const { load } = selected();
  const list = load.truing || [];
  const last = list.at(-1);
  if (!last) return;
  // A fit changes MV and BC together: undo both.
  let n = 1;
  if (last.group) while (n < list.length && list[list.length - 1 - n].group === last.group) n++;
  const undo = list.slice(-n);
  if (undo.some((t) => Number(load[TRUING_KIND[t.kind][1]]) !== Number(t.to))) return;
  const text = undo.map((t) => `${TRUING_KIND[t.kind][0]} back to ${t.from}${TRUING_KIND[t.kind][2]}`).join(' and ');
  if (!confirm(`Put ${text}?`)) return;
  for (const t of undo) load[TRUING_KIND[t.kind][1]] = t.from;
  load.truing = list.slice(0, -n);
  persist();
  toast(`${text[0].toUpperCase()}${text.slice(1)}.`);
  rerender();
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]+/g, '-');
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  route();
});

route();

// Ask Chrome not to clear our storage when the phone runs low on space.
// Installed apps are usually granted this without a prompt.
(async () => {
  try {
    if (navigator.storage?.persisted) {
      storagePersisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
      if (location.hash === '#settings') rerender();
    }
  } catch {
    /* not supported: data is still kept, just not guaranteed */
  }
})();

const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
if ('serviceWorker' in navigator && secure) {
  navigator.serviceWorker
    .register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      offlineReady = true;
      if (location.hash === '#settings') rerender();
    })
    .catch(() => {});
}

function showNetwork() {
  document.getElementById('offline').hidden = navigator.onLine !== false;
}
window.addEventListener('online', () => {
  showNetwork();
  if (!location.hash || location.hash === '#shoot') rerender();
});
window.addEventListener('offline', () => {
  showNetwork();
  if (!location.hash || location.hash === '#shoot') rerender();
});
showNetwork();
