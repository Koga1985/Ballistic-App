// Rifles, scopes and loads: forms, rifle pages, load development, sharing,
// the rifle log, ammo, chronograph sessions, DOPE and truing.
import { searchScopes, opticFrom, RETICLE_INFO, reticleFields, libraryReticlesFor } from './scopes.js';
import { searchSuppressors, suppressorMismatch } from './suppressors.js';
import * as store from './store.js';
import { solve, fitMvBc } from './solver.js';
import { encodeGun, decodeGun, shareUrl, QR_COMFORTABLE, QR_MAX } from './share.js';
import { analyze as analyzeDev, chartSvg as devChartSvg, groupMoa } from './loaddev.js';
import { parseChrono, guessUnit, stats as chronoStats, tempSensitivity } from './chrono.js';
import { airProperties } from './atmosphere.js';
import { searchLibrary, loadFieldsFrom, bulletLabel, factoryLabel, barrelNote, CARTRIDGES, factoryFor } from './bullets.js';
import { cartridgeFor, sameCartridge, diameterMismatch, estimateMv, mvUnconfirmed, learnedLoss } from './cartridges.js';
import { radTo, toRad, mToRange } from './units.js';
import {
  S,
  UNITS,
  ensureSelection,
  envFromConditions,
  esc,
  fmt,
  fmtLen,
  lenLabel,
  metric,
  noProfiles,
  num,
  persist,
  profileSelect,
  ru,
  selected,
  showShift,
  showTemp,
  state,
  tempLabel,
  toast,
  trackingOf,
  truingLoad,
  ufield,
  ui,
  welcomeCard,
  holdOptic,
  bdcOptic,
  bdcOf,
  retScale,
  powerNote,
  holdUnit,
  holdLen,
  fmtHold,
} from './ui-core.js';
import { backupBanner, fmtIn, safeAir } from './ui-shoot.js';
import { tip, welcomeNote } from './ui-settings.js';
import { openItems } from './ui-checkup.js';
import { recipePicker } from './ui-recipes.js';
import { rerender } from './app.js';

// ---------- guns ----------

function gunSpecs(g) {
  const o = g.optic;
  const line1 = [
    store.ACTIONS[g.action] || '',
    g.caliber,
    Number(g.barrelLength) > 0 ? `${fmtLen(Number(g.barrelLength), 0)} barrel` : '',
    g.twist ? `1:${g.twist} ${g.twistDir === 'L' ? 'LH' : 'RH'}` : '',
    `zero ${fmt(UNITS.dist.show(Number(g.zeroRange) || 100), 0)} ${ru()}`,
  ].filter(Boolean);
  const line2 = [o.name, `${o.turretUnits} ${o.clickValue}/click`, o.focalPlane, `sight height ${fmtLen(Number(g.sightHeight) || 0, 1)}`].filter(Boolean);
  return [line1.join(' · '), line2.join(' · ')];
}

export function viewGuns() {
  const sel = state.selection;
  const sample = state.guns.some((g) => g.sample);
  const list = state.guns
    .map((g) => {
      const active = g.id === sel.gunId ? g.loads.find((l) => l.id === sel.loadId) : null;
      const shown = active || g.loads[0];
      const [line1] = gunSpecs(g);
      return `<div class="card rifle-row${g.id === sel.gunId ? ' current' : ''}">
        <a class="rifle-link" href="#rifle/${g.id}">
          <h2>${esc(store.gunLabel(g))}${g.sample ? ' <span class="tag">sample</span>' : ''}</h2>
          <div class="muted small">${esc(line1)}</div>
          <div class="small">${shown ? `${active ? 'In use: ' : ''}${esc(store.loadLabel(shown))}` : 'No load yet'} · ${g.loads.length} load${g.loads.length === 1 ? '' : 's'} · ${store.roundCount(g)} rds</div>
        </a>
        <span class="chev" aria-hidden="true">›</span>
      </div>`;
    })
    .join('');
  return `${backupBanner()}${welcomeNote()}
    ${sample ? `<div class="card banner"><div><b>Sample data</b><div class="muted small">A made-up rifle to try the app with.</div></div><button class="btn small" data-action="sample-remove">Remove it</button></div>` : ''}
    ${state.guns.length ? checkupLink() : ''}
    ${list || welcomeCard()}
    ${state.guns.length ? '<a class="btn primary wide" href="#gun/new">Add a rifle</a>' : ''}
    ${state.guns.length ? `<a class="btn wide" href="#recipes">Handload recipes${state.recipes?.length ? ` (${state.recipes.length})` : ''}</a>` : ''}`;
}

function checkupLink() {
  const open = openItems();
  const fix = open.filter((x) => x.level === 'fix').length;
  const check = open.filter((x) => x.level === 'check').length;
  const sum = fix || check ? [fix ? `${fix} to fix` : '', check ? `${check} to check` : ''].filter(Boolean).join(', ') : 'all good';
  return `<a class="card row space checkup-link" href="#checkup"><div><b>Rifle checkup</b><div class="small ${fix ? 'warn-text' : 'muted'}">${sum}</div></div><span class="chev" aria-hidden="true">›</span></a>`;
}

export function viewRifle(id) {
  const g = store.findGun(state, id);
  if (!g) return '<div class="card">Rifle not found. <a href="#guns">Rifles</a></div>';
  const [line1, line2] = gunSpecs(g);
  const sel = state.selection;
  const loads = g.loads
    .map((l) => {
      const inUse = g.id === sel.gunId && l.id === sel.loadId;
      return `<li class="load-item${inUse ? ' current' : ''}">
        <div class="load-head">
          <div><b>${esc(store.loadLabel(l))}</b>${inUse ? ' <span class="tag">in use</span>' : ''}${
            mvUnconfirmed(l) ? ' <span class="tag warn-text">MV not confirmed</span>' : ''
          }${diameterMismatch(g, l) ? ' <span class="tag bad">wrong caliber?</span>' : ''}
            <div class="muted small">${esc(l.dragModel)} ${esc(l.bc)}${(l.bcBands || []).length > 1 ? ' (speed bands)' : ''} · ${esc(l.muzzleVelocity)} fps · ${l.dope.length} DOPE${l.ammo.onHand !== '' ? ` · ${esc(l.ammo.onHand)} rds on hand` : ''}</div></div>
          ${inUse ? '' : `<button class="btn small primary" data-action="use-load" data-gun="${g.id}" data-load="${l.id}">Use</button>`}
        </div>
        <div class="load-links">
          <a href="#dope/${g.id}/${l.id}">DOPE</a>
          <a href="#chrono/${g.id}/${l.id}">Chronograph</a>
          <a href="#ammo/${g.id}/${l.id}" class="${store.ammoLow(l) ? 'warn-text' : ''}">Ammo</a>
          <a href="#load/${g.id}/${l.id}">Edit</a>
        </div></li>`;
    })
    .join('');
  const life = num(g.barrelLife);
  return `
    <div class="card">
      <div class="row space"><a class="btn small" href="#guns">← Rifles</a><a class="btn small" href="#gun/${g.id}">Edit rifle</a></div>
      <h2>${esc(store.gunLabel(g))}${g.sample ? ' <span class="tag">sample</span>' : ''}</h2>
      <p class="muted small">${esc(line1)}<br>${esc(line2)}${g.altScopes?.length ? ` (+${g.altScopes.length} other scope${g.altScopes.length > 1 ? 's' : ''})` : ''}</p>
    </div>
    <div class="card">
      <h2>Loads</h2>
      <ul class="load-list">${loads || '<li class="muted">No loads yet.</li>'}</ul>
      ${learnedHtml(g)}
      <div class="row"><a class="btn" href="#load/${g.id}/new">Add load</a>${
        cartridgeFor(g.caliber) && factoryFor(cartridgeFor(g.caliber).name).length ? `<a class="btn" href="#addloads/${g.id}">Add factory loads</a>` : ''
      }</div>
    </div>
    <div class="card">
      <h2>This rifle</h2>
      <div class="nav-list">
        <a href="#log/${g.id}"><b>Log</b><span>${store.roundCount(g)} rounds${life > 0 ? ` · ${fmt((store.roundCount(g) / life) * 100, 0)}% of barrel life` : ''}</span></a>
        <a href="#progress/${g.id}"><b>Getting better</b><span>${(g.shots || []).length} shots recorded</span></a>
        <a href="#recipes"><b>Handload recipes</b><span>${(state.recipes || []).filter((r) => r.gunId === g.id || (cartridgeFor(r.cartridge) && sameCartridge(cartridgeFor(r.cartridge), g.caliber))).length} for this caliber</span></a>
        <a href="#dev/${g.id}"><b>Load development</b><span>${g.loadDev.length} test${g.loadDev.length === 1 ? '' : 's'}</span></a>
        <a href="#gun/${g.id}"><b>Scopes and setups</b><span>${1 + (g.altScopes?.length || 0)} scope${g.altScopes?.length ? 's' : ''} · ${g.zeroShifts.length} setup${g.zeroShifts.length === 1 ? '' : 's'}</span></a>
        <a href="#sharegun/${g.id}"><b>Share</b><span>QR code, link or file</span></a>
      </div>
    </div>`;
}

