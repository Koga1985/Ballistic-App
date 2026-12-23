// Printed and shared cards: the range card, small DOPE cards, the stage
// timer and stage cards.
import * as store from './store.js';
import { pointBlank, ethicalRange, zeroCrossings } from './hunting.js';
import { bdcShort, bdcPoints } from './reticle.js';
import { airProperties, standardAt } from './atmosphere.js';
import { degToClock } from './weather.js';
import { radTo, rangeToM, mToRange } from './units.js';
import { defaultCardRange, cartridgeFor } from './cartridges.js';
import { tip } from './ui-settings.js';
import {
  S,
  forType,
  bracketSpeedsMph,
  computeAt,
  dialElev,
  cardElev,
  travelSplit,
  holdOptic,
  bdcOptic,
  bdcOf,
  elevHead,
  retHold,
  powerNote,
  holdUnit,
  holdLen,
  fmtHold,
  windCell,
  dirLabel,
  ensureSelection,
  envFromConditions,
  zeroWith,
  setupText,
  setupLoad,
  activeShift,
  esc,
  fmt,
  fmtLen,
  fullValueBrackets,
  noProfiles,
  num,
  persist,
  profileSelect,
  ru,
  selected,
  showTemp,
  showWind,
  state,
  tempLabel,
  toast,
  ui,
  windLabel,
} from './ui-core.js';
import { dialNow, safeAir, markRangesHtml } from './ui-shoot.js';
import { rerender } from './app.js';

// ---------- range card ----------

export function viewCard() {
  ensureSelection();
  const { gun, load } = selected();
  if (!gun || !load) return noProfiles();
  const cd = cardSpan(gun, load);
  // Hunters get point-blank and ethical range first; other shooters only
  // see that card when the load has hunting limits set.
  const huntFirst = S().shooterType === 'hunter';
  const showHunting = forType('hunter') || num(load.vitalIn) > 0 || num(load.minVelocity) > 0 || num(load.minEnergy) > 0;
  return `
    <div class="card no-print">
      <label class="full">Rifle · load ${profileSelect()}</label>
      <div class="grid three">
        <label>From (${ru()})<input inputmode="decimal" data-bind="card.from" value="${esc(cd.from)}"></label>
        <label>To<input inputmode="decimal" data-bind="card.to" value="${esc(cd.to)}"></label>
        <label>Step<input inputmode="decimal" data-bind="card.step" value="${esc(cd.step)}"></label>
      </div>
      <p class="hint">Uses the conditions and wind on the Shoot tab. ${safeAir()} ${
        load.card
          ? `Span saved for this load. <button class="linkish" data-action="card-span-reset">Use the suggested span</button>`
          : 'Span suggested for this load: change it to keep your own.'
      }</p>
      <div class="row"><button class="btn" data-action="card-image">${navigator.canShare ? 'Share as image' : 'Save as image'}</button><button class="btn" data-action="print">Print / save PDF</button><a class="btn" href="#minicard">Small DOPE card</a>${
        gun.loads.length > 1 ? `<a class="btn" href="#cards/${gun.id}">Every load (${gun.loads.length})</a>` : ''
      }<a class="btn" href="#compare">Compare loads</a></div>
    </div>
    ${huntFirst ? huntingCard(gun, load) : ''}
    <div class="card">
      <h2 class="print-only">${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(load))}</h2>
      <div id="card-table">${cardTable()}</div>
    </div>
    ${zeroCard(gun, load)}
    ${showHunting && !huntFirst ? huntingCard(gun, load) : ''}`;
}

/**
 * Where this load crosses the line of sight with the current zero: e.g. a
 * 50 yd AR zero comes back through it near 200 yd. Either crossing can be
 * the zero, so offer to switch to the other one.
 */
