// The Shoot tab: trigger view, voice, conditions and shot inputs, the
// solution, hit probability, spotting corrections, shot log, saved targets.
import * as store from './store.js';
import { leadRad } from './hunting.js';
import { muzzleVelocityFps } from './solver.js';
import { diameterMismatch } from './cartridges.js';
import { mvBadge, mismatchText, canWarning } from './ui-rifles.js';
import { reticleSvg, dotSvg, bdcPhrase, bdcShort, bdcPoints, aimWords } from './reticle.js';
import { airProperties } from './atmosphere.js';
import { sunTimes, legalLight } from './sun.js';
import { errorBudget, hitProbability } from './wez.js';
import { parseCommand, spokenSolution } from './voice.js';
import { degToClock } from './weather.js';
import { radTo, toRad, rangeToM, mToRange } from './units.js';
import {
  S,
  forType,
  computeAt,
  dialElev,
  computeShot,
  travelSplit,
  cardElev,
  dirLabel,
  ensureSelection,
  envFromConditions,
  zeroWith,
  activeShift,
  ammoTempF,
  esc,
  fmt,
  fmtSigned,
  lenLabel,
  metric,
  noProfiles,
  num,
  persist,
  profileSelect,
  readLen,
  ru,
  scopeSelect,
  selected,
  shiftSelect,
  showLen,
  showPress,
  showTemp,
  showWind,
  state,
  tempLabel,
  toast,
  trackingOf,
  ui,
  windLabel,
  holdOptic,
  bdcOptic,
  retHold,
  retScale,
  powerChoices,
  powerNote,
  bdcOf,
  holdUnit,
  holdLen,
  fmtHold,
  dotPhrase,
  windSig,
  windSet,
} from './ui-core.js';
import { cardTable } from './ui-cards.js';
import { tip, tourStrip, welcomeNote } from './ui-settings.js';
import { rerender } from './app.js';

// ---------- trigger view ----------

/** Dial and hold for the shot set now, or { error }. */
export function dialNow() {
  const { gun, load } = selected();
  if (!gun || !load) return { error: 'Pick a rifle and load.' };
  const rangeM = num(state.shot.rangeM);
  if (!(rangeM > 0)) return { error: 'Enter a range.' };
  let res;
  try {
    res = computeShot([rangeM], gun, load);
  } catch (e) {
    return { error: e.message };
  }
  const row = res.rows[0];
  if (!row) return { error: 'The bullet does not reach that range.' };
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const click = num(o.clickValue) || (tu === 'MIL' ? 0.1 : 0.25);
  const split = travelSplit(gun, row.elevRad);
  const elev = split ? split.dial : dialElev(gun, row.elevRad);
  const tMph = (num(state.shot.targetMph) || 0) * (state.shot.targetDir === 'L' ? -1 : 1);
  const lead = leadRad(tMph, row.time, rangeM);
  return {
    split,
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
    windHold: retHold(gun, row.windRad + lead),
    lead,
    d: tu === 'MIL' ? 1 : 2,
    rd: rtu === 'MIL' ? 1 : 2,
    hold: holdOptic(gun),
    bdc: bdcOptic(gun),
    bdcHold: retHold(gun, row.elevRad),
    upLen: holdLen(row.elevRad, rangeM),
    rightLen: holdLen(row.windRad + lead, rangeM),
  };
}

function mismatchHtml(gun, load) {
  const m = diameterMismatch(gun, load);
  const can = activeShift(gun)?.suppressor;
  const canWarn = can ? canWarning(can, gun.caliber) : '';
  const zw = zeroWith(gun, load);
  const measured = zw && (zw.shift.upIn || zw.shift.rightIn);
  return (
    (m ? `<div class="warn">${esc(mismatchText(m))}</div>` : '') +
    (canWarn ? `<div class="warn" role="alert">${esc(canWarn)}</div>` : '') +
    (zw
      ? `<p class="small ${measured ? 'muted' : 'warn-text'}">On the zero of ${esc(store.loadLabel(zw.zeroLoad))}${measured ? ', with your measured impact' : ': impact at 100 yd not measured yet'}.</p>`
      : '')
  );
}

/**
 * Above the hold: wind left from an earlier session (until checked or
 * changed), and weather more than 3 hours old.
 */
function checkBanners() {
  const out = [];
  const sh = state.shot;
  if (ui.windCarried && ui.windCarried === windSig(sh) && windSet(sh)) {
    const what = sh.windZonesOn
      ? 'Wind by distance'
      : `Wind ${windLabel(num(sh.windMph) || 0)} ${S().windUnit} from ${degToClock(num(sh.windFromDeg) || 0)} o'clock`;
    const when = sh.windAt ? `set ${ago(sh.windAt)}` : 'from an earlier session';
    out.push(`<div class="mover-on check-on" role="status"><span><b>${esc(what)}</b>, ${esc(when)}: check it.</span>
      <span class="row tight"><button class="btn small" data-action="wind-clear">Clear</button><button class="btn small" data-action="wind-ok">Still right</button></span></div>`);
  }
  const c = state.conditions;
  if ((c.source === 'weather' || c.source === 'kestrel') && c.fetchedAt && Date.now() - new Date(c.fetchedAt) > 3 * 3600 * 1000) {
    out.push(`<div class="mover-on check-on" role="status"><span><b>Weather from ${esc(ago(c.fetchedAt))}</b>: temperature and pressure may have changed.</span>
      <button class="btn small" data-action="weather">Refresh</button></div>`);
  }
  return out.join('');
}

/** Shown whenever lead is in the hold, with a one-tap way to turn it off. */
function moverBanner(lead) {
  if (!lead) return '';
  const sh = state.shot;
  return `<div class="mover-on" role="status"><span><b>Moving target on: ${fmt(num(sh.targetMph) || 0, 0)} mph ${sh.targetDir === 'L' ? '←' : '→'}</b>, the hold includes lead.</span>
    <button class="btn small" data-action="target-speed" data-mph="0">Target is still</button></div>`;
}

/** Moving target lead: up front for hunters, under More tools for others. */
function moverHtml() {
  const sh = state.shot;
  return `<details class="mover" data-remember="mover" ${openAttr('mover', num(sh.targetMph) > 0)}>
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
      </details>`;
}

/** What's inside More tools, for its summary line. */
function moreSummary() {
  return [
    !forType('hunter') ? 'moving target' : '',
    !forType('prs', 'range') ? 'record shots · saved targets' : '',
    'hit probability',
    'spotting correction',
    'map',
    'timer',
  ]
    .filter(Boolean)
    .join(' · ');
}

function viewQuick() {
  const { gun, load } = selected();
  const sh = state.shot;
  const clock = degToClock(num(sh.windFromDeg) || 0);
  const tg = store.stageTargets(state, state.targetStage || '');
  return `${welcomeNote()}${tourStrip()}<div class="quick">
    <div class="row space quick-bar">
      ${
        state.guns.reduce((n, g) => n + g.loads.length, 0) > 1
          ? `<label class="quick-profile"><span class="sr-only">Rifle and load</span>${profileSelect('quick-profile')}</label>`
          : `<span class="small muted">${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(load))}</span>`
      }
      <button class="btn small" data-action="quick-view" data-on="0">Full view</button>
    </div>
    ${mismatchHtml(gun, load)}${mvBadge(gun, load)}
    ${scopeSelect(gun)}${shiftSelect(gun)}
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
    ${forType('prs', 'range') ? `<div class="card" id="shotlog">${shotLogHtml()}</div>` : ''}
  </div>`;
}