export function field(label, name, value, attrs = '', help = '') {
  return `<label>${label}<input name="${name}" value="${esc(value ?? '')}" ${attrs}>${help ? `<small class="muted">${help}</small>` : ''}</label>`;
}

function select(label, name, value, options) {
  return `<label>${label}<select name="${name}">${options.map(([v, t]) => `<option value="${v}" ${String(value) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
}

const NUM = 'inputmode="decimal"';

export function viewGunForm(id) {
  const existing = id !== 'new' ? store.findGun(state, id) : null;
  if (id !== 'new' && !existing) return '<div class="card">Rifle not found.</div>';
  const g = existing || store.newGun();
  const o = g.optic;
  return `<form class="card" data-form="gun" data-id="${esc(id)}" data-optic="${['dot', 'digital'].includes(o.kind) ? o.kind : 'scope'}" data-reticle="${esc(o.reticleStyle || 'hash')}" data-gun-action="${esc(g.action || '')}">
    <h2>${existing ? 'Edit rifle' : 'New rifle'}</h2>
    <div class="grid">
      ${field('Name', 'name', g.name, 'placeholder="e.g. Tikka CTR 6.5"')}
      ${field('Caliber', 'caliber', g.caliber, 'placeholder="6.5 Creedmoor"')}
      ${field('Make', 'make', g.make)}
      ${field('Model', 'model', g.model)}
      ${ufield('Barrel length', 'len', 'barrelLength', g.barrelLength, NUM)}
      ${field('Twist (in per turn)', 'twist', g.twist, NUM, 'e.g. 8 for 1:8')}
      ${select(`Action ${tip('gunAction')}`, 'action', g.action || '', [
        ['', 'Not set'],
        ['bolt', 'Bolt action'],
        ['ar', 'AR-style (AR-15 / AR-10)'],
        ['semi', 'Other semi-auto'],
        ['other', 'Lever / single shot / other'],
      ])}
      ${select('Twist direction', 'twistDir', g.twistDir, [
        ['R', 'Right hand'],
        ['L', 'Left hand'],
      ])}
      ${ufield('Zero range', 'dist', 'zeroRange', g.zeroRange, `${NUM} required`)}
      ${ufield(`Sight height ${tip('sightHeight')}`, 'len', 'sightHeight', g.sightHeight, `${NUM} required`, 'Center of bore to center of scope')}
    </div>
    <h3>Optic</h3>
    <div class="lib-box">
      <label class="full">Scope library<input data-scope-search aria-label="Search the scope library" placeholder="Search: tango dmr, nightforce 5-25 mil, lpvo, red dot…" autocomplete="off"></label>
      <div id="scope-results">${scopeResultsHtml('')}</div>
    </div>
    <div class="grid">
      ${select(`Optic type ${tip('redDotHolds')}${tip('digitalScope')}`, 'optic.kind', ['dot', 'digital'].includes(o.kind) ? o.kind : 'scope', [
        ['scope', 'Scope / LPVO'],
        ['dot', 'Red dot (1x)'],
        ['digital', 'Digital / night vision'],
      ])}
      <label class="span-all">Scope<div class="inline"><input name="optic.name" value="${esc(o.name ?? '')}" placeholder="e.g. Sig Sauer Tango-DMR 3-18x44"><button class="btn small" type="button" data-action="scope-lookup">Look up specs</button></div><small class="muted">Not in the library? Look up opens a web search for its spec sheet.</small></label>
      ${select('Turret units', 'optic.turretUnits', o.turretUnits, [
        ['MIL', 'MIL (MRAD)'],
        ['MOA', 'MOA'],
      ])}
      <div class="turret-only">${field('Click value', 'optic.clickValue', o.clickValue, NUM, '0.1 MIL, 0.25 MOA, 0.125 MOA ...')}</div>
      ${select('Reticle units', 'optic.reticleUnits', o.reticleUnits, [
        ['MIL', 'MIL'],
        ['MOA', 'MOA'],
      ])}
      <div class="dot-only">
      ${field('Dot size (MOA)', 'optic.dotMoa', o.dotMoa, NUM, 'e.g. 2. Draws the dot to scale')}
      ${field('Ring size (MOA)', 'optic.ringMoa', o.ringMoa, NUM, 'e.g. 65 or 68. Blank if it has no ring')}
      </div>
      <div class="turret-only">
      ${select(`Focal plane ${tip('focalPlane')}`, 'optic.focalPlane', o.focalPlane, [
        ['FFP', 'First (FFP)'],
        ['SFP', 'Second (SFP)'],
      ])}
      ${field('SFP calibrated power', 'optic.calibratedMag', o.calibratedMag, NUM, 'Only for SFP')}
      </div>
      <div class="turret-only">
      <label>Reticle ${tip('reticleStyle')}<input name="optic.reticle" value="${esc(o.reticle ?? '')}" list="reticle-names" placeholder="e.g. EBR-7C MRAD, MSR BDC6" autocomplete="off"></label>
      ${
        o.reticleAuto && o.reticle
          ? `<p class="hint span-all">Reticle filled in from the library for ${esc(o.name)} (the only one it's sold with). Check it matches yours, then Save.</p>`
          : ''
      }
      ${(() => {
        const list = o.reticle ? [] : libraryReticlesFor(o);
        return list.length > 1
          ? `<p class="hint span-all warn-text">${esc(o.name)} is sold with ${esc(list.map((r) => r.name).join(', '))}: type yours in Reticle so the app draws it.</p>`
          : '';
      })()}
      <datalist id="reticle-names">${Object.values(RETICLE_INFO)
        .map((r) => `<option value="${esc(r.name)}"></option>`)
        .join('')}</datalist>
      ${select('Reticle style', 'optic.reticleStyle', o.reticleStyle || 'hash', [
        ['hash', 'Plain MIL / MOA marks'],
        ['tree', 'Christmas tree (hold rows, wind dots)'],
        ['bdc', 'BDC (holdover marks for a load)'],
        ['duplex', 'Duplex (no marks)'],
      ])}
      </div>
      <div class="bdc-only">
      ${field('BDC center dot (reticle units)', 'optic.bdcDot', o.bdcDot, NUM, 'e.g. 1 for a 1 MOA dot')}
      ${field('BDC horseshoe / circle (reticle units)', 'optic.bdcRing', o.bdcRing, NUM, 'Its full size, e.g. 10.85. Blank if none')}
      ${select('Horseshoe shape', 'optic.bdcArc', o.bdcArc || '', [
        ['', 'Horseshoe (open at the top)'],
        ['lower', 'Lower half circle'],
      ])}
      <label class="span-all">BDC holdover marks below center<input name="optic.bdcMarks" value="${esc(o.bdcMarks ?? '')}" placeholder="e.g. 2.4, 5.6, 9.5, 14.6"><small class="muted">From your manual's subtension chart, in reticle units, at the calibrated power. The app then tells you which mark to hold on.</small></label>
      </div>
      <div class="turret-only">
      ${field('Elevation travel (turret units)', 'optic.maxElevation', o.maxElevation, NUM, 'Optional: warns when a shot needs more')}
      ${field(`Elevation tracking (%) ${tip('tracking')}`, 'optic.elevationTracking', o.elevationTracking, NUM, '100 = moves what it says. From a tall-target test; blank if untested')}
      </div>
      <p class="hint span-all hold-only">Holds for this optic are shown as ${metric() ? 'centimeters' : 'inches'} at the target (hold high, hold right), not as turret clicks. Turret units set the units your DOPE is saved in.</p>
      <div class="scope-only">
      ${select('Main tube', 'optic.tubeMm', o.tubeMm, [
        ['', 'Not set'],
        ['25.4', '1 in'],
        ['30', '30 mm'],
        ['34', '34 mm'],
        ['35', '35 mm'],
        ['36', '36 mm'],
      ])}
      </div>
    </div>
    <details class="mover" id="sh-helper">
      <summary>Sight height helper</summary>
      <p class="hint scope-only not-ar">With the scope mounted, measure from the top of the scope tube (above the bolt) down to the top of the bolt body, and the bolt's diameter. Sight height = that − half the tube + half the bolt.</p>
      <p class="hint scope-only ar-only">On an AR the bolt is inside the upper, so measure at the barrel instead: from the top of the scope tube down to the top of the barrel just in front of the handguard (or at the gas block), and the barrel's diameter there. Sight height = that − half the tube + half the barrel. Most ARs with a riser mount come out at 2.5–2.8 in.</p>
      <p class="hint dot-only">With the red dot mounted, measure from the center of its window (the middle of the glass, where the dot sits) down to the top of the bolt body, and the bolt's diameter. Sight height = that + half the bolt.</p>
      <div class="grid">
        <label><span class="scope-only not-ar">Top of tube to top of bolt</span><span class="scope-only ar-only">Top of tube to top of barrel</span><span class="dot-only">Center of the dot window to top of bolt</span> (${lenLabel()})<input data-sh="top" ${NUM}></label>
        <label><span class="not-ar">Bolt diameter</span><span class="ar-only">Barrel diameter there</span> (${lenLabel()})<input data-sh="bolt" ${NUM} value="${g.action === 'ar' ? '' : metric() ? '1.78' : '0.70'}" placeholder="${metric() ? '1.9' : '0.75'}"></label>
      </div>
      <button class="btn small" type="button" data-action="sight-height">Work out sight height</button>
    </details>
    <details class="mover">
      <summary>Tall-target test calculator</summary>
      <p class="hint">Hang a tall target with a plumb line at a measured distance (100 yd is typical). Shoot a group at your zero, dial up a lot (10 MIL or 30 MOA), and shoot a second group. Measure between the group centers.</p>
      <div class="grid">
        <label>Dialed (turret units)<input data-tt="dialed" ${NUM} placeholder="10"></label>
        <label>Groups moved (${lenLabel()})<input data-tt="measured" ${NUM} placeholder="${metric() ? '90.4' : '35.6'}"></label>
        <label>Distance (${ru()})<input data-tt="distance" ${NUM} value="100"></label>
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
    <p class="hint">E.g. suppressor on: shoot a group at 100 ${metric() ? 'm' : 'yd'} and enter how far impact moved from your zero, in ${lenLabel()} (+ up / + right). If you chronograph with it on, enter the velocity change too. Pick the setup on the Shoot tab.</p>
    ${[0, 1, 2]
      .map((i) => {
        const z = g.zeroShifts[i] || {};
        return `<fieldset class="shift-set">
        <div class="grid three shift-row">
          <input type="hidden" name="shift_${i}_id" value="${esc(z.id || '')}">
          <label>Name<input name="shift_${i}_name" value="${esc(z.name || '')}" placeholder="${i === 0 ? 'Suppressor' : ''}"></label>
          <label>Up (${lenLabel()})<input name="shift_${i}_up" inputmode="decimal" value="${esc(z.upIn === undefined || z.upIn === '' ? '' : fmtIn(showShift(Number(z.upIn)), 2))}"></label>
          <label>Right (${lenLabel()})<input name="shift_${i}_right" inputmode="decimal" value="${esc(z.rightIn === undefined || z.rightIn === '' ? '' : fmtIn(showShift(Number(z.rightIn)), 2))}"></label>
        </div>
        <label>Velocity change (fps)<input name="shift_${i}_mv" inputmode="decimal" value="${esc(Number(z.mvFps) ? String(z.mvFps) : '')}" placeholder="e.g. 25 (− if slower)"></label>
        <input type="hidden" name="shift_${i}_can" value="${esc(z.suppressor ? JSON.stringify(z.suppressor) : '')}">
        <div id="can-chosen-${i}">${canChosenHtml(z.suppressor, i)}</div>
        <details class="can-find">
          <summary>${z.suppressor ? 'Change suppressor' : 'Pick a suppressor (optional)'}</summary>
          <label>Search<input type="search" data-can-search="${i}" placeholder="e.g. Nomad, Ultra 9, Omega"></label>
          <div id="can-results-${i}">${canResultsHtml('', i)}</div>
        </details>
      </fieldset>`;
      })
      .join('')}
    <label class="full">Notes<textarea name="notes" rows="3">${esc(g.notes)}</textarea></label>
    <div class="row">
      <button class="btn primary" type="submit">Save</button>
      <a class="btn" href="${existing ? `#rifle/${g.id}` : '#guns'}">Cancel</a>
      ${existing ? `<button class="btn danger" type="button" data-action="delete-gun" data-gun="${g.id}">Delete rifle</button>` : ''}
    </div>
  </form>`;
}

function otherScopesHtml(g) {
  const list = g.altScopes || [];
  return `<h3>Other scopes for this rifle</h3>
    <p class="hint">The fields above are the scope on the rifle now. Keep others here (a hunting and a match scope, say), each with its own sight height, zero, turrets, tracking and reticle. To change a kept scope, tap Put on, edit it in the fields above, then Save. DOPE you save records the scope it was shot with.</p>
    ${
      list.length
        ? `<ul class="snap-list">${list
            .map(
              (
                x,
              ) => `<li><div><b>${esc(store.scopeName(x.optic))}</b><div class="muted small">${x.optic.reticle ? `${esc(x.optic.reticle)} · ` : ''}${esc(x.optic.turretUnits)} ${esc(x.optic.clickValue)}/click · sight height ${esc(x.sightHeight)}" · zero ${esc(x.zeroRange)} yd</div></div>
        <div class="row tight"><button class="btn small" type="button" data-action="scope-use" data-scope="${x.id}">Put on</button><button class="btn small danger" type="button" data-action="scope-delete" data-scope="${x.id}">Delete</button></div></li>`,
            )
            .join('')}</ul>`
        : ''
    }
    <button class="btn small" type="button" data-action="scope-add">Keep this scope and add another</button>`;
}

const chip = ([label, q]) => `<button type="button" class="btn small" data-action="lib-cartridge" data-q="${esc(q)}">${esc(label)}</button>`;

/** The library shortcuts for this rifle's caliber, with the rest folded away. */
export function caliberChips(cart) {
  const mine = cart ? CARTRIDGES.filter(([, q]) => sameCartridge(cart, searchLibrary(q, 80).find((x) => x.kind === 'factory')?.cartridge)) : [];
  const rest = CARTRIDGES.filter((c) => !mine.includes(c));
  return `${mine.length ? `<div class="chips">${mine.map(chip).join('')}</div>` : ''}
      <details class="more-cals"${mine.length ? '' : ' open'}><summary>${mine.length ? 'More calibers' : 'Calibers'}</summary><div class="chips">${rest.map(chip).join('')}</div></details>`;
}

export function viewLoadForm(gunId, loadId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const existing = loadId !== 'new' ? gun.loads.find((l) => l.id === loadId) : null;
  if (loadId !== 'new' && !existing) return '<div class="card">Load not found.</div>';
  const l = existing || { ...store.newLoad(), ...(ui.loadDraft || {}) };
  if (!existing) ui.loadDraft = null;
  const cart = cartridgeFor(gun.caliber);
  const mismatch = existing ? diameterMismatch(gun, l) : null;
  return `<div class="card">
      <h2>Bullet library</h2>
      ${caliberChips(cart)}
      <input data-lib-search aria-label="Search the bullet library" placeholder="Search: 6.5 147, berger 30, 308 175 gold medal…" autocomplete="off">
      <div id="lib-results" class="lib-results">${libResultsHtml('', gun)}</div>
      ${cart && factoryFor(cart.name).length > 1 ? `<a class="btn small" href="#addloads/${gun.id}">Add several ${esc(cart.name)} loads at once</a>` : ''}
    </div>
    ${mismatch ? `<div class="card warn">${esc(mismatchText(mismatch))}</div>` : ''}
    <form class="card" data-form="load" data-gun="${esc(gunId)}" data-id="${esc(loadId)}">
    <h2>${existing ? 'Edit load' : 'New load'} <span class="muted">for ${esc(store.gunLabel(gun))}</span></h2>
    <div class="grid">
      ${field('Name', 'name', l.name, 'placeholder="e.g. Hornady ELD-M factory"')}
      ${field('Bullet', 'bullet', l.bullet, 'placeholder="140 gr ELD-M"')}
      ${field('Weight (gr)', 'weight', l.weight, `${NUM} required`)}
      ${field('Diameter (in)', 'diameter', l.diameter, NUM, '.264 for 6.5 mm, .308 for .30 cal')}
      ${recipePicker(gun, l)}

      ${select(`Drag model ${tip('dragModel')}`, 'dragModel', l.dragModel, [
        ['G7', 'G7 (boat-tail, long range)'],
        ['G1', 'G1'],
      ])}
      ${field(`Ballistic coefficient ${tip('bc')}`, 'bc', l.bc, `${NUM} required`, 'For the drag model above, from the box or maker')}
      ${field('Muzzle velocity (fps)', 'muzzleVelocity', l.muzzleVelocity, `${NUM} required`, mvSourceText(l, gun))}
      ${ufield('MV measured at temp', 'temp', 'mvTempF', l.mvTempF, NUM, 'Optional')}
      ${ufield('MV change', 'perTemp', 'mvTempSensitivity', l.mvTempSensitivity, NUM, `Optional, e.g. ${S().tempUnit === 'C' ? '1.8' : '1.0'}`)}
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
      ${ufield('Vital zone', 'len', 'vitalIn', l.vitalIn, NUM, metric() ? 'e.g. 15 for deer, 20 for elk' : 'e.g. 6 for deer, 8 for elk')}
      ${field('Minimum velocity (fps)', 'minVelocity', l.minVelocity, NUM, "Bullet maker's expansion minimum")}
      ${field('Minimum energy (ft-lb)', 'minEnergy', l.minEnergy, NUM, 'Your own limit, e.g. 1000 for deer')}
    </div>
    ${existing ? `<p class="hint">Chronograph sessions: <a href="#chrono/${gun.id}/${l.id}">${l.chrono.length} saved</a>.</p>` : ''}
    <h3>Zero for this load</h3>
    <div class="grid">
      ${ufield('Zero range', 'dist', 'zeroRange', l.zeroRange, NUM, `Blank = rifle's ${fmt(UNITS.dist.show(Number(gun.zeroRange) || 100), 0)} ${ru()}`)}
      ${ufield('Zero day temp', 'temp', 'zeroTempF', l.zeroTempF, NUM, `Blank = ${S().tempUnit === 'C' ? '15 °C' : '59 °F'}`)}
      ${ufield('Zero day station pressure', 'press', 'zeroPressureInHg', l.zeroPressureInHg, NUM, `Blank = ${S().pressureUnit === 'hPa' ? '1013' : '29.92'}`)}
    </div>
    ${zeroWithFields(gun, l)}
    <label class="full">Notes<textarea name="notes" rows="3">${esc(l.notes)}</textarea></label>
    <input type="hidden" name="mvSource" value="${esc(l.mvSource || '')}">
    <input type="hidden" name="boxVelocity" value="${esc(l.boxVelocity ?? '')}">
    <input type="hidden" name="boxBarrelIn" value="${esc(l.boxBarrelIn ?? '')}">
    <div class="row">
      <button class="btn primary" type="submit">Save</button>
      <a class="btn" href="#rifle/${gun.id}">Cancel</a>
      ${existing ? `<button class="btn danger" type="button" data-action="delete-load" data-gun="${gun.id}" data-load="${l.id}">Delete load</button>` : ''}
    </div>
  </form>`;
}

// ---------- add several factory loads at once ----------

export function viewAddLoads(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const cart = cartridgeFor(gun.caliber);
  const back = `<a class="btn small" href="#rifle/${gun.id}">← ${esc(store.gunLabel(gun))}</a>`;
  if (!cart)
    return `<div class="card">${back}<h2>Add factory loads</h2><p>Set the rifle's caliber first (Edit rifle), so the app knows which ammo fits.</p><a class="btn" href="#gun/${gun.id}">Edit rifle</a></div>`;
  ui.addLoads = factoryFor(cart.name);
  const have = new Set(gun.loads.map((l) => l.name));
  const rows = ui.addLoads
    .map((f, i) => {
      const fields = loadFieldsFrom(f);
      const v = factoryVelocity(f, gun);
      const dup = have.has(fields.name);
      return `<li><label class="check"><input type="checkbox" data-addload="${i}" ${dup ? 'disabled' : ''}>
        <span><b>${esc(f.maker)} ${esc(f.line)}</b> · ${f.bullet.weight} gr ${esc(f.bullet.name)}
        <small class="muted">${v.source === 'estimate' ? `about ${v.mv} fps in your ${inchText(gun.barrelLength)} in barrel (box ${f.muzzleVelocity})` : `${f.muzzleVelocity} fps box`}${
          f.subsonic ? ' · subsonic' : ''
        }${dup ? ' · already added' : ''}</small></span></label></li>`;
    })
    .join('');
  return `<div class="card">${back}
      <h2>Add factory loads · ${esc(cart.name)}</h2>
      <p class="hint">Tick the boxes you shoot. Each becomes a load with the maker's BC and the box velocity${
        Number(gun.barrelLength) > 0 ? ', adjusted for your barrel length' : ''
      }. Chronograph them later.</p>
      <ul class="check-list">${rows}</ul>
      <div class="row"><button class="btn primary" data-action="add-loads" data-gun="${gun.id}">Add the ticked loads</button><a class="btn" href="#load/${gun.id}/new">Search the whole library</a></div>
    </div>`;
}

/** A new load from a library factory entry, set up for this rifle. */
export function loadFromFactory(entry, gun) {
  const load = store.newLoad();
  const fields = loadFieldsFrom(entry);
  const v = factoryVelocity(entry, gun);
  Object.assign(load, fields, {
    muzzleVelocity: v.mv,
    mvSource: v.source,
    boxVelocity: entry.muzzleVelocity,
    boxBarrelIn: entry.barrelIn || '',
  });
  return load;
}

export function scopeResultsHtml(query) {
  ui.scopeResults = searchScopes(query);
  if (!String(query).trim())
    return '<p class="hint">Scopes, LPVOs, red dots and digital night vision scopes. Fills in the turrets, click value, focal plane, elevation travel and tube size. Works offline. Try "lpvo" or "red dot".</p>';
  if (!ui.scopeResults.length)
    return '<p class="hint">Not in the library. Type the name in Scope and tap <b>Look up specs</b>, then copy the numbers from the spec sheet.</p>';
  return `<ul class="lib-list">${ui.scopeResults
    .map(
      (s, i) => `<li><button type="button" data-action="scope-pick" data-idx="${i}">
        <span class="lib-kind">${s.kind === 'dot' ? 'Dot' : s.kind === 'digital' ? 'Digital' : s.units}</span>
        <b>${esc(`${s.maker} ${s.model} ${s.kind === 'dot' ? '' : s.mag}`)}</b>
        <small>${[
          s.kind === 'dot' ? 'red dot, 1x' : s.kind === 'digital' ? 'digital day/night, zeroed in its menu' : s.focalPlane,
          s.kind === 'digital' ? '' : `${s.click} ${s.units}/click`,
          s.kind === 'digital' ? '' : s.elev ? `${s.elev} ${s.units} elevation` : 'elevation travel not confirmed',
          s.kind === 'dot' ? esc(s.note) : s.kind === 'digital' ? '' : `${s.tubeMm} mm tube`,
        ]
          .filter(Boolean)
          .join(' · ')}</small>
      </button></li>`,
    )
    .join('')}</ul>`;
}

// ---------- suppressor picker (rifle form, per setup) ----------

export function canChosenHtml(can, i) {
  if (!can) return '';
  return `<div class="can-chosen">
    <b>${esc(can.name)}</b>
    <small>${esc(can.rating)} · ${esc(can.lengthIn)} in · ${esc(can.weightOz)} oz · ${esc(can.mount)}</small>
    <button type="button" class="btn small" data-action="can-clear" data-row="${i}">Remove</button>
  </div>`;
}

export function canResultsHtml(query, i) {
  ui.canResults = searchSuppressors(query);
  if (!String(query).trim())
    return '<p class="hint">Fills in the can\'s length, weight, caliber rating and mount, and warns if your caliber is too big for it. It doesn\'t change any hold: the impact shift and velocity change above are measured on your rifle.</p>';
  if (!ui.canResults.length) return '<p class="hint">Not in the library. Type its name in Name above; the setup works the same without it.</p>';
  return `<ul class="lib-list">${ui.canResults
    .map(
      (c) => `<li><button type="button" data-action="can-pick" data-row="${i}" data-key="${c.key}">
        <span class="lib-kind">${c.maxBore < 0.3 ? '5.56' : c.maxBore > 0.31 ? 'Multi' : '.30'}</span>
        <b>${esc(`${c.maker} ${c.model}`)}</b>
        <small>${esc(c.rating)} · ${esc(c.lengthIn)} in · ${esc(c.weightOz)} oz</small>
      </button></li>`,
    )
    .join('')}</ul>`;
}

/** The warning for a can on this rifle's caliber, or ''. */
export function canWarning(can, caliberText) {
  return suppressorMismatch(can, cartridgeFor(caliberText)?.diameter) || '';
}

/** Typing or picking a reticle the library knows fills in its style (and BDC marks). */
export function fillReticle(form, name) {
  const f = reticleFields(name);
  if (!f.reticle) return false;
  for (const [k, v] of Object.entries(f)) {
    if (k === 'reticle') continue;
    const el = form.elements[`optic.${k}`];
    if (el) el.value = v;
  }
  form.dataset.reticle = f.reticleStyle;
  return true;
}

export function fillScopeForm(entry) {
  const form = document.querySelector('form[data-form="gun"]');
  if (!form) return;
  for (const [k, v] of Object.entries(opticFrom(entry))) {
    const el = form.elements[`optic.${k}`];
    if (el) el.value = v;
  }
  const notes = [`Filled in from ${entry.maker}'s published specs.`];
  if (!entry.elev) notes.push('Elevation travel is not confirmed for this scope: check the manual and enter it.');
  if (entry.note) notes.push(entry.note);
  form.dataset.reticle = form.elements['optic.reticleStyle']?.value || 'hash';
  if (entry.reticles?.length > 1) notes.push(`Sold with ${entry.reticles.map((r) => r.name).join(', ')}: pick yours in Reticle.`);
  if (entry.kind === 'scope' && !entry.reticles?.length) notes.push('Type its reticle and pick the reticle style.');
  if (entry.reticles?.[0]?.style === 'bdc' && !form.elements['optic.bdcMarks']?.value)
    notes.push("Enter the BDC holdover marks from your manual's subtension chart so the app can tell you which mark to hold on.");
  const kindEl = form.elements['optic.kind'];
  if (kindEl) {
    kindEl.value = ['dot', 'digital'].includes(entry.kind) ? entry.kind : 'scope';
    form.dataset.optic = kindEl.value;
  }
  notes.push(
    entry.kind === 'dot'
      ? 'Sight height depends on your mount: measure it (the helper below works from the center of the dot window).'
      : entry.kind === 'digital'
        ? 'Sight height depends on your rings: measure it from the center of the bore to the center of the scope body.'
        : 'Sight height depends on your rings or mount: measure it (the helper below uses the tube size).',
  );
  toast(notes.join(' '));
}

const inchText = (v) => String(Math.round(Number(v) * 10) / 10);

/**
 * "Shot on another load's zero": e.g. 300 BLK subsonic fired without
 * re-zeroing from the supersonic zero. The holds then come from that load's
 * zero, plus the impact shift you measured at 100 yd.
 */
function zeroWithFields(gun, l) {
  const others = gun.loads.filter((x) => x.id !== l.id && !x.zeroWith);
  if (!others.length) return '';
  return `<h3>Zeroed with another load? ${tip('zeroWith')}</h3>
    <label class="full">The scope is zeroed with<select name="zeroWith">
      <option value="">This load (its own zero)</option>
      ${others.map((x) => `<option value="${x.id}" ${l.zeroWith === x.id ? 'selected' : ''}>${esc(store.loadLabel(x))}</option>`).join('')}
    </select></label>
    <div class="grid">
      ${ufield('Impact at 100 yd: up', 'shift', 'zeroWithUpIn', l.zeroWithUpIn, NUM, "From the other load's zero, on paper. Minus = low")}
      ${ufield('Right', 'shift', 'zeroWithRightIn', l.zeroWithRightIn, NUM, 'Minus = left')}
    </div>
    <p class="hint">Pick the load you zeroed with if you shoot this one without re-zeroing. Leave the impact blank until you've shot it at 100 yd: bullets of different weight and speed rarely hit the same spot.</p>`;
}

/** Loads whose estimate would change with what this rifle's chronograph taught. */
export function reestimates(gun) {
  const L = learnedLoss(gun);
  if (!L) return [];
  return gun.loads
    .filter((l) => l.mvSource === 'estimate' && Number(l.boxVelocity) > 0 && Number(l.boxBarrelIn) > 0)
    .map((l) => {
      const est = estimateMv({
        boxMv: l.boxVelocity,
        boxBarrelIn: l.boxBarrelIn,
        gunBarrelIn: Number(gun.barrelLength),
        caliber: gun.caliber,
        perInchOverride: L.perInch,
      });
      return est && Math.abs(est.mv - Number(l.muzzleVelocity)) >= 5 ? { load: l, mv: est.mv } : null;
    })
    .filter(Boolean);
}

function learnedHtml(g) {
  const L = learnedLoss(g);
  if (!L) return '';
  const re = reestimates(g);
  return `<div class="hint learned">Your chronograph: this ${inchText(g.barrelLength)} in barrel runs about <b>${Math.round(L.perInch)} fps per inch</b> slower than the box test barrel (from ${L.n} load${L.n === 1 ? '' : 's'}). New factory loads use that.${
    re.length
      ? ` <button class="btn small" data-action="reestimate" data-gun="${g.id}">Re-estimate ${re.length} load${re.length === 1 ? '' : 's'}</button> <span class="small">${re
          .map((x) => `${esc(store.loadLabel(x.load))} ${x.load.muzzleVelocity} → ${x.mv}`)
          .join(' · ')}</span>`
      : ''
  }</div>`;
}

/** Where the muzzle velocity came from, for the hint under the field. */
export function mvSourceText(l, gun) {
  const box = Number(l.boxVelocity);
  const tested = Number(l.boxBarrelIn);
  switch (l.mvSource) {
    case 'estimate':
      return `Estimated for your ${inchText(gun?.barrelLength)} in barrel from the box ${box} fps (${tested} in). Chronograph it.`;
    case 'box':
      return `Box velocity${tested > 0 ? ` (${tested} in test barrel)` : ''}. Chronograph it in your rifle.`;
    case 'chrono':
      return 'From your chronograph.';
    case 'trued':
      return 'Trued from your DOPE.';
    case 'manual':
    case 'measured':
      return 'Entered by you.';
    default:
      return 'Chronograph it in your rifle';
  }
}

/** "Velocity not confirmed" note for the Shoot screen, or ''. */
export function mvBadge(gun, load) {
  if (!gun || !load || !mvUnconfirmed(load)) return '';
  const what =
    load.mvSource === 'estimate'
      ? `${esc(load.muzzleVelocity)} fps is an estimate for your barrel from the box velocity`
      : load.mvSource === 'box'
        ? `${esc(load.muzzleVelocity)} fps is the box velocity`
        : `${esc(load.muzzleVelocity)} fps hasn't been chronographed or trued`;
  return `<div class="mv-badge small"><b>Velocity not confirmed ${tip('mvUnconfirmed')}:</b> ${what}, so long-range holds may be off.
    <a href="#chrono/${gun.id}/${load.id}">Chronograph</a> ·
    <a href="#dope/${gun.id}/${load.id}">True it</a> ·
    <button class="linkish" data-action="mv-measured" data-gun="${gun.id}" data-load="${load.id}">It's measured</button></div>`;
}

export function mismatchText(m) {
  return `This load's bullet is ${m.have.toFixed(3)} in, but a ${m.cartridge} takes ${m.want.toFixed(3)} in bullets. Check the rifle's caliber and the load before you shoot.`;
}

/** The rifle the load form is for. */
function formGun() {
  const id = document.querySelector('form[data-form="load"]')?.dataset.gun;
  return id ? store.findGun(state, id) : null;
}

export function libResultsHtml(query, gun = formGun()) {
  const cart = cartridgeFor(gun?.caliber);
  const q = String(query || '').trim();
  const fits = (x) => (x.kind === 'factory' ? sameCartridge(cart, x.cartridge) : Math.abs((x.diameter || 0) - (cart?.diameter || 0)) < 0.004);
  if (!q) {
    ui.libResults = cart ? factoryFor(cart.name) : [];
    if (!ui.libResults.length)
      return `<p class="hint">Fills in the bullet, weight, diameter and BC (plus the box velocity for factory ammo). Works offline.${
        gun && !cart ? " Set the rifle's caliber to see its loads here." : ''
      }</p>`;
  } else {
    const all = searchLibrary(q, 80);
    ui.libResults = cart ? [...all.filter(fits), ...all.filter((x) => !fits(x))].slice(0, 25) : all.slice(0, 25);
  }
  if (!ui.libResults.length) return '<p class="hint">Nothing found. Try fewer words, or enter the bullet by hand from the box.</p>';
  return `${!q ? `<p class="hint">Factory loads for ${esc(cart.name)} (your rifle's caliber). Search for others.</p>` : ''}<ul class="lib-list">${ui.libResults
    .map((x, i) => {
      const b = x.kind === 'factory' ? x.bullet : x;
      const bc = `G1 ${b.g1}${b.g1Bands ? ` (${b.g1Bands.length} speed bands)` : ''}${b.g7 ? ` · G7 ${b.g7}` : ''}`;
      return `<li><button type="button" data-action="lib-pick" data-idx="${i}">
        <span class="lib-kind">${x.kind === 'factory' ? 'Ammo' : 'Bullet'}</span>${cart && !fits(x) ? '<span class="tag warn-text">not your caliber</span>' : ''}
        <b>${esc(x.kind === 'factory' ? factoryLabel(x) : bulletLabel(x))}</b>
        <small>${esc(bc)}${x.kind === 'factory' ? ` · ${x.muzzleVelocity} fps box velocity (${barrelNote(x)})${x.subsonic ? ' · subsonic' : ''}` : ''}</small>
      </button></li>`;
    })
    .join('')}</ul>`;
}

export function fillLoadForm(entry) {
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
  const gun = formGun();
  const m = diameterMismatch(gun, fields);
  if (m) notes.push(mismatchText(m));
  if (entry.kind === 'factory') {
    const v = factoryVelocity(entry, gun);
    form.elements.muzzleVelocity.value = v.mv;
    form.elements.mvSource.value = v.source;
    form.elements.boxVelocity.value = entry.muzzleVelocity;
    form.elements.boxBarrelIn.value = entry.barrelIn || '';
    const hint = form.elements.muzzleVelocity.closest('label')?.querySelector('.hint, small');
    if (hint) hint.textContent = mvSourceText({ mvSource: v.source, boxVelocity: entry.muzzleVelocity, boxBarrelIn: entry.barrelIn }, gun);
    notes.push(v.note);
  }
  if (entry.subsonic) notes.push('Subsonic: drops fast past 100 yd, so true the velocity at the range you shoot.');
  const lb = entry.kind === 'factory' ? entry.bullet : entry;
  if (lb.g1Bands) notes.push(`Uses Sierra's G1 BCs for ${lb.g1Bands.length} speed bands.`);
  else if (!lb.g7) notes.push('Only a G1 BC is published for this bullet, so the load uses G1.');
  toast(notes.join(' '));
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * The velocity to start a factory load with in this rifle: the box number,
 * or an estimate for the rifle's barrel. { mv, source, note }
 */
export function factoryVelocity(entry, gun) {
  const est = estimateMv({
    boxMv: entry.muzzleVelocity,
    boxBarrelIn: entry.barrelIn,
    gunBarrelIn: Number(gun?.barrelLength),
    caliber: gun?.caliber,
    subsonic: entry.subsonic,
    perInchOverride: learnedLoss(gun)?.perInch,
  });
  if (est)
    return {
      mv: est.mv,
      source: 'estimate',
      note: `Estimated ${est.mv} fps for your ${inchText(gun.barrelLength)} in barrel (box ${entry.muzzleVelocity} fps from ${entry.barrelIn} in, about ${est.perInch} fps per inch${est.learned ? ', learned from your chronographed loads' : est.guessed ? ', a general figure' : ''}). Chronograph to confirm.`,
    };
  const why = entry.subsonic
    ? 'Subsonic loads change little with barrel length.'
    : cartridgeFor(gun?.caliber)?.fpsPerInch === 0 && Number(gun?.barrelLength) > 0
      ? `Barrel length changes ${esc(cartridgeFor(gun.caliber).name)} speed a lot, and not by a set amount${
          entry.barrelIn && entry.barrelIn < 10 ? ` (this box number is from a ${entry.barrelIn} in pistol barrel, so a carbine is usually faster)` : ''
        }, so it isn't adjusted for yours.`
      : !entry.barrelIn
        ? "The maker doesn't give the test barrel, so it isn't adjusted for yours."
        : !(Number(gun?.barrelLength) > 0)
          ? "Set the rifle's barrel length to get an estimate for your barrel."
          : '';
  return { mv: entry.muzzleVelocity, source: 'box', note: `Box velocity ${entry.muzzleVelocity} fps (${barrelNote(entry)}). ${why} Chronograph your rifle.` };
}

export function readForm(form, target) {
  const fd = new FormData(form);
  for (const [k, raw] of fd.entries()) {
    if (k.startsWith('shift_') || k.startsWith('band_')) continue;
    const v = typeof raw === 'string' ? raw.trim() : raw;
    const input = form.elements[k];
    const numeric = input?.getAttribute?.('inputmode') === 'decimal';
    let val = numeric && v !== '' ? Number(v) : v;
    const kind = input?.dataset?.unit;
    if (kind && typeof val === 'number' && Number.isFinite(val)) val = Number(UNITS[kind].read(val).toFixed(4));
    const path = k.split('.');
    let t = target;
    while (path.length > 1) t = t[path.shift()];
    t[path[0]] = val;
  }
}

export function validateNumbers(form) {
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

export function viewDevList(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const tests = [...gun.loadDev].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const today = new Date().toISOString().slice(0, 10);
  return `<div class="card">
      <div class="row space"><h2>Load development</h2><a class="btn small" href="#rifle/${gun.id}">← ${esc(store.gunLabel(gun))}</a></div>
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
        <label>Group distance (${ru()})<input name="distanceYd" inputmode="decimal" data-unit="dist" value="100"></label>
        <label>For load<select name="loadId"><option value="">None</option>${gun.loads.map((l) => `<option value="${l.id}">${esc(store.loadLabel(l))}</option>`).join('')}</select></label>
        <label>Date<input name="date" type="date" value="${today}"></label>
      </div>
      <label class="full">Notes<input name="notes" placeholder="e.g. Hornady brass, CCI BR-2, 0.020 jump"></label>
      <button class="btn primary" type="submit">Start test</button>
    </form>`;
}
// speeds pasted or imported for the next step

export function viewDevTest(gunId, testId) {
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
    notes.push(`<b>Smallest group:</b> ${esc(g.value)} ${esc(unit)} (${fmtLen(g.groupIn, 2)}${moa ? `, ${fmt(moa, 2)} MOA` : ''}).`);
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
        <td class="${r.id === a.bestGroup ? 'ld-best' : ''}">${Number(r.groupIn) > 0 ? `${fmtLen(r.groupIn, 2)}${moa ? `<br><small>${fmt(moa, 2)} MOA</small>` : ''}` : '–'}</td>
        <td><div class="row tight">
          ${load && Number(r.avg) > 0 ? `<button class="btn small" data-action="dev-use" data-gun="${gun.id}" data-test="${t.id}" data-row="${r.id}" title="Use as ${esc(store.loadLabel(load))} MV">MV</button>` : ''}
          <button class="btn small danger" data-action="dev-row-delete" data-gun="${gun.id}" data-test="${t.id}" data-row="${r.id}" aria-label="Delete step">✕</button>
        </div></td>
      </tr>${r.notes ? `<tr class="ld-note"><td></td><td colspan="6" class="muted small">${esc(r.notes)}</td></tr>` : ''}`;
    })
    .join('');
  return `<div class="card">
      <div class="row space"><h2>${esc(t.name)}</h2><a class="btn small" href="#dev/${gun.id}">All tests</a></div>
      <p class="muted">${esc(store.gunLabel(gun))}${load ? ` · ${esc(store.loadLabel(load))}` : ''} · ${esc(t.date)} · groups at ${fmt(UNITS.dist.show(Number(t.distanceYd) || 100), 0)} ${ru()}${t.notes ? ` · ${esc(t.notes)}` : ''}</p>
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
        <label>Group (${lenLabel()}, center to center)<input name="groupIn" inputmode="decimal"></label>
      </div>
      <label class="btn">Import chronograph file (CSV)<input type="file" accept=".csv,.txt,text/csv,text/plain" data-action="dev-file" hidden></label>
      <p class="hint">Or type / paste this step's speeds (fps), one per line. No chronograph? Leave it blank and enter just the group.</p>
      <textarea name="paste" rows="3" data-dev-paste aria-label="Velocities, one per line" placeholder="2701&#10;2695&#10;2704"></textarea>
      <div id="dev-preview">${devPreview()}</div>
      <label class="full">Notes<input name="notes" placeholder="e.g. flyer, pressure signs, sticky bolt"></label>
      <div class="row">
        <button class="btn primary" type="submit">Add step</button>
        <button class="btn danger" type="button" data-action="dev-delete" data-gun="${gun.id}" data-test="${t.id}">Delete test</button>
      </div>
    </form>`;
}

export function devPreview() {
  const v = ui.devDraft?.velocities || [];
  if (!v.length) return '';
  const st = chronoStats(v);
  return `<p class="hint">${st.n} shots · avg ${fmt(st.avg, 0)} · SD ${fmt(st.sd, 1)} · ES ${fmt(st.es, 0)} fps</p>`;
}

// ---------- sharing a rifle ----------

export const shareOpts = { includeDope: false }; // { gun, url }

export function loadScript(src) {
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

export function viewShareGun(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const dope = gun.loads.reduce((n, l) => n + l.dope.length, 0);
  return `<div class="card">
      <div class="row space"><h2>Share ${esc(store.gunLabel(gun))}</h2><a class="btn small" href="#rifle/${gun.id}">← ${esc(store.gunLabel(gun))}</a></div>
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

export async function renderShareCode(gunId) {
  const gun = store.findGun(state, gunId);
  const box = document.getElementById('share-qr');
  if (!gun || !box) return;
  try {
    const code = await encodeGun(gun, shareOpts);
    const url = shareUrl(location.origin + location.pathname, code);
    ui.currentShare = { gun, url };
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

export async function renderIncoming(code) {
  const box = document.getElementById('incoming');
  if (!box) return;
  try {
    ui.incomingGun = await decodeGun(code);
  } catch (e) {
    ui.incomingGun = null;
    box.innerHTML = `<h2>Shared rifle</h2><p class="bad">${esc(e.message)}</p><a class="btn" href="#guns">Rifles</a>`;
    return;
  }
  const g = ui.incomingGun;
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

export function viewLog(gunId) {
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
      <div class="row space"><h2>${esc(store.gunLabel(gun))} log</h2><a class="btn small" href="#rifle/${gun.id}">← ${esc(store.gunLabel(gun))}</a></div>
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
                <button class="btn small danger" data-action="delete-log" data-gun="${gun.id}" data-entry="${e.id}" aria-label="Delete log entry">✕</button></li>`,
              )
              .join('')}</ul>`
          : '<p class="muted">No entries yet.</p>'
      }
    </div>`;
}

// ---------- ammo inventory ----------

export function viewAmmo(gunId, loadId) {
  const gun = store.findGun(state, gunId);
  const load = gun?.loads.find((l) => l.id === loadId);
  if (!load) return '<div class="card">Load not found.</div>';
  const a = load.ammo;
  const byLot = store.chronoByLot(load);
  const today = new Date().toISOString().slice(0, 10);
  const lots = [...a.lots].sort((x, y) => String(y.date).localeCompare(String(x.date)));
  return `
    <div class="card">
      <div class="row space"><h2>Ammo</h2><a class="btn small" href="#rifle/${gun.id}">← ${esc(store.gunLabel(gun))}</a></div>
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
                  <button class="btn small danger" data-action="ammo-lot-delete" data-gun="${gun.id}" data-load="${load.id}" data-lot="${x.id}" aria-label="Delete lot">✕</button></li>`;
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
// { velocities (fps), unit, source }

export function viewChrono(gunId, loadId) {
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
      <div class="row space"><h2>Chronograph</h2><a class="btn small" href="#rifle/${gun.id}">← ${esc(store.gunLabel(gun))}</a></div>
      <p class="muted">${esc(store.gunLabel(gun))} · ${esc(store.loadLabel(load))} · MV now ${esc(load.muzzleVelocity)} fps${load.mvTempF !== '' ? ` at ${fmt(showTemp(Number(load.mvTempF)), 0)} ${tempLabel()}` : ''}</p>
    </div>
    <form class="card" data-form="chrono" data-gun="${gun.id}" data-load="${load.id}">
      <h2>Add a session</h2>
      <label class="btn">Import chronograph file (CSV)<input type="file" accept=".csv,.txt,text/csv,text/plain" data-action="chrono-file" hidden></label>
      <p class="hint">Garmin Xero, LabRadar and most others export CSV. Or type / paste the speeds, one per line:</p>
      <textarea name="paste" rows="4" data-chrono-paste aria-label="Velocities, one per line" placeholder="2701&#10;2695&#10;2704"></textarea>
      <div class="grid">
        <label>Units<select name="unit" data-chrono-unit><option value="fps">fps</option><option value="m/s">m/s</option></select></label>
        <label>Temperature (${tempLabel()})<input name="tempF" inputmode="decimal" value="${esc(Number.isFinite(t) ? fmtIn(showTemp(t), 0) : '')}"></label>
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
            <p>From ${ts.sessions} sessions: <b>${fmt(UNITS.perTemp.show(ts.fpsPerF), 2)} fps per ${tempLabel()}</b> (${fmt(UNITS.perTemp.show(ts.fpsPerF) * 10, 0)} fps per 10 ${tempLabel()}).</p>
            <button class="btn" data-action="chrono-use-ts" data-gun="${gun.id}" data-load="${load.id}">Use for this load</button>
            <p class="hint">The calculator then adjusts muzzle velocity for the day's temperature. Powder temperature follows air temperature only roughly: keep ammo out of the sun.</p></div>`
        : load.chrono.length
          ? `<p class="hint card">Save sessions on days at least ${S().tempUnit === 'C' ? '8 °C' : '15 °F'} apart to work out temperature sensitivity.</p>`
          : ''
    }
    <div class="card">
      <h2>Sessions</h2>
      ${
        sessions.length
          ? `<ul class="log-list">${sessions
              .map(
                (x) => `<li><div><b>${fmt(x.avg, 0)} fps</b> · SD ${fmt(x.sd, 1)} · ES ${fmt(x.es, 0)} · ${x.n} shots
                  <div class="muted small">${esc(x.date)}${Number.isFinite(x.tempF) ? ` · ${fmt(showTemp(x.tempF), 0)} ${tempLabel()}` : ''}${x.lot ? ` · lot ${esc(x.lot)}` : ''}${x.notes ? ` · ${esc(x.notes)}` : ''}</div></div>
                  <div class="row tight">
                    <button class="btn small" data-action="chrono-use" data-gun="${gun.id}" data-load="${load.id}" data-session="${x.id}">Use as MV</button>
                    <button class="btn small danger" data-action="chrono-delete" data-gun="${gun.id}" data-load="${load.id}" data-session="${x.id}" aria-label="Delete session">✕</button>
                  </div></li>`,
              )
              .join('')}</ul>`
          : '<p class="muted">No sessions yet.</p>'
      }
    </div>`;
}

function chronoPreview() {
  if (!ui.chronoDraft?.velocities.length) return '<p class="hint">Speeds will be summarised here.</p>';
  const st = chronoStats(ui.chronoDraft.velocities);
  return `<div class="stats">
      <div><b>${fmt(st.avg, 0)}</b><small>avg fps</small></div>
      <div><b>${fmt(st.sd, 1)}</b><small>SD</small></div>
      <div><b>${fmt(st.es, 0)}</b><small>ES</small></div>
      <div><b>${st.n}</b><small>shots</small></div>
    </div><p class="hint">Read ${st.n} speeds (${esc(ui.chronoDraft.source)}${ui.chronoDraft.unit === 'm/s' ? ', converted from m/s' : ''}).</p>`;
}

export function updateChronoDraft(text, unitOverride) {
  const parsed = parseChrono(text);
  const unitSel = document.querySelector('[data-chrono-unit]');
  const unit = unitOverride || parsed.unit || guessUnit(parsed.velocities);
  if (unitSel && !unitOverride) unitSel.value = unit;
  ui.chronoDraft = {
    raw: text,
    unit,
    source: parsed.source,
    velocities: parsed.velocities.map((v) => (unit === 'm/s' ? v / 0.3048 : v)),
  };
  const pv = document.getElementById('chrono-preview');
  if (pv) pv.innerHTML = chronoPreview();
}

// ---------- DOPE ----------

export function viewDope(gunId, loadId) {
  if (gunId && loadId) state.selection = { gunId, loadId };
  ensureSelection();
  const { gun, load } = selected();
  if (!gun || !load) return noProfiles();
  const o = gun.optic;
  const tu = o.turretUnits;
  const p = ui.pendingDope || {};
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
          <span><b>${esc(d.elev)}</b> ${esc(d.units)}${
            holdOptic(gun)
              ? ` <span class="muted">(hold ${fmtHold(Math.abs(holdLen(toRad(d.units, num(d.elev) * trackingOf(gun)), d.rangeM)))} ${holdUnit()} ${num(d.elev) >= 0 ? 'high' : 'low'})</span>`
              : d.heldBdc !== undefined
                ? ` <span class="muted">(held ${esc(d.heldBdc)}${d.heldPower ? ` at ${esc(d.heldPower)}×` : ''})</span>`
                : ''
          }${d.wind ? ` · wind ${esc(d.wind)}` : ''}</span>
        </div>
        ${store.dopeFromOtherScope(gun, d) ? `<div class="small warn-text">Shot with ${esc(d.scope)}, not the scope on now: not used for truing or the Shoot tab.</div>` : ''}
        ${store.dopeSetup(d) ? `<div class="small muted">Setup: ${esc(store.dopeSetup(d))}${Number(d.setup?.mvFps) ? ` (${d.setup.mvFps > 0 ? '+' : ''}${d.setup.mvFps} fps)` : ''}</div>` : ''}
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
      <p class="muted">DOPE is saved for this rifle and this load only. Record what you actually ${holdOptic(gun) || bdcOptic(gun) ? 'held' : 'dialed'} to hit, with the day's conditions.</p>
    </div>
    <form class="card" data-form="dope">
      <h2>Add DOPE</h2>
      <div class="grid">
        <label>Range (${ru()})<input name="range" inputmode="decimal" required value="${esc(p.range ?? '')}"></label>
        ${
          holdOptic(gun)
            ? `<label>Hold used (${holdUnit()}, − if low) ${tip('redDotHolds')}<input name="elev" inputmode="decimal" required value="${esc(p.heldLen ?? '')}" placeholder="e.g. 8 for 8 ${holdUnit()} high"></label>`
            : bdcOptic(gun)
              ? `<label>Hold used (${esc(o.reticleUnits || tu)}, or a mark) ${tip('reticleStyle')}<input name="elev" required value="${esc(p.heldBdc ?? p.elev ?? '')}" placeholder="e.g. 6.9, shoe, #2" autocomplete="off"><small class="muted">BDC: what you held${powerNote(gun) ? ` ${esc(powerNote(gun))}` : ''}. A number in ${esc(o.reticleUnits || tu)} (− if under), or a mark: dot, shoe, #1, #2…</small></label>`
              : `<label>Elevation dialed (${tu})<input name="elev" inputmode="decimal" required value="${esc(p.elev ?? '')}"></label>`
        }
        <label>Windage used<input name="wind" value="${esc(p.wind ?? '')}" placeholder="e.g. L 0.4"></label>
        <label>Date<input name="date" type="date" value="${esc(p.date ?? today)}"></label>
      </div>
      <label class="full">Notes<input name="notes" value="${esc(p.notes ?? '')}" placeholder="e.g. first-round hit, 5 shots"></label>
      <p class="hint">Saved with today's conditions from the Shoot tab (${safeAir()}).</p>
      <button class="btn primary" type="submit">Save entry</button>
    </form>
    <div class="card">
      <div class="row space"><h2>Saved DOPE ${tip('dope')}</h2>${entries.length ? '<button class="btn small" data-action="dope-csv">Export CSV</button>' : ''}</div>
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
    return (
      solve(gun, { ...load, mvChangeFps: Number(d.setup?.mvFps) || 0 }, dopeEnv(d), { windMph: 0, spinDrift: false }, [d.rangeM]).rows[0]?.velocityFps ?? null
    );
  } catch {
    return null;
  }
}

export function dopeEnv(d) {
  const c = d.conditions || {};
  return {
    tempF: Number.isFinite(num(c.tempF)) ? num(c.tempF) : 59,
    pressureInHg: num(c.pressureInHg) > 0 ? num(c.pressureInHg) : 29.92,
    humidity: num(c.humidity) || 0,
  };
}

export const TRUING_KIND = { mv: ['muzzle velocity', 'muzzleVelocity', ' fps'], bc: ['BC', 'bc', ''] };

// ---------- truing from several DOPE entries ----------

/** The angle that really hit, for a DOPE entry (tracking and setup undone). */
function dopeElevRad(gun, d) {
  return toRad(d.units, num(d.elev) * trackingOf(gun)) + (d.setup ? Math.atan2(Number(d.setup.upIn) || 0, 3600) : 0);
}

function fitEntries(gun, load) {
  return [...load.dope].filter((d) => d.rangeM > 0 && Number.isFinite(num(d.elev)) && !store.dopeFromOtherScope(gun, d)).sort((a, b) => a.rangeM - b.rangeM);
}

function fitCard(gun, load) {
  if (ui.fitState.loadId !== load.id) ui.fitState = { loadId: load.id, exclude: new Set(), result: null };
  const entries = fitEntries(gun, load);
  if (entries.length < 2) return '';
  const tu = gun.optic.turretUnits;
  const d = tu === 'MIL' ? 2 : 2;
  const r = ui.fitState.result;
  const used = entries.filter((x) => !ui.fitState.exclude.has(x.id));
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
          `<li><label class="check"><input type="checkbox" data-fit-entry="${x.id}" ${ui.fitState.exclude.has(x.id) ? '' : 'checked'}> ${fmt(mToRange(x.rangeM, ru()), 0)} ${ru()} · ${esc(x.elev)} ${esc(x.units)} <span class="muted small">${esc(x.date || '')}</span></label></li>`,
      )
      .join('')}</ul>
    <button class="btn" data-action="fit-run" ${used.length ? '' : 'disabled'}>Work it out (${used.length} entr${used.length === 1 ? 'y' : 'ies'})</button>
    ${table}
    ${change}
  </div>`;
}

export function runFit() {
  const { gun, load } = selected();
  const used = fitEntries(gun, load).filter((x) => !ui.fitState.exclude.has(x.id));
  const tl = truingLoad(gun, load);
  const points = used.map((x) => ({
    rangeM: x.rangeM,
    elevRad: dopeElevRad(gun, x) + tl.addRad,
    env: dopeEnv(x),
    shot: { lookAngleDeg: 0, windMph: 0, spinDrift: false },
    mvChangeFps: Number(x.setup?.mvFps) || 0,
  }));
  const r = fitMvBc(gun, tl.load, points);
  if (!r) {
    toast('No muzzle velocity and BC within range fit those entries. Check sight height, zero and the entries.', true);
    ui.fitState.result = null;
  } else ui.fitState.result = { ...r, ids: used.map((x) => x.id) };
  rerender();
}

export function applyFit() {
  const { load } = selected();
  const r = ui.fitState.result;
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
  const prevSource = load.mvSource || '';
  for (const [kind, from, to] of parts) {
    load[TRUING_KIND[kind][1]] = to;
    load.truing = [...(load.truing || []), { id: store.newId(), date, kind, from, to, group, fitN: r.ids.length, prevSource }];
  }
  load.mvSource = 'trued';
  store.markImportant(state, `You trued ${store.loadLabel(load)}`);
  ui.fitState.result = null;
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
    <h2>Truing history ${tip('truing')}</h2>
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

export function conditionsSnapshot() {
  const env = envFromConditions();
  const snap = { tempF: env.tempF, pressureInHg: env.pressureInHg, humidity: env.humidity };
  if (Number.isFinite(env.tempF) && env.pressureInHg > 0) snap.densityAltitudeFt = airProperties(env).densityAltitudeFt;
  if (Number.isFinite(env.latitude)) snap.latitude = env.latitude;
  return snap;
}