function zeroCard(gun, load) {
  const zw = zeroWith(gun, load);
  if (zw) return zeroWithCard(gun, load, zw);
  const zeroYd = Number(load.zeroRange) || Number(gun.zeroRange) || 100;
  let c;
  try {
    c = zeroCrossings(gun, load, envFromConditions(), zeroYd);
  } catch {
    return '';
  }
  if (c.near === null) return '';
  const near = c.near;
  const far = c.far;
  const other = Math.abs(near - zeroYd) < Math.abs((far ?? 1e9) - zeroYd) ? far : near;
  const nice = (yd) => (ru() === 'm' ? Math.round(mToRange(yd * 0.9144, 'm')) : Math.round(yd));
  const show = (yd) => `${nice(yd)} ${ru()}`;
  const peak = c.peak && c.peak.inches > 0.05 ? ` Highest point ${fmt(c.peak.inches, 1)} in above the line of sight at ${show(c.peak.yd)}.` : '';
  const own = load.zeroRange ? 'this load' : 'the rifle';
  let body;
  if (other === null || other === undefined) {
    body = `<p>With your ${show(zeroYd)} zero the bullet doesn't come back through the line of sight before 800 yd.${peak}</p>`;
  } else if (Math.abs(other - zeroYd) < 15) {
    body = `<p>With your ${show(zeroYd)} zero the bullet only just reaches the line of sight, near ${show(other)}: the two crossings are almost the same.${peak}</p>`;
  } else {
    // Round the other crossing to the nearest 5 for the button.
    const otherYd = Math.round(other / 5) * 5;
    body = `<p>With your <b>${show(zeroYd)}</b> zero (from ${own}), the bullet crosses the line of sight at <b>${show(near)}</b> and again at <b>${show(far)}</b>.${peak}</p>
      <p class="hint">Zeroing at either one gives nearly the same path. If you confirm your zero at ${show(otherYd)}, set that as the load's zero so the app matches.</p>
      <div class="row"><button class="btn small" data-action="zero-set" data-yd="${otherYd}">Make ${show(otherYd)} this load's zero</button>${
        load.zeroRange
          ? `<button class="btn small" data-action="zero-set" data-yd="">Use the rifle's zero (${show(Number(gun.zeroRange) || 100)})</button>`
          : ''
      }</div>`;
  }
  return `<div class="card no-print"><h2>Zero crossings ${tip('zeroCross')}</h2>${body}<p class="muted small">Uses today's conditions, no wind.</p></div>`;
}

/** A load on another load's zero: where it crosses, and its offset. */
function zeroWithCard(gun, load, zw) {
  const nice = (yd) => `${Math.round(mToRange(yd * 0.9144, ru()))} ${ru()}`;
  let c = null;
  try {
    c = zeroCrossings(gun, zw.load, envFromConditions(), 100);
  } catch {
    /* too slow to reach: no crossings */
  }
  const { upIn, rightIn } = zw.shift;
  const cross =
    c && c.near !== null
      ? `It crosses the line of sight at ${nice(c.near)}${c.far !== null ? ` and ${nice(c.far)}` : ''}${c.peak ? `, peaking ${fmtLen(c.peak.inches, 1)} high at ${nice(c.peak.yd)}` : ''}.`
      : 'It stays below the line of sight all the way.';
  const off =
    upIn || rightIn
      ? `Your measured impact on that zero at ${nice(100)}: ${fmtLen(Math.abs(upIn), 1)} ${upIn < 0 ? 'low' : 'high'}, ${fmtLen(Math.abs(rightIn), 1)} ${rightIn < 0 ? 'left' : 'right'}. The holds include it.`
      : `<span class="warn-text">No impact measured yet:</span> shoot it at ${nice(100)} on that zero and enter where it hit (Edit load), since loads rarely hit the same spot.`;
  return `<div class="card no-print"><h2>Zero ${tip('zeroWith')}</h2>
    <p>This load is shot on the zero of <b>${esc(store.loadLabel(zw.zeroLoad))}</b>, without touching the scope. ${cross} (Before the measured impact below.)</p>
    <p class="small">${off}</p>
    <a class="btn small" href="#load/${gun.id}/${load.id}">Edit load</a></div>`;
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
      const zw = zeroWith(gun, load, env);
      const pb = pointBlank(gun, setupLoad(gun, zw ? zw.load : load), env, vital);
      const r = vital / 2;
      parts.push(`<p><b>Point-blank range, ${fmtLen(vital, 0)} vital zone</b></p>
        <ul class="facts-list">
          <li>With your ${zw ? `zero (from ${esc(store.loadLabel(zw.zeroLoad))}, before the measured impact)` : `${yd(Number(load.zeroRange) || Number(gun.zeroRange) || 100)} zero`}: hold dead-on from ${yd(pb.current.near ?? 0)} to <b>${yd(pb.current.far ?? 0)}</b>.</li>
          <li>Best zero: <b>${yd(pb.best.zeroYd)}</b> (${fmtLen(pb.best.heightAt100, 1)} high at ${yd(100)}). Then dead-on to <b>${yd(pb.best.far)}</b>, never more than ${fmtLen(r, 1)} high (peak at ${yd(pb.best.peak.yd)}).</li>
        </ul>`);
    }
    if (hasMin) {
      const er = ethicalRange(gun, setupLoad(gun, load), env);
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
  return `<div class="card"><h2>Hunting</h2>${parts.join('')}<p class="hint">Uses today's conditions, no wind${activeShift(gun) ? `, and the velocity of the setup picked on the Shoot tab (${esc(activeShift(gun).name)})` : ''}. Range card rows past your ethical range are struck through.</p></div>`;
}