/** Second focal plane: which power you're on, so reticle holds can be converted. */
export function powerRow(gun) {
  const ch = powerChoices(gun);
  if (ch.length < 2) return '';
  const cal = Number(gun.optic.calibratedMag);
  const now = Number(gun.optic.powerNow) || cal;
  return `<div class="power-row"><span class="small muted">Power ${tip('sfpPower')}</span><div class="chips">${ch
    .map(
      (p) =>
        `<button class="btn small ${p === now ? 'primary' : ''}" data-action="power-set" data-power="${p}" aria-pressed="${p === now}">${p}×${p === cal ? ' ✓' : ''}</button>`,
    )
    .join('')}</div></div>`;
}

function quickSolHtml() {
  const s = dialNow();
  if (s.error) return `<p class="bad">${esc(s.error)}</p>`;
  return powerRow(s.gun) + checkBanners() + moverBanner(s.lead) + quickSolBody(s);
}

function quickSolBody(s) {
  const { row, res, tu, rtu, elev, elevClicks, windHold, windClicks, d, rd, lead, gun, load, split } = s;
  const warn = [];
  if (row.mach < 1.2) warn.push(row.mach < 0.9 ? 'Subsonic' : 'Transonic');
  if (num(load.minVelocity) > 0 && row.velocityFps < num(load.minVelocity)) warn.push('Below minimum velocity');
  if (res.shift) warn.push(res.shift.name);
  if (res.coldBore) warn.push('Cold-bore correction in');
  // Short forms of the full view's warnings that change the hold.
  const look = num(state.shot.lookAngleDeg) || 0;
  if (Math.abs(look) >= 1) warn.push(`Shot angle ${fmt(Math.abs(look), 0)}° ${look > 0 ? 'up' : 'down'}`);
  const o = gun.optic;
  if (!holdOptic(gun) && o.focalPlane === 'SFP') {
    if (retScale(gun) !== 1) warn.push(`SFP at ${o.powerNow}×: holds converted`);
    else if (!num(o.calibratedMag)) warn.push('SFP: holds true only at the calibrated power');
  }
  if (state.shot.windZonesOn) warn.push('Wind by distance');
  if (state.shot.coriolis && !res.coriolisApplied) warn.push('Coriolis needs your location and direction');
  if (s.hold) {
    const lu = holdUnit();
    const phrase = dotPhrase(gun.optic, radTo('MOA', row.elevRad));
    return `<div class="quick-sol">
      <div><small>Hold</small><b>${Math.abs(s.upLen) < 0.05 ? '0' : `${fmtHold(Math.abs(s.upLen))} ${s.upLen >= 0 ? '↑' : '↓'}`}</b><span>${lu} ${s.upLen >= 0 ? 'high' : 'low'} · ${fmt(Math.abs(radTo('MOA', row.elevRad)), 1)} MOA</span></div>
      <div><small>Wind</small><b>${Math.abs(s.rightLen) < 0.05 ? '0' : `${s.rightLen > 0 ? 'R' : 'L'} ${fmtHold(Math.abs(s.rightLen))}`}</b><span>${lu} hold${lead ? ' · with lead' : ''}</span></div>
    </div>
    ${phrase ? `<div class="over-hold">${esc(phrase)}</div>` : ''}
    ${bracketsLine(row, rtu, rd, s.rangeM)}
    <div class="quick-facts small muted">${fmt(row.velocityFps, 0)} fps · ${fmt(row.time, 2)} s · DA ${fmt(res.air.densityAltitudeFt, 0)} ft</div>
    ${warn.length ? `<div class="warn">${esc(warn.join(' · '))}</div>` : ''}`;
  }
  if (s.bdc) {
    const bh = s.bdcHold;
    const short = bdcShort(bdcOf(gun), bh);
    return `<div class="quick-sol">
      <div><small>Hold</small><b>${Math.abs(bh) < 0.05 ? '0' : `${row.elevRad >= 0 ? '↑' : '↓'} ${fmt(Math.abs(bh), 1)}`}</b><span>${rtu} ${row.elevRad >= 0 ? 'high' : 'low'}${short ? ` · ${short}` : ''}</span></div>
      <div><small>Wind</small><b>${Math.abs(windHold) < 0.05 ? '0' : `${dirLabel(row.windRad + lead, 'R', 'L')} ${fmt(Math.abs(windHold), rd)}`}</b><span>${rtu} hold</span></div>
    </div>
    <div class="over-hold">${esc(bdcPhrase(bdcOf(gun), bh) || 'Enter the BDC holdover marks on the rifle page to see which mark to use.')}</div>
    ${bracketsLine(row, rtu, rd)}
    <div class="quick-facts small muted">BDC: hold, don't dial · ${fmt(row.velocityFps, 0)} fps · ${fmt(row.time, 2)} s</div>
    ${warn.length ? `<div class="warn">${esc(warn.join(' · '))}</div>` : ''}`;
  }
  return `<div class="quick-sol">
      <div><small>Dial</small><b>${row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(elev), d)}</b><span>${split ? `${tu} · top of turret` : `${tu} · ${elevClicks} clicks`}</span></div>
      <div><small>Wind</small><b>${Math.abs(windHold) < 0.05 ? '0' : `${dirLabel(row.windRad + lead, 'R', 'L')} ${fmt(Math.abs(windHold), rd)}`}</b><span>${rtu} hold${lead ? '' : ` · or ${windClicks} clicks`}</span></div>
    </div>
    ${split ? `<div class="over-hold">Then <b>hold over ${fmt(split.hold, rd)} ${rtu}</b> more in the reticle</div>` : ''}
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
  ui.lastSpoken = text;
}

export function speakSolution(includeWind) {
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
      overHold: s.split ? s.split.hold : 0,
      overUnits: s.split ? s.split.rtu : s.tu,
      lenHold: s.hold ? { up: s.upLen, right: s.rightLen, unit: holdUnit() } : undefined,
      bdc: s.bdc ? { up: s.bdcHold, units: s.rtu, phrase: bdcPhrase(bdcOf(s.gun), s.bdcHold), wind: s.windHold } : undefined,
    }),
  );
}

export function talk(btn) {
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
  const g = selected().gun;
  return (g ? powerRow(g) : '') + checkBanners() + solutionBody();
}

function solutionBody() {
  const { gun, load } = selected();
  const sh = state.shot;
  if (!gun || !load) return '';
  const rangeM = num(state.shot.rangeM);
  if (!(rangeM > 0)) return '<p class="muted">Enter a range.</p>';
  let res;
  try {
    res = computeShot([rangeM], gun, load);
  } catch (e) {
    return `<p class="bad">${esc(e.message)}</p>`;
  }
  const row = res.rows[0];
  if (!row) return '<p class="bad">The bullet does not reach that range.</p>';
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  const click = num(o.clickValue) || (tu === 'MIL' ? 0.1 : 0.25);
  const split = travelSplit(gun, row.elevRad);
  const elev = split ? split.dial : dialElev(gun, row.elevRad);
  const wind = radTo(tu, row.windRad);
  const elevClicks = Math.round(Math.abs(elev) / click);
  const windClicks = Math.round(Math.abs(wind) / click);
  const elevHold = retHold(gun, row.elevRad);
  const windHold = retHold(gun, row.windRad);
  const perMph = retHold(gun, row.windPerMphRad);
  const d = tu === 'MIL' ? 1 : 2;
  const rd = rtu === 'MIL' ? 1 : 2;
  const dope = store.dopeNear(load, rangeM, rangeToM(5, ru()), gun);
  const otherDope = dope ? null : store.dopeNear(load, rangeM, rangeToM(5, ru()), gun, { anySetup: true });

  const warn = [];
  if (row.mach < 1.2 && row.mach >= 0.9) warn.push('Transonic: bullet is near the speed of sound here, so expect more spread and less accurate predictions.');
  if (row.mach < 0.9) warn.push('Subsonic at this range.');
  if (split)
    warn.push(
      `Needs ${fmt(dialElev(gun, row.elevRad), d)} ${tu}, past your scope's ${fmt(split.dial, d)} ${tu} of travel: dial to the top, then hold over ${fmt(split.hold, rd)} ${rtu}.${o.focalPlane === 'SFP' ? ' Second focal plane: hold at the calibrated power.' : ''}`,
    );
  const hold = holdOptic(gun);
  if (!hold && o.focalPlane === 'SFP') {
    const mag = num(o.calibratedMag);
    if (retScale(gun) !== 1)
      warn.push(
        `Second focal plane at ${o.powerNow}×: reticle holds are converted for that power (the marks cover ${fmt(1 / retScale(gun), 2)}× as much as at ${mag}×). Dial values don't change.`,
      );
    else
      warn.push(
        `Second focal plane: reticle holds are true only at ${Number.isFinite(mag) ? mag + '×' : 'the calibrated power'}. Pick your power above if you're on another.`,
      );
  }
  if (state.shot.coriolis && !res.coriolisApplied) warn.push('Coriolis is on but needs your latitude and shot direction.');
  const lookDeg = num(state.shot.lookAngleDeg) || 0;
  if (Math.abs(lookDeg) >= 1)
    warn.push(`Shot angle ${fmt(Math.abs(lookDeg), 0)}° ${lookDeg > 0 ? 'up' : 'down'}: the hold is for that angle. Set it to 0 for a level shot.`);

  const minV = num(load.minVelocity);
  const minE = num(load.minEnergy);
  if (minV > 0 && row.velocityFps < minV) warn.unshift(`Below this load's minimum velocity (${minV} fps): the bullet may not expand.`);
  if (minE > 0 && row.energyFtLb < minE) warn.unshift(`Below your minimum energy for this load (${minE} ft-lb).`);
  if (state.shot.windZonesOn && Array.isArray(state.shot.windZones)) {
    warn.push(
      `Wind by distance: ${state.shot.windZones.map((z, i) => `${ZONE_NAMES[i].toLowerCase()} ${windLabel(num(z.mph) || 0)} from ${degToClock(num(z.fromDeg) || 0)} o'clock`).join(', ')} (${S().windUnit}). Brackets below are for one wind all the way.`,
    );
  }
  if (!hold && trackingOf(gun) !== 1) warn.push(`Elevation dial corrected for your turret's ${fmt(trackingOf(gun) * 100, 1)}% tracking.`);
  if (res.coldBore) {
    const r2 = (v) => fmt(Math.abs(radTo(rtu, v)), rd + 1);
    warn.unshift(
      `Cold-bore correction applied (first shot today): your cold-bore shots land ${r2(res.coldBore.upRad)} ${rtu} ${res.coldBore.upRad >= 0 ? 'high' : 'low'} and ${r2(res.coldBore.rightRad)} ${rtu} ${res.coldBore.rightRad >= 0 ? 'right' : 'left'} on average (${res.coldBore.n} shots). Turn it off on the Hit rates page.`,
    );
  }
  if (res.shift)
    warn.push(`Setup "${res.shift.name}" applied (${fmtSigned(res.shift.upIn)} up, ${fmtSigned(res.shift.rightIn)} right at 100 ${metric() ? 'm' : 'yd'}).`);

  const tMph = (num(state.shot.targetMph) || 0) * (state.shot.targetDir === 'L' ? -1 : 1);
  const lead = leadRad(tMph, row.time, rangeM);
  const leadHold = retHold(gun, lead);
  const totalWind = retHold(gun, row.windRad + lead);
  const rstyle = o.reticleStyle || 'hash';
  const bdc = { dot: o.bdcDot, ring: o.bdcRing, arc: o.bdcArc, marks: o.bdcMarks };
  // A BDC is held, not dialed: the turret is only for the zero.
  const holdElev = !!state.shot.holdElev || rstyle === 'bdc';
  const bdcText = rstyle === 'bdc' ? bdcPhrase(bdc, elevHold) : '';
  const leadHtml = lead
    ? `${moverBanner(lead)}<div class="lead"><b>Lead ${dirLabel(lead, 'R', 'L')} ${fmt(Math.abs(leadHold), rd)} ${rtu}</b> (${fmt((Math.abs(Math.tan(lead)) * rangeM) / 0.3048, 1)} ft ahead, ${fmt(Math.abs(tMph), 0)} mph target).
        Wind + lead: <b>${dirLabel(row.windRad + lead, 'R', 'L')} ${fmt(Math.abs(totalWind), rd)} ${rtu}</b> — hold it, don't dial it.</div>`
    : '';
  const reticle = `<div class="reticle-box">
      ${reticleSvg({ units: rtu, elev: holdElev ? elevHold : split ? split.hold : 0, wind: totalWind, style: rstyle, bdc })}
      <div class="reticle-side">
        <div class="lbl">What you see in the scope</div>
        <p class="small aim-words"><b>${esc(aimWords(rtu, totalWind, holdElev ? elevHold : split ? split.hold : 0, rtu === 'MOA' ? 0.15 : 0.05))}</b>${
          lead ? `<br><span class="warn-text">Includes lead for the moving target.</span>` : ''
        }</p>
        ${o.reticle ? `<p class="small"><b>${esc(o.reticle)}</b> <span class="muted">(simplified)</span></p>` : ''}
        ${bdcText ? `<p class="over-hold small">${esc(bdcText)}</p>` : ''}
        ${rstyle === 'bdc' ? markRangesHtml(gun, load) : ''}
        ${rstyle === 'bdc' && !String(o.bdcMarks || '').trim() ? `<p class="small muted">Enter the BDC holdover marks on the rifle page to see them here.</p>` : ''}
        <p class="small muted">${holdElev ? 'Holding elevation and wind in the reticle.' : split ? `Dial U ${fmt(elev, d)} ${tu} (top of the turret), then hold ${fmt(split.hold, rd)} ${rtu} over, plus wind${lead ? ' and lead' : ''}.` : `Dial ${row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(elev), d)} ${tu}, then hold wind${lead ? ' and lead' : ''}.`}</p>
        ${rstyle === 'bdc' ? '' : `<label class="check small"><input type="checkbox" data-action="hold-elev" ${holdElev ? 'checked' : ''}> Hold elevation too (no dialing)</label>`}
      </div>
    </div>`;

  const wdir = dirLabel(row.windRad, 'R', 'L');
  const lu = holdUnit();
  const upLen = holdLen(row.elevRad, rangeM);
  const windLen = holdLen(row.windRad, rangeM);
  const upMoa = radTo('MOA', row.elevRad);
  const phrase = hold ? dotPhrase(o, upMoa) : '';
  const solBlocks = hold
    ? `<div class="sol">
      <div class="big">
        <div class="lbl">Hold</div>
        <div class="val">${fmtHold(Math.abs(upLen))} <small>${lu} ${upLen >= 0 ? 'high' : 'low'}</small></div>
        <div class="sub">${fmt(Math.abs(upMoa), 1)} MOA ${upLen >= 0 ? 'up' : 'down'} at ${fmt(mToRange(rangeM, ru()), 0)} ${ru()}</div>
      </div>
      <div class="big">
        <div class="lbl">Wind</div>
        <div class="val">${Math.abs(windLen) < 0.05 ? '0' : `${wdir} ${fmtHold(Math.abs(windLen))}`} <small>${lu}</small></div>
        <div class="sub">${fmt(Math.abs(radTo('MOA', row.windRad)), 1)} MOA ${wdir === 'R' ? 'right' : wdir === 'L' ? 'left' : ''}</div>
      </div>
    </div>
    ${phrase ? `<p class="over-hold">${esc(phrase)}</p>` : ''}`
    : '';
  const holdReticle = hold
    ? `<div class="reticle-box">
      ${o.kind === 'dot' ? dotSvg({ dotMoa: o.dotMoa, ringMoa: o.ringMoa, elev: upMoa, wind: radTo('MOA', row.windRad + lead) }) : reticleSvg({ units: rtu, elev: elevHold, wind: totalWind })}
      <div class="reticle-side">
        <div class="lbl">What you see in the ${o.kind === 'dot' ? 'sight' : 'scope'}</div>
        <p class="small aim-words"><b>${esc(
          o.kind === 'dot'
            ? aimWords('MOA', radTo('MOA', row.windRad + lead), upMoa, (num(o.dotMoa) || 2) / 2).replace('Crosshair', 'Dot')
            : aimWords(rtu, totalWind, elevHold, rtu === 'MOA' ? 0.15 : 0.05),
        )}</b>${lead ? `<br><span class="warn-text">Includes lead for the moving target.</span>` : ''}</p>
        <p class="small muted">${o.kind === 'dot' ? 'Holding elevation and wind with the dot: no dialing during a string.' : 'Holding elevation and wind in the reticle: no turrets to dial.'}${o.kind === 'dot' && !num(o.dotMoa) ? ' Enter the dot size on the rifle page to draw it to scale.' : ''}</p>
      </div>
    </div>`
    : '';
  return `
    ${
      hold
        ? `${solBlocks}${leadHtml}${bracketsLine(row, rtu, rd, rangeM)}${holdReticle}`
        : `<div class="sol">
      ${
        rstyle === 'bdc'
          ? `<div class="big">
        <div class="lbl">Hold</div>
        <div class="val">${fmt(Math.abs(elevHold), 1)} <small>${rtu} ${elevHold >= 0 ? 'high' : 'low'}</small></div>
        <div class="sub">BDC: hold on the marks, dial only to zero${bdcShort(bdc, elevHold) ? ` · ${esc(bdcShort(bdc, elevHold))}` : ''}</div>
      </div>
      <div class="big">
        <div class="lbl">Wind</div>
        <div class="val">${dirLabel(row.windRad + lead, 'R', 'L')} ${fmt(Math.abs(totalWind), rd)} <small>${rtu}</small></div>
        <div class="sub">hold in the reticle</div>
      </div>`
          : `<div class="big">
        <div class="lbl">Elevation</div>
        <div class="val">${row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(elev), d)} <small>${tu}</small></div>
        <div class="sub">${split ? `top of the turret (${elevClicks} clicks) · <b>then hold over ${fmt(split.hold, rd)} ${rtu}</b>` : `${elevClicks} clicks ${row.elevRad >= 0 ? 'up' : 'down'}${rtu !== tu ? ` · hold ${fmt(Math.abs(elevHold), rd)} ${rtu}` : ''}`}</div>
      </div>
      <div class="big">
        <div class="lbl">Wind</div>
        <div class="val">${wdir} ${fmt(Math.abs(wind), d)} <small>${tu}</small></div>
        <div class="sub">${windClicks} clicks ${wdir === 'R' ? 'right' : wdir === 'L' ? 'left' : ''} · hold ${fmt(Math.abs(windHold), rd)} ${rtu}</div>
      </div>`
      }
    </div>
    ${leadHtml}
    ${bracketsLine(row, rtu, rd)}
    ${reticle}`
    }
    <div class="facts">
      <span>Each 1 ${S().windUnit} full value: <b>${
        hold
          ? `${fmt(holdLen(row.windPerMphRad, rangeM) * (S().windUnit === 'm/s' ? 2.23694 : 1), 2)} ${lu}`
          : `${fmt(perMph * (S().windUnit === 'm/s' ? 2.23694 : 1), rd + 1)} ${rtu}`
      }</b></span>
      <span>Drop ${fmt(row.dropM / 0.0254, 1)} in · drift ${fmt(Math.abs(row.windM) / 0.0254, 1)} in ${dirLabel(row.windM, 'R', 'L')}</span>
      <span>${fmt(row.velocityFps, 0)} fps · ${fmt(row.energyFtLb, 0)} ft-lb · ${fmt(row.time, 2)} s</span>
      <span>MV ${fmt(res.muzzleVelocityFps, 0)} fps · DA ${fmt(res.air.densityAltitudeFt, 0)} ft${res.bcBands ? ` · BC ${fmt(bandBcAt(res.bcBands, row.velocityFps), 3)} here (speed bands)` : ''}</span>
      ${
        Math.abs(res.aeroJumpRad || 0) > 1e-6
          ? `<span>Aero jump: crosswind moves impact ${fmt(Math.abs(radTo(rtu, res.aeroJumpRad)), rd + 1)} ${rtu} ${res.aeroJumpRad > 0 ? 'up' : 'down'} (in the elevation above)</span>`
          : ''
      }
    </div>
    ${
      dope
        ? `<div class="dope-hit">Your DOPE at ${fmt(mToRange(dope.rangeM, ru()), 0)} ${ru()}: <b>${esc(dope.elev)} ${esc(dope.units)}</b>${dope.wind ? `, wind ${esc(dope.wind)}` : ''} <span class="muted">(${esc(dope.date || '')}${dope.conditions?.densityAltitudeFt !== undefined ? `, DA ${Math.round(dope.conditions.densityAltitudeFt)} ft` : ''})</span></div>`
        : otherDope
          ? `<div class="dope-hit dope-other">DOPE at ${fmt(mToRange(otherDope.rangeM, ru()), 0)} ${ru()} shot ${store.dopeSetup(otherDope) ? `with ${esc(store.dopeSetup(otherDope))}` : 'as zeroed'}: ${esc(otherDope.elev)} ${esc(otherDope.units)}. Not the setup picked now, so don't dial it.</div>`
          : ''
    }
    ${warn.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
    <div class="row">
      <button class="btn" data-action="dope-from-shot">Save to DOPE</button>
      <a class="btn" href="#card">Range card</a>
    </div>`;
}

/** Wind brackets; with lenAtM (a red dot or digital scope) as a length at the target. */
function bracketsLine(row, rtu, rd, lenAtM) {
  if (!row.windBrackets?.length) return '';
  const deg = num(state.shot.windFromDeg) || 0;
  const cross = Math.abs(Math.sin((deg * Math.PI) / 180));
  return `<div class="brackets">
    <div class="lbl">Wind brackets · from ${degToClock(deg)} o'clock${cross < 0.26 ? ' (mostly head/tail wind)' : ''}</div>
    <div class="bracket-row">${row.windBrackets
      .map((b) => {
        const v = lenAtM ? holdLen(b.windRad, lenAtM) : radTo(rtu, b.windRad) * retScale(selected().gun);
        const on = Math.abs(b.mph - (num(state.shot.windMph) || 0)) < 0.05;
        return `<div class="${on ? 'on' : ''}"><small>${windLabel(b.mph)} ${S().windUnit}</small><b>${dirLabel(b.windRad, 'R', 'L')} ${lenAtM ? fmtHold(Math.abs(v)) : fmt(Math.abs(v), rd)}</b></div>`;
      })
      .join('')}</div>
    ${lenAtM ? `<div class="small muted">${holdUnit()} at the target</div>` : ''}
  </div>`;
}

export function backupBanner() {
  if (ui.saveFailed) {
    return `<div class="card banner important bad-banner no-print" role="alert">
      <div><b>Storage full: changes are not being saved</b><div class="muted small">Back up now so nothing is lost, then free space: Settings → Backup.</div></div>
      <button class="btn primary small" data-action="share-backup">Back up</button>
    </div>`;
  }
  const used = store.storageUsed();
  if (used.share > 0.8) {
    return `<div class="card banner important no-print">
      <div><b>Storage ${Math.round(used.share * 100)}% full</b><div class="muted small">Back up, then free space in Settings → Backup before the phone stops saving changes.</div></div>
      <a class="btn small" href="#settings">Settings</a>
    </div>`;
  }
  if (!store.shouldRemindBackup(state)) return '';
  const last = state.meta.lastBackupAt;
  const what = store.importantUnbacked(state) ? state.meta.importantWhat : '';
  return `<div class="card banner no-print${what ? ' important' : ''}">
    <div><b>Back up your data</b><div class="muted small">${
      what
        ? `${esc(what)} since your last backup. It's only on this phone until you back up.`
        : last
          ? `Changes since your last backup on ${esc(new Date(last).toLocaleDateString())}.`
          : 'Your rifles and DOPE are only on this phone and have never been backed up.'
    }</div></div>
    <button class="btn primary small" data-action="share-backup">Back up</button>
  </div>`;
}

// ---------- views ----------

/** Trigger view is the Shoot tab's default once setup is done, unless turned off. */
function quickOn() {
  return S().quickView ?? !!state.meta.setupDone;
}

export function viewShoot() {
  ensureSelection();
  if (quickOn() && selected().load) return viewQuick();
  const { gun, load } = selected();
  if (!gun || !load) {
    if (state.guns.length) {
      return `<div class="card empty"><h2>Add a load</h2><p>Your rifle needs a load (bullet, BC, muzzle velocity) before it can call a shot.</p><a class="btn primary" href="#load/${state.guns[0].id}/new">Add a load</a></div>`;
    }
    return welcomeNote() + noProfiles();
  }
  const c = state.conditions;
  const sh = state.shot;
  const air = safeAir();
  const az = num(sh.azimuthDeg);

  const mover = moverHtml();
  const later = [
    !forType('hunter') ? mover : '',
    !forType('prs', 'range') ? `<div class="card" id="shotlog">${shotLogHtml()}</div>` : '',
    !forType('prs', 'range') ? targetsCard() : '',
  ].join('');
  return `${backupBanner()}${welcomeNote()}${tourStrip()}
    <div class="row quick-bar">
      <button class="btn small" data-action="quick-view" data-on="1">Trigger view</button>
      ${talkButtons()}
      ${forType('prs') ? '<a class="btn small" href="#timer">Stage timer</a>' : ''}
      ${S().shooterType === 'hunter' ? '<a class="btn small" href="#hunts">Hunt log</a>' : ''}
    </div>
    <div class="card">
      <label class="full">Rifle · load ${profileSelect()}</label>
      ${mismatchHtml(gun, load)}${mvBadge(gun, load)}
      ${scopeSelect(gun)}
      ${shiftSelect(gun)}
      ${store.ammoLow(load) ? `<p class="warn-text small">Low on ammo: ${esc(load.ammo.onHand)} rounds of this load left. <a href="#ammo/${gun.id}/${load.id}">Ammo</a></p>` : ''}
    </div>

    <details class="card fold" data-remember="conditions" ${openAttr('conditions', !c.fetchedAt)}>
      <summary><h2>Conditions</h2><span class="muted small" id="cond-sum">${esc(conditionsSummary())}</span></summary>
      <div class="grid">
        <label>Temp ${tempLabel()}<input inputmode="decimal" data-bind="cond.temp" value="${esc(fmtIn(showTemp(num(c.tempF)), 1))}"></label>
        <label>Station pressure ${S().pressureUnit} ${tip('stationPressure')}<input inputmode="decimal" data-bind="cond.pressure" value="${esc(fmtIn(showPress(num(c.pressureInHg)), S().pressureUnit === 'hPa' ? 1 : 2))}"></label>
        <label>Humidity %<input inputmode="decimal" data-bind="cond.humidity" value="${esc(c.humidity ?? '')}"></label>
        <label>Latitude<input inputmode="decimal" data-bind="cond.latitude" value="${esc(fmtIn(num(c.latitude), 4))}"></label>
        <label>Ammo temp ${tempLabel()} ${tip('ammoTemp')}<input inputmode="decimal" data-bind="cond.ammoTemp" placeholder="same as air" value="${esc(Number.isFinite(ammoTempF()) ? fmtIn(showTemp(ammoTempF()), 0) : '')}"></label>
      </div>
      ${ammoTempHint(load)}
      <div class="hint" id="air">${air}</div>
      <div class="row">
        <button class="btn primary" data-action="weather">Get weather here</button>
        <label class="btn">Import Kestrel file<input type="file" accept=".csv,text/csv,text/plain" data-action="kestrel" hidden></label>
      </div>
      <div class="hint">${esc(conditionsSource())}</div>
      ${forType('hunter') ? `<div class="sun" id="sun">${sunHtml()}</div>` : ''}
    </details>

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
        <label class="check"><input type="checkbox" data-bind="shot.spinDrift" ${sh.spinDrift !== false ? 'checked' : ''}> Spin drift ${tip('spinDrift')}</label>
        <label class="check"><input type="checkbox" data-bind="shot.aeroJump" ${sh.aeroJump !== false ? 'checked' : ''}> Aero jump ${tip('aeroJump')}</label>
        <label class="check"><input type="checkbox" data-bind="shot.coriolis" ${sh.coriolis ? 'checked' : ''}> Coriolis ${tip('coriolis')}</label>
      </div>
      ${forType('hunter') ? mover : ''}
    </div>

    <div class="card solution" id="solution">${solutionHtml()}</div>
    ${forType('prs', 'range') ? `<div class="card" id="shotlog">${shotLogHtml()}</div>${targetsCard()}` : ''}
    <details class="card fold more" data-remember="more" ${openAttr('more', false)}>
      <summary><h2>More tools</h2><span class="muted small">${esc(moreSummary())}</span></summary>
      <div class="row"><a class="btn small" href="#map">Map ranging</a><a class="btn small" href="#hunts">Hunt log</a><a class="btn small" href="#timer">Stage timer</a><a class="btn small" href="#card">Range card</a></div>
      ${later}
      ${wezCard()}
      ${spotCard()}
    </details>`;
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
        <label>Wind from (°, 0 = head-on) ${tip('windClock')}<input inputmode="decimal" data-bind="shot.windFrom" value="${esc(fmtIn(num(sh.windFromDeg), 0))}"></label>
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
export const flagMph = (angleDeg) => Math.min(Math.max(angleDeg, 0), 90) / 4;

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

export function fmtIn(v, d) {
  return Number.isFinite(v) ? String(Number(v.toFixed(d))) : '';
}

export function safeAir() {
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

function ammoTempHint(load) {
  const at = ammoTempF();
  if (!Number.isFinite(at)) return '';
  if (!(num(load?.mvTempSensitivity) && Number.isFinite(num(load?.mvTempF))))
    return '<p class="hint warn-text">This load has no powder temperature sensitivity set (Edit load → Muzzle velocity), so ammo temperature changes nothing yet.</p>';
  const v = muzzleVelocityFps(load, at);
  return `<p class="hint">Muzzle velocity at ${fmt(showTemp(at), 0)} ${tempLabel()} ammo: <b>${fmt(v, 0)} fps</b>. Clears itself after 12 hours.</p>`;
}

function conditionsSummary() {
  const c = state.conditions;
  const t = num(c.tempF);
  const p = num(c.pressureInHg);
  const parts = [];
  if (Number.isFinite(t)) parts.push(`${fmt(showTemp(t), 0)} ${tempLabel()}`);
  if (Number.isFinite(p)) parts.push(`${fmt(showPress(p), S().pressureUnit === 'hPa' ? 0 : 2)} ${S().pressureUnit}`);
  if (Number.isFinite(num(c.humidity))) parts.push(`${fmt(num(c.humidity), 0)}% RH`);
  if (Number.isFinite(ammoTempF())) parts.push(`ammo ${fmt(showTemp(ammoTempF()), 0)} ${tempLabel()}`);
  parts.push(c.fetchedAt ? ago(c.fetchedAt) : 'by hand');
  return parts.join(' · ');
}

/** 'open' if the card was left open (or, never touched, when it should start open). */
function openAttr(key, dflt) {
  const v = (S().openCards || {})[key];
  return (v ?? dflt) ? 'open' : '';
}

export function conditionsSource() {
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

export function refreshDerived() {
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
  const cs = document.getElementById('cond-sum');
  if (cs) cs.textContent = conditionsSummary();
}

export function refreshTargets() {
  const list = document.getElementById('target-list');
  if (list) list.innerHTML = targetListHtml();
}

// ---------- spotting corrections ----------

// Where the last shot hit compared with the aim point. Kept while the app
// is open, not saved.
export const spot = { up: '', upDir: 'high', side: '', sideDir: 'left', units: '' };

// ---------- hit probability ----------

const WEZ_DEFAULTS = { widthIn: 12, heightIn: 18, windPm: 2, rangePm: 5, groupMoa: 1, mvSd: '' };
export const wezSet = () => ({ ...WEZ_DEFAULTS, ...(S().wez || {}) });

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
  const shownW = (k) => ((k === 'widthIn' || k === 'heightIn') && Number.isFinite(num(w[k])) ? fmtIn(showLen(num(w[k])), 1) : w[k]);
  const inp = (k, label, help = '') =>
    `<label>${label}<input inputmode="decimal" data-wez="${k}" value="${esc(shownW(k))}">${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  return `<details class="card" id="wez" ${S().wezOpen ? 'open' : ''}>
    <summary data-action="wez-toggle"><h2>Hit probability</h2> ${tip('hitProbability')}</summary>
    <div class="grid">
      ${inp('widthIn', `Target width (${lenLabel()})`)}
      ${inp('heightIn', `Target height (${lenLabel()})`)}
      ${inp('windPm', `Wind call ± (${S().windUnit})`, 'How far off your calls usually are')}
      ${inp('rangePm', `Range ± (${ru()})`, 'Laser: 1–5. Map or guess: 20+')}
      ${inp('groupMoa', 'Your group (MOA)', '5-shot group size from the position you shoot')}
      ${inp('mvSd', 'MV SD (fps)', 'Blank: newest chrono session')}
    </div>
    <div id="wez-out">${S().wezOpen ? wezOutHtml() : ''}</div>
  </details>`;
}

export function wezOutHtml() {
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
    <p class="hint">An estimate, not a promise: it assumes each error is random and you aim at the center. Velocity SD ${fmt(mv.sd, 1)} fps (${esc(mv.from)}). Compare with your real first-round hit rates (Record the shot → Getting better).</p>`;
}

// ---------- range-session log ----------

export function shotLogHtml() {
  const { gun } = selected();
  if (!gun) return '';
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const todays = (gun.shots || []).filter((x) => x.date === todayKey);
  const hits = todays.filter((x) => x.hit).length;
  const cold = store.nextShotCold(gun);
  const t = state.targets.find((x) => x.id === state.shot.targetId);
  const last = [...todays].sort((a, b) => String(a.at).localeCompare(String(b.at))).pop();
  const missDir =
    last && !last.hit
      ? `<div class="miss-dir" role="group" aria-label="Where the miss went">
        <span class="muted small">Miss went:</span>
        ${[
          ['v', 'high', 'High'],
          ['v', 'low', 'Low'],
          ['h', 'left', 'Left'],
          ['h', 'right', 'Right'],
        ]
          .map(
            ([ax, d, t]) =>
              `<button class="btn small ${(ax === 'v' ? last.missV : last.missH) === d ? 'primary' : ''}" data-action="miss-dir" data-axis="${ax}" data-dir="${d}" aria-pressed="${(ax === 'v' ? last.missV : last.missH) === d}">${t}</button>`,
          )
          .join('')}
      </div>`
      : '';
  return `<div class="row space"><h2>Record the shot</h2><a class="btn small" href="#progress/${gun.id}">Getting better</a></div>
    <div class="row hitmiss">
      <button class="btn hit" data-action="shot-record" data-hit="1">Hit</button>
      <button class="btn miss" data-action="shot-record" data-hit="0">Miss</button>
    </div>
    ${missDir}
    <p class="hint">${cold ? '<b>Next shot is a cold-bore shot</b> (nothing fired with this rifle today). ' : ''}${
      todays.length
        ? `Today: ${todays.length} shot${todays.length === 1 ? '' : 's'}, ${hits} hit${hits === 1 ? '' : 's'}. <button class="btn small" data-action="shot-undo">Undo last</button>`
        : 'Records the range'
    }${todays.length ? '' : `${t ? `, target ${esc(t.name)}` : ''} and hold with the result, for first-round hit rates by distance.`}</p>
    ${coldOffsetForm(gun, todays)}`;
}

/** After a cold-bore shot: where did it land? Feeds the cold-bore correction. */
function coldOffsetForm(gun, todays) {
  const c = todays.find((x) => x.cold);
  if (!c || Number.isFinite(c.offUpRad)) return '';
  const rtu = gun.optic.reticleUnits || gun.optic.turretUnits;
  const sel = (k, a, b) => `<select data-cold="${k}" aria-label="${k === 'units' ? 'Units' : 'Direction'}"><option>${a}</option><option>${b}</option></select>`;
  return `<div class="cold-offset">
      <p class="small"><b>Where did the cold-bore shot land</b> compared with where you aimed? Measure it on the target or in the reticle (0 if centered). After ${store.COLD_BORE_MIN} cold-bore shots the app corrects your first shot each day.</p>
      <div class="grid three">
        <label>Up/down<input inputmode="decimal" data-cold="up" placeholder="0.2"></label>
        <label>&nbsp;${sel('updir', 'high', 'low')}</label>
        <label>Units${
          holdOptic(gun)
            ? `<select data-cold="units" aria-label="Units"><option value="in">${metric() ? 'cm' : 'inches'}</option><option>MOA</option></select>`
            : sel('units', rtu, rtu === 'MIL' ? 'MOA' : 'MIL')
        }</label>
        <label>Left/right<input inputmode="decimal" data-cold="right" placeholder="0.1"></label>
        <label>&nbsp;${sel('rightdir', 'right', 'left')}</label>
        <label>&nbsp;<button class="btn primary" data-action="cold-offset" data-shot="${c.id}">Save</button></label>
      </div>
    </div>`;
}

export function viewShots(gunId, { details = false } = {}) {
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
  const all = [...(gun.shots || [])].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const showAll = ui.shotsAll === gun.id;
  const recent = all.slice(0, showAll ? 200 : 10);
  return `${details ? '<details class="card fold"><summary><h2>Hit rates: all shots</h2></summary>' : '<div class="card">'}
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
    ${details ? '</details>' : '</div>'}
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
        ? `<div class="card"><h2>Cold-bore record</h2>${coldSummary(gun)}<ul class="log-list">${st.cold
            .slice(0, 20)
            .map(
              (x) =>
                `<li><div><b class="${x.hit ? 'hit-text' : 'warn-text'}">${x.hit ? 'Hit' : 'Miss'}</b> · ${fmt(mToRange(x.rangeM, ru()), 0)} ${ru()}${
                  x.held !== undefined
                    ? ` · held ${x.held >= 0 ? '↑' : '↓'}${esc(Math.abs(x.held))} ${esc(x.heldUnits || '')}${x.mark ? ` (${esc(x.mark)})` : ''}`
                    : x.elev !== undefined && x.elev !== ''
                      ? ` · dialed ${esc(x.elev)} ${esc(x.units || '')}`
                      : ''
                }<div class="muted small">${esc(x.date)}${x.target ? ` · ${esc(x.target)}` : ''} · ${esc(loadName(x.loadId))}${Number.isFinite(x.offUpRad) ? ` · landed ${offText(gun, x.offUpRad + (Number(x.coldUpRad) || 0), x.offRightRad + (Number(x.coldRightRad) || 0), x.rangeM)}` : ''}</div></div>${Number.isFinite(x.offUpRad) ? `<button class="btn small" data-action="cold-clear" data-gun="${gun.id}" data-shot="${x.id}" aria-label="Remove where this shot landed">✕</button>` : ''}</li>`,
            )
            .join('')}</ul></div>`
        : ''
    }
    <div class="card"><h2>Recent shots</h2>${all.length ? `<p class="muted small">${showAll || all.length <= 10 ? `All ${all.length}` : `Last 10 of ${all.length}`}, newest first.</p>` : ''}${
      recent.length
        ? `<ul class="log-list">${recent
            .map(
              (
                x,
              ) => `<li><div><b class="${x.hit ? 'hit-text' : 'warn-text'}">${x.hit ? 'Hit' : 'Miss'}</b> · ${fmt(mToRange(x.rangeM, ru()), 0)} ${ru()}${x.cold ? ' · cold bore' : ''}${x.target ? ` · ${esc(x.target)}` : ''}
              <div class="muted small">${esc(new Date(x.at).toLocaleString())}${x.logged ? ' · in log' : ''}</div></div>
              <button class="btn small danger" data-action="shot-delete" data-gun="${gun.id}" data-shot="${x.id}" aria-label="Delete shot">✕</button></li>`,
            )
            .join('')}</ul>${
            all.length > 10
              ? `<button class="btn small" data-action="shots-all" data-gun="${gun.id}">${showAll ? 'Show the last 10' : `Show all ${all.length}`}</button>`
              : ''
          }`
        : '<p class="muted">None yet.</p>'
    }</div>`;
}

function offText(gun, upRad, rightRad, rangeM) {
  if (holdOptic(gun)) {
    // A red dot or digital scope: as a length at the shot's range (or 100 yd/m).
    const r = rangeM > 0 ? rangeM : metric() ? 100 : 91.44;
    const lu = holdUnit();
    return `${fmtHold(Math.abs(holdLen(upRad, r)))} ${lu} ${upRad >= 0 ? 'high' : 'low'}, ${fmtHold(Math.abs(holdLen(rightRad, r)))} ${lu} ${rightRad >= 0 ? 'right' : 'left'}${rangeM > 0 ? '' : ` at 100 ${metric() ? 'm' : 'yd'}`}`;
  }
  const rtu = gun.optic.reticleUnits || gun.optic.turretUnits;
  const d = rtu === 'MIL' ? 2 : 1;
  return `${fmt(Math.abs(radTo(rtu, upRad)), d)} ${upRad >= 0 ? 'high' : 'low'}, ${fmt(Math.abs(radTo(rtu, rightRad)), d)} ${rightRad >= 0 ? 'right' : 'left'} ${rtu}`;
}

function coldSummary(gun) {
  const off = store.coldBoreOffset(gun);
  if (!off)
    return '<p class="hint">After a cold-bore shot, enter where it landed (under Hit / Miss on the Shoot tab). With 2 or more, the app corrects your first shot each day.</p>';
  const ready = off.n >= store.COLD_BORE_MIN;
  return `<p>Cold-bore shots land <b>${offText(gun, off.upRad, off.rightRad)}</b> on average (${off.n} shot${off.n === 1 ? '' : 's'}${off.n > 1 ? ', last 10 at most' : ''}).</p>
    <label class="check"><input type="checkbox" data-action="cold-apply" data-gun="${gun.id}" ${gun.coldBoreApply !== false ? 'checked' : ''}> Correct the first shot of each day${ready ? '' : ` (starts after ${store.COLD_BORE_MIN} shots)`}</label>`;
}

function spotCard() {
  const { gun } = selected();
  const rtu = gun.optic.reticleUnits || gun.optic.turretUnits;
  if (!spot.units) spot.units = holdOptic(gun) ? 'in' : rtu;
  const seg = (key, a, b, la, lb) => `<div class="seg">
      <button class="${spot[key] === a ? 'on' : ''}" data-action="spot-dir" data-key="${key}" data-val="${a}">${la}</button>
      <button class="${spot[key] === b ? 'on' : ''}" data-action="spot-dir" data-key="${key}" data-val="${b}">${lb}</button>
    </div>`;
  return `<details class="card spot" id="spot" ${spot.up || spot.side ? 'open' : ''}>
    <summary><h2>Missed? Correct from the impact</h2></summary>
    <p class="hint">Read where the shot hit compared with where you aimed (reticle or spotter), for the shot above.</p>
    <div class="grid">
      <label>Units<select data-spot="units">${[[rtu, rtu], ...(rtu === 'MIL' ? [['MOA', 'MOA']] : [['MIL', 'MIL']]), ['in', metric() ? 'cm' : 'inches']]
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
  const toAngle = (v) => (spot.units === 'in' ? Math.atan2(readLen(v) * 0.0254, rangeM) : toRad(spot.units, v));
  return { up: toAngle(up) * (spot.upDir === 'low' ? -1 : 1), right: toAngle(side) * (spot.sideDir === 'left' ? -1 : 1) };
}

/** Corrected hold, the wind speed that explains the miss, and the shot's row. */
export function spotCorrection() {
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

export function spotOutHtml() {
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
  const w = retHold(gun, c.windRad);
  // A miss only high or low says nothing about the wind.
  const wf = c.windFix && Math.abs(c.miss.right) > 1e-6 ? c.windFix : null;
  const hold = holdOptic(gun);
  const rangeM = num(state.shot.rangeM);
  const lu = holdUnit();
  const upNow = holdLen(c.row.elevRad, rangeM);
  const upNew = holdLen(c.elevRad, rangeM);
  const holdBlocks = `<div class="sol">
      <div class="big"><div class="lbl">New hold</div><div class="val">${fmtHold(Math.abs(upNew))} <small>${lu} ${upNew >= 0 ? 'high' : 'low'}</small></div>
        <div class="sub">was ${fmtHold(Math.abs(upNow))} ${lu} ${upNow >= 0 ? 'high' : 'low'}</div></div>
      <div class="big"><div class="lbl">New wind hold</div><div class="val">${dirLabel(c.windRad, 'R', 'L')} ${fmtHold(Math.abs(holdLen(c.windRad, rangeM)))} <small>${lu}</small></div>
        <div class="sub">was ${dirLabel(c.row.windRad, 'R', 'L')} ${fmtHold(Math.abs(holdLen(c.row.windRad, rangeM)))} ${lu}</div></div>
    </div>`;
  const bdcG = bdcOptic(gun);
  const bNow = retHold(gun, c.row.elevRad);
  const bNew = retHold(gun, c.elevRad);
  const bdcBlocks = `<div class="sol">
      <div class="big"><div class="lbl">New hold</div><div class="val">${fmt(Math.abs(bNew), 1)} <small>${rtu} ${bNew >= 0 ? 'high' : 'low'}</small></div>
        <div class="sub">${esc(bdcShort(bdcOf(gun), bNew) || '')} · was ${fmt(Math.abs(bNow), 1)}${bdcShort(bdcOf(gun), bNow) ? ` (${esc(bdcShort(bdcOf(gun), bNow))})` : ''}</div></div>
      <div class="big"><div class="lbl">New wind hold</div><div class="val">${dirLabel(c.windRad, 'R', 'L')} ${fmt(Math.abs(w), rd)} <small>${rtu}</small></div>
        <div class="sub">was ${dirLabel(c.row.windRad, 'R', 'L')} ${fmt(Math.abs(retHold(gun, c.row.windRad)), rd)}</div></div>
    </div>
    ${bdcPhrase(bdcOf(gun), bNew) ? `<p class="over-hold">${esc(bdcPhrase(bdcOf(gun), bNew))}</p>` : ''}`;
  return `${
    hold
      ? holdBlocks
      : bdcG
        ? bdcBlocks
        : `<div class="sol">
      <div class="big"><div class="lbl">New elevation</div><div class="val">${c.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(e), d)} <small>${tu}</small></div>
        <div class="sub">${elevMoveClicks ? `${Math.abs(elevMoveClicks)} clicks ${elevMoveClicks > 0 ? 'more up' : 'down'} from now` : 'no change'}</div></div>
      <div class="big"><div class="lbl">New wind hold</div><div class="val">${dirLabel(c.windRad, 'R', 'L')} ${fmt(Math.abs(w), rd)} <small>${rtu}</small></div>
        <div class="sub">was ${dirLabel(c.row.windRad, 'R', 'L')} ${fmt(Math.abs(retHold(gun, c.row.windRad)), rd)}</div></div>
    </div>`
  }
    ${
      wf
        ? `<p class="hint">That wind hold matches about <b>${windLabel(wf.mph)} ${S().windUnit} from ${degToClock(wf.fromDeg)} o'clock</b>. If the wind is steady, use it for the next targets.</p>`
        : ''
    }
    <p class="hint">One shot can be your own error: correct elevation fully only when you trust the shot, and confirm with a second.</p>
    <div class="row">
      ${wf ? '<button class="btn" data-action="spot-use-wind">Use that wind</button>' : ''}
      <button class="btn" data-action="spot-dope">Save the new ${bdcG || hold ? 'hold' : 'elevation'} to DOPE</button>
      <button class="btn" data-action="spot-clear">Clear</button>
    </div>`;
}

// ---------- saved targets ----------
// show move / delete buttons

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
    ${store.stageTargets(state, stage).length ? `<div class="row tight"><button class="btn small" data-action="targets-edit">${ui.editingTargets ? 'Done' : 'Reorder / delete'}</button><a class="btn small" href="#stagecard">Print stage card</a></div>` : ''}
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
          hold = `<b>${
            holdOptic(gun) || bdcOptic(gun)
              ? cardElev(gun, row.elevRad, d, row.rangeM)
              : `${row.elevRad >= 0 ? 'U' : 'D'} ${e > 0 ? cardElev(gun, row.elevRad, d) : fmt(Math.abs(e), d)}`
          }</b> · ${dirLabel(row.windRad, 'R', 'L')} ${holdOptic(gun) ? `${fmtHold(Math.abs(holdLen(row.windRad, row.rangeM)))} ${holdUnit()}` : fmt(Math.abs(w), rd)}${row.mach < 1.2 ? ' <span class="warn-dot" title="Transonic or slower">•</span>' : ''}`;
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
          ui.editingTargets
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

/**
 * The distance each BDC mark matches for this load, today: the range where
 * the hold (at the power in use) equals the mark. [{ name, short, v, yd|null }]
 */
export function bdcMarkRanges(gun, load) {
  const pts = bdcPoints(bdcOf(gun));
  if (!pts.length) return [];
  const yds = [];
  for (let y = 25; y <= 2000; y += 5) yds.push(y);
  let rows;
  try {
    rows = computeAt(
      yds.map((y) => y * 0.9144),
      gun,
      load,
      { ...state.shot, windMph: 0, windZonesOn: false, targetMph: 0 },
    ).rows;
  } catch {
    return [];
  }
  const holds = rows.map((r) => (r ? retHold(gun, r.elevRad) : null));
  // Past the near zero crossing: the hold grows with range from there.
  let start = 0;
  for (let i = 1; i < holds.length; i++) if (holds[i] !== null && holds[i] < holds[start]) start = i;
  return pts.map((p) => {
    let yd = null;
    for (let i = Math.max(start, 1); i < holds.length; i++) {
      const a = holds[i - 1];
      const b = holds[i];
      if (a === null || b === null) break;
      if ((a - p.v) * (b - p.v) <= 0 && b !== a) {
        yd = yds[i - 1] + ((p.v - a) / (b - a)) * 5;
        break;
      }
    }
    return { ...p, short: bdcShort(bdcOf(gun), p.v), yd };
  });
}

/** "dot 185 yd · shoe 300 · #1 455" for the reticle side and range card. */
export function markRangesHtml(gun, load) {
  const mr = bdcMarkRanges(gun, load);
  if (!mr.length) return '';
  const show = (yd) => (yd === null ? 'past 2000 yd' : `${Math.round(mToRange(yd * 0.9144, ru()) / 5) * 5} ${ru()}`);
  return `<p class="small mark-ranges"><b>Marks today${powerNote(gun) ? ` ${powerNote(gun)}` : ''}:</b> ${mr
    .map((m) => `${esc(m.short)} ${show(m.yd)}`)
    .join(' · ')}</p>`;
}
