// Rifle checkup: one page listing what's missing or questionable for every
// rifle and load, each item linking to the field that fixes it.
import * as store from './store.js';
import { state, esc, zeroWith } from './ui-core.js';
import { suppressorMismatch } from './suppressors.js';
import { libraryReticlesFor } from './scopes.js';
import { cartridgeFor, diameterMismatch, mvUnconfirmed } from './cartridges.js';

// Severity: 'fix' changes the numbers a lot, 'check' is worth a look,
// 'tip' is optional. Only 'check' and 'tip' items can be dismissed.
const ORDER = { fix: 0, check: 1, tip: 2 };

/** Items for one rifle and its loads: [{ key, level, text, href }]. */
export function checkupItems(gun) {
  const g = gun;
  const out = [];
  const add = (key, level, text, href) => out.push({ key: `${g.id}:${key}`, level, text, href });
  const gunHref = (field) => `#gun/${g.id}/${field}`;

  if (!String(g.caliber || '').trim()) add('caliber', 'fix', 'No caliber: the library and the wrong-bullet check need it.', gunHref('caliber'));
  else if (!cartridgeFor(g.caliber))
    add('caliber-unknown', 'tip', `The app doesn't recognise the caliber "${g.caliber}", so it can't check bullets against it.`, gunHref('caliber'));
  if (!(Number(g.barrelLength) > 0))
    add('barrel', 'check', "No barrel length: factory velocities can't be estimated for your barrel.", gunHref('barrelLength'));
  const rets = g.optic?.reticle ? [] : libraryReticlesFor(g.optic);
  if (rets.length > 1)
    add(
      'reticle',
      'check',
      `Which reticle is in your ${g.optic.name}? It's sold with ${rets.map((r) => r.name).join(', ')}: pick yours so holds are drawn right.`,
      gunHref('optic.reticle'),
    );
  if (g.optic?.reticleStyle === 'bdc' && !String(g.optic.bdcMarks || '').trim())
    add(
      'bdc-marks',
      'check',
      `Enter the ${g.optic.reticle || 'BDC'} holdover marks from your manual so the app can name the mark to hold on.`,
      gunHref('optic.bdcMarks'),
    );
  if (!g.action) add('action', 'tip', 'Bolt gun or AR? Set the action: it changes the sight height checks and how the helper measures.', gunHref('action'));
  if (!(Number(g.sightHeight) > 0)) add('sight', 'fix', 'No sight height.', gunHref('sightHeight'));
  else if (g.action === 'ar' && Number(g.sightHeight) < 2)
    add(
      'sight-ar',
      'fix',
      `Sight height is ${Number(g.sightHeight)} in on an AR. With the scope on a riser mount it is usually 2.5–2.8 in: measure it, every close-range hold depends on it.`,
      gunHref('sightHeight'),
    );
  else if (Number(g.sightHeight) === 1.5)
    add(
      'sight-default',
      'check',
      `Sight height is 1.5 in, the default. Measure it${g.action === 'bolt' ? ' (a bolt gun is usually 1.5–2.2 in)' : ' (an AR is often 2.5–2.8 in)'}: it changes every close-range hold.`,
      gunHref('sightHeight'),
    );
  const holdsOnly = g.optic?.kind === 'dot' || g.optic?.kind === 'digital';
  if (!holdsOnly && !(Number(g.optic?.maxElevation) > 0))
    add('travel', 'tip', "No scope elevation travel: the app can't tell you when a shot needs more than the turret has.", gunHref('optic.maxElevation'));
  if (g.optic?.kind !== 'digital' && !(Number(g.optic?.clickValue) > 0)) add('click', 'fix', 'No click value for the scope.', gunHref('optic.clickValue'));
  if (!g.loads.length) add('noloads', 'fix', 'No loads yet.', `#load/${g.id}/new`);
  (g.zeroShifts || []).forEach((z, i) => {
    const can = z.suppressor;
    const bad = can && suppressorMismatch(can, cartridgeFor(g.caliber)?.diameter);
    if (bad) add(`shift-${z.id}-can`, 'fix', `${z.name}: ${bad}`, gunHref(`shift_${i}_name`));
    const isCan = can || /suppress|silenc|\bcan\b/i.test(z.name || '');
    if (!isCan) return;
    if (!Number(z.upIn) && !Number(z.rightIn))
      add(
        `shift-${z.id}-poi`,
        'check',
        `${z.name}: the impact shift with it on isn't measured yet, so it counts as none. Shoot a group at 100 yd with it on and enter Up and Right.`,
        gunHref(`shift_${i}_up`),
      );
    if (!Number(z.mvFps))
      add(
        `shift-${z.id}-mv`,
        'tip',
        `${z.name}: no velocity change. Chronograph a string with it on (usually 0–50 fps faster) and enter the difference.`,
        gunHref(`shift_${i}_mv`),
      );
  });

  for (const l of g.loads) {
    const name = store.loadLabel(l);
    const href = (field) => `#load/${g.id}/${l.id}/${field}`;
    const addL = (key, level, text, h) => add(`${l.id}:${key}`, level, `${name}: ${text}`, h);
    if (!(Number(l.bc) > 0)) addL('bc', 'fix', 'no BC.', href('bc'));
    if (!(Number(l.muzzleVelocity) > 0)) addL('mv', 'fix', 'no muzzle velocity.', href('muzzleVelocity'));
    else if (mvUnconfirmed(l))
      addL(
        'mv-unconfirmed',
        'check',
        `velocity ${l.muzzleVelocity} fps is ${l.mvSource === 'estimate' ? 'an estimate' : 'not chronographed or trued'}.`,
        `#chrono/${g.id}/${l.id}`,
      );
    if (!(Number(l.diameter) > 0)) addL('dia', 'check', 'no bullet diameter.', href('diameter'));
    const m = diameterMismatch(g, l);
    if (m) addL('mismatch', 'fix', `bullet is ${m.have.toFixed(3)} in but a ${m.cartridge} takes ${m.want.toFixed(3)} in.`, href('diameter'));
    if (!(Number(l.weight) > 0)) addL('weight', 'fix', 'no bullet weight.', href('weight'));
    const zw = zeroWith(g, l);
    if (zw && !zw.shift.upIn && !zw.shift.rightIn)
      addL('zw-offset', 'check', `shot on the ${store.loadLabel(zw.zeroLoad)} zero, but its impact at 100 yd isn't measured yet.`, href('zeroWithUpIn'));
    if (!(Number(l.mvTempSensitivity) > 0) && Number(l.muzzleVelocity) > 1200)
      addL('tempsens', 'tip', "no powder temperature sensitivity: velocity won't follow hot or cold days.", href('mvTempSensitivity'));
    if (!l.dope.length) addL('nodope', 'tip', 'no DOPE saved yet: confirm a few distances and save them.', `#dope/${g.id}/${l.id}`);
  }
  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}