// ---------- range card span, kept for each load ----------

/** Yards where the bullet slows to about 1,100 fps in today's air (no wind), or null past 1,500. */
function transonicYd(gun, load) {
  try {
    const yds = [];
    for (let y = 100; y <= 1500; y += 50) yds.push(y);
    const rows = computeAt(
      yds.map((y) => y * 0.9144),
      gun,
      load,
      { ...state.shot, windMph: 0, windZonesOn: false, lookAngleDeg: 0 },
    ).rows;
    const r = rows.find((x) => x.velocityFps < 1100);
    return r ? Math.round(r.rangeM / 0.9144) - 50 : null;
  } catch {
    return null;
  }
}

const niceM = (yd) => Math.max(5, Math.round((yd * 0.9144) / 5) * 5);

/** A span in the user's range unit: the load's own (converted if it was saved in the other unit) or a default for the load. */
function spanIn(saved, fallback) {
  if (saved && num(saved.to) > 0 && saved.unit) {
    if (saved.unit === ru()) return { from: saved.from, to: saved.to, step: saved.step };
    const conv = (v) => (ru() === 'm' ? niceM(num(v)) : Math.round(num(v) / 0.9144 / 5) * 5);
    return { from: conv(saved.from), to: conv(saved.to), step: conv(saved.step) };
  }
  return fallback;
}

/** The range card span for a load: what you set for it, or one that suits it. */
export function cardSpan(gun, load) {
  const subsonic = num(load?.muzzleVelocity) < 1125;
  const yd = defaultCardRange(subsonic, subsonic ? null : transonicYd(gun, load), cartridgeFor(gun?.caliber)?.name);
  const def = ru() === 'm' ? { from: niceM(yd.from), to: niceM(yd.to), step: niceM(yd.step) } : yd;
  return spanIn(load?.card, def);
}

/** The small DOPE card span: the load's own, or the range card's thinned to about 12 rows. */
export function miniSpan(gun, load) {
  const c = cardSpan(gun, load);
  const from = num(c.from);
  const to = num(c.to);
  let step = num(c.step);
  while ((to - from) / step + 1 > 12) step *= 2;
  return spanIn(load?.minicardSpan, { from: Math.max(from, step), to, step });
}

/** Save one edited value (from, to or step) of a load's span. */
export function setSpan(gun, load, which, key, value) {
  const cur = which === 'mini' ? miniSpan(gun, load) : cardSpan(gun, load);
  const next = { ...cur, [key]: Number.isFinite(num(value)) ? num(value) : value, unit: ru() };
  if (which === 'mini') load.minicardSpan = next;
  else load.card = next;
}

function cardRanges(gun, load) {
  const cd = cardSpan(gun, load);
  const from = num(cd.from);
  const to = num(cd.to);
  const step = num(cd.step);
  if (!(from >= 0 && to > from && step > 0)) return [];
  const out = [];
  for (let r = from; r <= to + 1e-9 && out.length < 200; r += step) out.push(r);
  return out;
}

export function cardTable(gun = selected().gun, load = selected().load, { hint = true } = {}) {
  if (!gun || !load) return '';
  const ranges = cardRanges(gun, load);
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
  const hold = holdOptic(gun);
  const bdc = bdcOptic(gun);
  const marks = bdc && bdcPoints(bdcOf(gun)).length > 0;
  let limitYd = null;
  try {
    limitYd = ethicalRange(gun, setupLoad(gun, load), envFromConditions())?.yd ?? null;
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
      const w = retHold(gun, r.windRad);
      const dope = store.dopeNear(load, r.rangeM, 2, gun);
      const other = dope ? null : store.dopeNear(load, r.rangeM, 2, gun, { anySetup: true });
      const beyond = limitYd !== null && r.rangeM / 0.9144 > limitYd + 0.5;
      const cls = `${r.mach < 0.9 ? 'sub' : r.mach < 1.2 ? 'trans' : ''}${beyond ? ' beyond' : ''}`;
      return `<tr class="${cls}">
        <td>${fmt(mToRange(r.rangeM, ru()), 0)}</td>
        <td><b>${cardElev(gun, r.elevRad, d, r.rangeM)}</b></td>
        ${hold ? '' : bdc ? (marks ? `<td>${esc(bdcShort(bdcOf(gun), retHold(gun, r.elevRad)))}</td>` : '') : `<td>${Math.round((travelSplit(gun, r.elevRad)?.dial ?? e) / click)}</td>`}
        <td>${windMph ? `${dirLabel(r.windRad, 'R', 'L')} ${hold ? fmtHold(Math.abs(holdLen(r.windRad, r.rangeM))) : fmt(Math.abs(w), rd)}` : '–'}</td>
        ${(fv[i] || []).map((b) => `<td>${windCell(gun, b.rad, r.rangeM, rd)}</td>`).join('')}
        <td>${fmt(r.velocityFps, 0)}</td>
        <td>${fmt(r.energyFtLb, 0)}</td>
        <td>${fmt(r.time, 2)}</td>
        <td>${dope ? `<b>${esc(dope.elev)}</b>` : other ? `<span class="dope-other">${esc(other.elev)} (${esc(store.dopeSetup(other) || 'as zeroed')})</span>` : ''}</td>
      </tr>`;
    })
    .join('');
  return `<p class="setup-line${activeShift(gun) ? ' on' : ''}">${esc(setupText(gun))}${powerNote(gun) ? ` · reticle holds ${esc(powerNote(gun))}` : ''}</p>
    ${bdc ? markRangesHtml(gun, load) : ''}
    <div class="table-wrap"><table class="card-table">
    <thead><tr><th>${ru()}</th>${hold ? `<th>Hold ${holdUnit()}</th>` : bdc ? `<th>Hold ${rtu}</th>${marks ? '<th>Hold on</th>' : ''}` : `<th>Elev ${tu}</th><th>Clicks</th>`}<th>Wind now${windMph ? ` @${fmt(showWind(windMph), 0)}` : ''}</th>${bracketSpeedsMph()
      .map((m) => `<th>${windLabel(m)} ${S().windUnit}</th>`)
      .join('')}<th>fps</th><th>ft-lb</th><th>TOF</th><th>DOPE</th></tr></thead>
    <tbody>${body}</tbody></table></div>
    ${hint ? cardHint(gun) : ''}`;
}