const LABEL = { fix: 'Fix', check: 'Check', tip: 'Optional' };

/** Open items (not dismissed) across all rifles. */
export function openItems() {
  const done = state.checkupOk || {};
  return state.guns.flatMap((g) => checkupItems(g).filter((x) => !done[x.key]));
}

export function viewCheckup() {
  const done = state.checkupOk || {};
  if (!state.guns.length) return '<div class="card"><h2>Rifle checkup</h2><p>Add a rifle first.</p><a class="btn" href="#gun/new">Add a rifle</a></div>';
  const cards = state.guns
    .map((g) => {
      const all = checkupItems(g);
      const items = all.filter((x) => !done[x.key]);
      const hidden = all.length - items.length;
      const list = items.length
        ? `<ul class="checkup-list">${items
            .map(
              (x) => `<li class="ck-${x.level}"><span class="ck-tag">${LABEL[x.level]}</span>
                <a href="${x.href}">${esc(x.text)}</a>${
                  x.level !== 'fix' ? ` <button class="linkish small" data-action="checkup-ok" data-key="${esc(x.key)}">It's fine</button>` : ''
                }</li>`,
            )
            .join('')}</ul>`
        : '<p class="ok-text">Nothing missing. 👍</p>';
      return `<div class="card"><h2>${esc(store.gunLabel(g))}</h2>${list}${
        hidden
          ? `<p class="muted small">${hidden} item${hidden === 1 ? '' : 's'} marked fine. <button class="linkish" data-action="checkup-reset" data-gun="${g.id}">Show them</button></p>`
          : ''
      }</div>`;
    })
    .join('');
  const n = openItems().filter((x) => x.level === 'fix').length;
  return `<div class="card"><h2>Rifle checkup</h2><p class="hint">What's missing or worth a look for each rifle and load. Tap an item to go to the field that fixes it. <b>Fix</b> items change the numbers a lot${
    n ? ` (${n} open)` : ''
  }; <b>Check</b> items are worth confirming; <b>Optional</b> ones add accuracy in some conditions.</p></div>${cards}`;
}