/** What the range card's columns mean (once per page). */
function cardHint(gun) {
  const o = gun.optic;
  const tu = o.turretUnits;
  const rtu = o.reticleUnits || tu;
  if (bdcOptic(gun))
    return `<p class="hint">BDC reticle: hold elevation in the reticle, dial only to zero. "Hold ${rtu}" is how far above the target to hold (↑), at ${
      o.focalPlane === 'SFP' ? `${o.powerNow || o.calibratedMag || 'the calibrated'}× (second focal plane)` : 'any power'
    }. "Hold on" names the mark: dot = bottom of the center dot, shoe = bottom of the horseshoe, #2 = holdover mark 2, #2–3 = between marks 2 and 3, #4+ = past mark 4. Wind columns: ${rtu} hold for a full-value wind at each speed. Shaded rows: transonic (orange) and subsonic (red).</p>`;
  if (holdOptic(gun))
    return `<p class="hint">Holds are ${holdUnit() === 'cm' ? 'centimeters' : 'inches'} at the target for your ${o.kind === 'dot' ? 'red dot' : 'scope (no turrets to dial)'}: ↑ hold high, ↓ hold low. Wind columns: hold for a full-value (3 or 9 o'clock) wind at each speed, without spin drift; "Wind now" uses the Shoot tab's wind and includes spin drift. Shaded rows: transonic (orange) and subsonic (red). DOPE column: your saved elevation at that range (in ${tu}), shot with the setup picked now.</p>`;
  return `<p class="hint">Wind columns: ${rtu} hold for a full-value (3 or 9 o'clock) wind at each speed, without spin drift; "Wind now" uses the Shoot tab's wind and includes spin drift. Shaded rows: transonic (orange) and subsonic (red).${num(o.maxElevation) > 0 ? ` "45.0+2.3" means dial ${tu} to the top of the turret (${o.maxElevation}), then hold the rest (${rtu}) in the reticle.` : ''} DOPE column: your saved elevation at that range, shot with the setup picked now; grey with a name in brackets means it was shot with another setup (suppressor on or off), so the holds differ.</p>`;
}

/** A range card for every load of a rifle, one after another (one per printed page). */
export function viewAllCards(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  if (!gun.loads.length) return `<div class="card"><h2>No loads yet</h2><a class="btn primary" href="#load/${gun.id}/new">Add a load</a></div>`;
  return `
    <div class="card no-print">
      <div class="row space"><h2>Every load: ${esc(store.gunLabel(gun))}</h2><a class="btn small" href="#card">← Card</a></div>
      <p class="hint">One range card per load, each with its own ranges (set on the Card tab), today's conditions and the Shoot tab's wind. ${safeAir()} Printing puts each load on its own page.</p>
      ${cardHint(gun)}
      <div class="row"><button class="btn primary" data-action="print">Print / save PDF</button><a class="btn" href="#minicard">Small DOPE cards</a></div>
      <nav class="chips">${gun.loads.map((l) => `<a class="btn small" href="#card-${l.id}">${esc(store.loadLabel(l))}</a>`).join('')}</nav>
    </div>
    ${gun.loads
      .map(
        (l) => `<div class="card load-card" id="card-${l.id}">
      <div class="row space"><h2>${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(l))}</h2><button class="btn small no-print" data-action="card-open" data-gun="${gun.id}" data-load="${l.id}">Open</button></div>
      <p class="muted small">${esc(`${l.weight ? `${l.weight} gr · ` : ''}${Number(l.muzzleVelocity) ? `${Math.round(Number(l.muzzleVelocity))} fps · ` : ''}BC ${l.bc} ${l.dragModel || ''}`)}</p>
      ${cardTable(gun, l, { hint: false })}
    </div>`,
      )
      .join('')}`;
}

// ---------- small DOPE cards ----------

const CARD_SIZES = {
  cap: { label: 'Scope cap (2.25 × 1.5 in)', w: 2.25, h: 1.5 },
  stock: { label: 'Stock / business card (3.5 × 2 in)', w: 3.5, h: 2 },
  wrist: { label: 'Wrist coach (4.5 × 3 in)', w: 4.5, h: 3 },
  index: { label: 'Index card (5 × 3 in)', w: 5, h: 3 },
};
const DA_COLUMNS = [0, 2500, 5000, 7500];

export function viewMiniCard() {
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
        <label>From (${ru()})<input inputmode="decimal" data-minicard="from" value="${esc(miniSpan(gun, load).from)}"></label>
        <label>To<input inputmode="decimal" data-minicard="to" value="${esc(miniSpan(gun, load).to)}"></label>
        <label>Step<input inputmode="decimal" data-minicard="step" value="${esc(miniSpan(gun, load).step)}"></label>
      </div>
      <div class="grid">
        <label>Copies per page${sel('copies', m.copies, [
          [1, '1'],
          [2, '2'],
          [4, '4'],
          [6, '6'],
        ])}</label>
      </div>
      ${
        gun.loads.length > 1
          ? `<label class="check"><input type="checkbox" data-minicard="allLoads" ${m.allLoads ? 'checked' : ''}> A card for every load of this rifle (${gun.loads.length}): each uses its own ranges</label>`
          : ''
      }
      <p class="hint">Wind columns are full-value (3 or 9 o'clock) holds at your bracket speeds (Settings). Print at 100% scale ("Actual size", not "Fit to page") so the card comes out the real size, then cut on the lines.</p>
      <div class="row"><button class="btn primary" data-action="print">Print / save PDF</button><a class="btn" href="#card">Back to range card</a></div>
    </div>
    <div id="minicard-sheet">${miniCards()}</div>`;
}

function miniCardRanges(gun, load) {
  const m = miniSpan(gun, load);
  const from = num(m.from);
  const to = num(m.to);
  const step = num(m.step);
  if (!(from > 0 && to >= from && step > 0)) return [];
  const out = [];
  for (let r = from; r <= to + 1e-9 && out.length < 40; r += step) out.push(r);
  return out;
}

export function miniCards() {
  const { gun, load } = selected();
  if (!S().minicard.allLoads || !gun) return miniCardsFor(gun, load);
  return gun.loads.map((l) => miniCardsFor(gun, l)).join('');
}

/** Small DOPE cards (the set number of copies) for one load. */
function miniCardsFor(gun, load) {
  const m = S().minicard;
  const size = CARD_SIZES[m.size] || CARD_SIZES.stock;
  const ranges = miniCardRanges(gun, load);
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
        ...cols.map((c) => (c[i] ? cardElev(gun, c[i].elevRad, d, rangesM[i]) : '–')),
        ...(wind[i] || []).slice(0, speeds.length).map((b) => windCell(gun, b.rad, rangesM[i], rd)),
      ]);
      sub = bdcOptic(gun)
        ? `BDC hold ${rtu} by DA · wind ${rtu} full value, ${S().windUnit}`
        : holdOptic(gun)
          ? `hold ${holdUnit()} by DA · wind ${holdUnit()} full value, ${S().windUnit}`
          : `elev ${tu} by DA · wind ${rtu} full value, ${S().windUnit}`;
    } else {
      const res = computeAt(rangesM, gun, load, { ...shotFv, windMph: 0, windZonesOn: false });
      const wind = fullValueBrackets(rangesM, gun, load).map((w) => w.slice(0, speeds.length));
      head = [ru(), holdOptic(gun) || bdcOptic(gun) ? 'Hold' : 'Elev', ...speeds.map((x) => `W${windLabel(x)}`)];
      rows = ranges.map((r, i) => [
        fmt(r, 0),
        res.rows[i] ? cardElev(gun, res.rows[i].elevRad, d, rangesM[i]) : '–',
        ...(wind[i] || []).map((b) => windCell(gun, b.rad, rangesM[i], rd)),
      ]);
      const a = airProperties(env);
      sub = `DA ${fmt(a.densityAltitudeFt, 0)} ft · ${fmt(showTemp(env.tempF), 0)}${tempLabel()} · ${holdOptic(gun) ? `hold ${holdUnit()}` : bdcOptic(gun) ? `BDC hold ${rtu}` : tu} · wind ${S().windUnit}`;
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
      <div class="mc-sub">${esc(setupText(gun))}</div>
      <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c, j) => `<td${j === 1 && m.layout !== 'da' ? ' class="b"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </div>`;
  const copies = Math.max(1, Math.min(6, Number(m.copies) || 1));
  return `${tooSmall ? '<p class="warn no-print">Too many rows for this card: the text will be tiny. Use a bigger step or a bigger card.</p>' : ''}
    <div class="minicard-page">${Array.from({ length: copies }, () => one).join('')}</div>`;
}

// ---------- stage timer ----------

const TIMER_DEFAULTS = { par: '', delayMin: 2, delayMax: 4, random: true };
export const timerSet = () => ({ ...TIMER_DEFAULTS, ...(S().timer || {}) });

// The run in progress: { phase: 'delay'|'running', startAt, parAt, shots: [{ targetId, target, rangeM, hit, t }] }

function beep(freq = 2000, ms = 250, at = 0) {
  if (!ui.audio) return;
  const t0 = ui.audio.currentTime + at;
  const osc = ui.audio.createOscillator();
  const gain = ui.audio.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.5, t0 + 0.01);
  gain.gain.setValueAtTime(0.5, t0 + ms / 1000 - 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
  osc.connect(gain).connect(ui.audio.destination);
  osc.start(t0);
  osc.stop(t0 + ms / 1000 + 0.02);
}

export function viewTimer() {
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
  const running = !!ui.timerRun;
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
              <button class="btn small danger" data-action="timer-run-delete" data-run="${r.id}" aria-label="Delete run">✕</button></li>`,
          )
          .join('')}</ul></div>`
        : ''
    }`;
}

function timerClockText() {
  if (!ui.timerRun) {
    const last = (state.timerRuns || []).at(-1);
    return last && last.stage === (state.targetStage || '') ? fmt(last.total, 2) : '0.00';
  }
  if (ui.timerRun.phase === 'delay') return 'Ready…';
  return fmt((performance.now() - ui.timerRun.startAt) / 1000, 2);
}

export function timerLiveHtml() {
  if (!ui.timerRun || ui.timerRun.phase !== 'running') return '';
  const tg = store.stageTargets(state, state.targetStage || '');
  const cur = state.shot.targetId;
  const shots = ui.timerRun.shots;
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
  if (s.hold)
    return `<p class="timer-dial">${fmt(mToRange(s.rangeM, ru()), 0)} ${ru()}: hold <b>${cardElev(s.gun, s.row.elevRad, s.d, s.rangeM)}</b>, wind <b>${
      Math.abs(s.rightLen) < 0.05 ? '0' : `${s.rightLen > 0 ? 'R' : 'L'} ${fmtHold(Math.abs(s.rightLen))}`
    }</b> ${holdUnit()}</p>`;
  if (s.bdc) {
    const m = bdcShort(bdcOf(s.gun), s.bdcHold);
    return `<p class="timer-dial">${fmt(mToRange(s.rangeM, ru()), 0)} ${ru()}: hold <b>${cardElev(s.gun, s.row.elevRad, s.d, s.rangeM)}</b> ${s.rtu}${m ? ` (${esc(m)})` : ''}, wind <b>${
      Math.abs(s.windHold) < 0.05 ? '0' : `${dirLabel(s.row.windRad + s.lead, 'R', 'L')} ${fmt(Math.abs(s.windHold), s.rd)}`
    }</b> ${s.rtu}</p>`;
  }
  return `<p class="timer-dial">${fmt(mToRange(s.rangeM, ru()), 0)} ${ru()}: dial <b>${s.row.elevRad >= 0 ? 'U' : 'D'} ${fmt(Math.abs(s.elev), s.d)}</b>, wind <b>${Math.abs(s.windHold) < 0.05 ? '0' : `${dirLabel(s.row.windRad + s.lead, 'R', 'L')} ${fmt(Math.abs(s.windHold), s.rd)}`}</b> ${s.rtu}</p>`;
}

export function timerStart() {
  try {
    ui.audio = ui.audio || new (window.AudioContext || window.webkitAudioContext)();
    ui.audio.resume?.();
  } catch {
    ui.audio = null;
  }
  const t = timerSet();
  const lo = Math.max(0, num(t.delayMin) || 0);
  const hi = Math.max(lo, num(t.delayMax) || lo);
  const delay = t.random === false ? lo : lo + Math.random() * (hi - lo);
  ui.timerRun = { phase: 'delay', shots: [], par: num(t.par) > 0 ? num(t.par) : null };
  const first = store.stageTargets(state, state.targetStage || '')[0];
  if (first) {
    state.shot.rangeM = first.rangeM;
    state.shot.lookAngleDeg = num(first.lookAngleDeg) || 0;
    state.shot.targetId = first.id;
  }
  rerender();
  ui.timerRun.goTimer = setTimeout(() => {
    if (!ui.timerRun) return;
    ui.timerRun.phase = 'running';
    ui.timerRun.startAt = performance.now();
    ui.timerRun.at = new Date().toISOString();
    beep(2200, 350);
    navigator.vibrate?.(200);
    if (ui.timerRun.par) {
      ui.timerRun.parTimer = setTimeout(() => {
        beep(2200, 150);
        beep(2200, 150, 0.25);
        navigator.vibrate?.([100, 100, 100]);
      }, ui.timerRun.par * 1000);
    }
    const live = document.getElementById('timer-live');
    if (live) live.innerHTML = timerLiveHtml();
    ui.timerTick = setInterval(() => {
      const el = document.getElementById('timer-clock');
      if (el) el.textContent = timerClockText();
      const limit = (ui.timerRun?.par || 300) + 120;
      if (ui.timerRun && (performance.now() - ui.timerRun.startAt) / 1000 > limit) timerStop();
    }, 50);
  }, delay * 1000);
}

export function timerStop() {
  if (!ui.timerRun) return;
  clearTimeout(ui.timerRun.goTimer);
  clearTimeout(ui.timerRun.parTimer);
  clearInterval(ui.timerTick);
  const run = ui.timerRun;
  ui.timerRun = null;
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

export function timerShot(hit) {
  if (!ui.timerRun || ui.timerRun.phase !== 'running') return;
  const { gun, load } = selected();
  const t = (performance.now() - ui.timerRun.startAt) / 1000;
  const tg = state.targets.find((x) => x.id === state.shot.targetId);
  const rangeM = num(state.shot.rangeM);
  ui.timerRun.shots.push({ targetId: tg?.id || null, target: tg?.name || '', rangeM, hit, t: Number(t.toFixed(2)) });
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
      setup: activeShift(gun)?.name || '',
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
export const stageSet = () => ({ ...STAGE_DEFAULTS, ...(S().stagecard || {}) });

export function viewStageCard() {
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

export function stageCards() {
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
      const w = retHold(gun, r.windRad);
      return [
        t.name,
        fmt(mToRange(t.rangeM, ru()), 0),
        num(t.lookAngleDeg) ? `${num(t.lookAngleDeg) > 0 ? '+' : ''}${fmt(num(t.lookAngleDeg), 0)}°` : '',
        cardElev(gun, r.elevRad, d, t.rangeM),
        windNow || state.shot.windZonesOn
          ? `${dirLabel(r.windRad, 'R', 'L')}${holdOptic(gun) ? fmtHold(Math.abs(holdLen(r.windRad, t.rangeM))) : fmt(Math.abs(w), rd)}`
          : '0',
        ...(extra ? [windCell(gun, r.windPerMphRad * extra, t.rangeM, rd)] : []),
      ];
    });
  } catch (e) {
    return `<p class="bad card">${esc(e.message)}</p>`;
  }
  const head = ['Tgt', ru(), '∠', holdOptic(gun) || bdcOptic(gun) ? elevHead(gun) : 'Elev', 'Wind', ...(extra ? [`+${windLabel(extra)}`] : [])];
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
      <div class="mc-sub">${esc(setupText(gun))}</div>
      <table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c, j) => `<td${j === 3 ? ' class="b"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    </div>`;
  const copies = Math.max(1, Math.min(4, Number(m.copies) || 1));
  return `${fontPt < 5 ? '<p class="warn no-print">Too many targets for this card size: the text will be tiny. Use a bigger card.</p>' : ''}
    <div class="minicard-page">${Array.from({ length: copies }, () => one).join('')}</div>`;
}
