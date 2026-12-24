import * as store from './store.js';
import { bdcParseHold, bdcShort } from './reticle.js';
import { trueMuzzleVelocity, trueBallisticCoefficient, trackingPercent } from './solver.js';
import { gunFileJson } from './share.js';
import { parseChrono, guessUnit, stats as chronoStats, tempSensitivity } from './chrono.js';
import { parseKestrel } from './kestrel.js';
import { getPosition, fetchConditions, relativeWindDeg, degToClock } from './weather.js';
import { readHeading, readTilt } from './compass.js';
import { tableToPng } from './cardimage.js';
import { specSearchUrl, autoFillReticles } from './scopes.js';
import { suppressorByKey, suppressorFields } from './suppressors.js';
import { diameterMismatch, mvUnconfirmed } from './cartridges.js';
import { viewFieldTest, fieldMark, fieldNote, copyFieldReport } from './ui-fieldtest.js';
import { radTo, toRad, rangeToM, mToRange } from './units.js';
import {
  S,
  UNITS,
  activeShift,
  setupText,
  app,
  computeAt,
  computeShot,
  dialElev,
  dirLabel,
  ensureSelection,
  fmt,
  metric,
  num,
  persist,
  readLen,
  fmtLen,
  showLen,
  readPress,
  readShift,
  readTemp,
  readWind,
  ru,
  sampleGun,
  selected,
  setState,
  showPress,
  showTemp,
  state,
  tabs,
  tempLabel,
  toast,
  trackingOf,
  truingLoad,
  ui,
  undoPoint,
  viewSetup,
  windLabel,
  holdOptic,
  bdcOptic,
  bdcOf,
  retHold,
  retScale,
  holdUnit,
} from './ui-core.js';
import { viewRecipes, viewRecipeForm, loadFromRecipe } from './ui-recipes.js';
import {
  flagMph,
  fmtIn,
  refreshDerived,
  refreshTargets,
  shotLogHtml,
  speakSolution,
  spot,
  spotCorrection,
  spotOutHtml,
  talk,
  viewShoot,
  viewShots,
  wezOutHtml,
  wezSet,
} from './ui-shoot.js';
import {
  miniCards,
  setSpan,
  stageCards,
  stageSet,
  timerLiveHtml,
  timerSet,
  timerShot,
  timerStart,
  timerStop,
  viewCard,
  viewAllCards,
  viewMiniCard,
  viewStageCard,
  viewTimer,
} from './ui-cards.js';
import {
  TRUING_KIND,
  applyFit,
  conditionsSnapshot,
  devPreview,
  dopeEnv,
  fillLoadForm,
  fillScopeForm,
  scopeResultsHtml,
  canResultsHtml,
  canChosenHtml,
  canWarning,
  libResultsHtml,
  mismatchText,
  viewAddLoads,
  reestimates,
  loadFromFactory,
  readForm,
  renderIncoming,
  renderShareCode,
  runFit,
  shareOpts,
  updateChronoDraft,
  validateNumbers,
  viewAmmo,
  viewChrono,
  viewDevList,
  viewDevTest,
  viewDope,
  viewGunForm,
  viewGuns,
  viewLoadForm,
  viewLog,
  viewRifle,
  viewShareGun,
  fillReticle,
} from './ui-rifles.js';
import { drawMap, initMap, locateMe, setMapMode, viewMap, saveArea, deleteArea, showArea, setLayer, startFollow, stopFollow } from './ui-map.js';
import { viewHunts, viewHuntForm, readHuntForm, huntMapRange } from './ui-hunts.js';
import { conditionsSnapshot as huntConditions } from './ui-rifles.js';
import { viewCheckup } from './ui-checkup.js';
import { viewCompare, comparePicks } from './ui-compare.js';
import { viewProgress, chartTip } from './ui-progress.js';

const comparePicksKeys = () => {
  const p = comparePicks();
  return { a: p.a?.key, b: p.b?.key };
};
import {
  saveBackupFile,
  shareBackup,
  showTip,
  viewHelp,
  viewSettings,
  viewSafety,
  tourFocus,
  TOUR,
  viewPrivacy,
  viewShareApp,
  renderAppCode,
  appUrl,
} from './ui-settings.js';

// ---------- routing ----------

function route() {
  const hash = location.hash.replace(/^#/, '') || 'shoot';
  const [name, a, b, c] = hash.split('/');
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
    case 'rifle':
      html = viewRifle(a);
      tab = 'guns';
      break;
    case 'gun':
      html = viewGunForm(a || 'new');
      tab = 'guns';
      break;
    case 'load':
      html = viewLoadForm(a, b || 'new');
      tab = 'guns';
      break;
    case 'addloads':
      html = viewAddLoads(a);
      tab = 'guns';
      break;
    case 'cards':
      html = viewAllCards(a);
      tab = 'card';
      break;
    case 'privacy':
      html = viewPrivacy();
      tab = 'settings';
      break;
    case 'shareapp':
      html = viewShareApp();
      tab = 'settings';
      break;
    case 'safety':
      html = viewSafety();
      tab = 'settings';
      break;
    case 'checkup':
      html = viewCheckup();
      tab = 'guns';
      break;
    case 'recipes':
      html = viewRecipes();
      tab = 'guns';
      break;
    case 'recipe':
      html = viewRecipeForm(a || 'new');
      tab = 'guns';
      break;
    case 'compare':
      html = viewCompare();
      tab = 'card';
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
    case 'progress':
      html = viewProgress(a);
      tab = 'shoot';
      break;
    case 'ammo':
      html = viewAmmo(a, b);
      tab = 'guns';
      break;
    case 'chrono':
      if (name !== route.last) ui.chronoDraft = null;
      html = viewChrono(a, b);
      tab = 'guns';
      break;
    case 'settings':
      html = viewSettings();
      break;
    case 'fieldtest':
      html = viewFieldTest();
      tab = 'settings';
      break;
    case 'help':
      html = viewHelp();
      tab = 'settings';
      break;
    case 'dev':
      html = b ? viewDevTest(a, b) : viewDevList(a);
      tab = 'guns';
      break;
    case 'map':
      html = viewMap();
      tab = 'shoot';
      break;
    case 'hunts':
      ui.huntDraft = null;
      html = viewHunts();
      tab = 'shoot';
      break;
    case 'hunt':
      html = viewHuntForm(a || 'new');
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
    case 'setup':
      html = viewSetup();
      tab = 'guns';
      break;
    case 'quick':
    case 'talk':
      // Home-screen shortcuts: open Trigger view (and, for Talk, start listening).
      S().quickView = true;
      history.replaceState(null, '', '#shoot');
      html = viewShoot();
      tab = 'shoot';
      if (name === 'talk') setTimeout(() => document.querySelector('[data-action="talk"]')?.click(), 300);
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
  ui.wantAwake = !!S().keepAwake && (tab === 'shoot' || name === 'timer');
  updateWakeLock();
  document.body.classList.toggle('printing-minicard', name === 'minicard' || name === 'stagecard');
  route.last = name;
  if (name !== 'map') stopFollow(); // GPS off when you leave the map, to save battery
  app.innerHTML = html;
  if (name === 'sharegun') renderShareCode(a);
  if (name === 'map') initMap();
  if (name === 'settings') showStorageEstimate();
  if (name === 'shareapp') renderAppCode();
  if (tab === 'shoot') tourFocus();
  document.body.classList.toggle('touring', !!app.querySelector('.tour'));
  if (name === 'share') renderIncoming(hash.slice('share/'.length));
  // A field to go to (from the checkup): #gun/<id>/<field>, #load/<gun>/<load>/<field>.
  const focus = name === 'gun' ? b : name === 'load' ? c : null;
  route.focused = !!focus && focusField(focus);
  for (const t of tabs.querySelectorAll('a')) {
    t.classList.toggle('on', t.dataset.tab === tab);
    if (t.dataset.tab === tab) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  }
  persist();
}

// ---------- keep the screen on ----------

// While the Shoot tab or the stage timer is open, ask Android not to dim
// and lock the screen. The browser drops the lock when the app goes to the
// background, so it is asked for again on return.

async function updateWakeLock() {
  if (!('wakeLock' in navigator)) return;
  try {
    if (ui.wantAwake && !ui.wakeLock && document.visibilityState === 'visible') {
      ui.wakeLock = await navigator.wakeLock.request('screen');
      ui.wakeLock.addEventListener('release', () => (ui.wakeLock = null));
    } else if (!ui.wantAwake && ui.wakeLock) {
      await ui.wakeLock.release();
      ui.wakeLock = null;
    }
  } catch {
    ui.wakeLock = null; // battery saver, or not allowed: the phone just dims as usual
  }
}
document.addEventListener('visibilitychange', updateWakeLock);

function focusField(name) {
  const el = app.querySelector(`[name="${CSS.escape(name)}"]`);
  if (!el) return false;
  const d = el.closest('details');
  if (d) d.open = true;
  el.scrollIntoView({ block: 'center' });
  el.focus({ preventScroll: true });
  el.closest('label')?.classList.add('flash');
  return true;
}

export function rerender() {
  const y = window.scrollY;
  route();
  window.scrollTo(0, y);
}

// ---------- events ----------

app.addEventListener('input', (e) => {
  const el = e.target;
  if (el.hasAttribute('data-dev-paste')) {
    ui.devDraft = { velocities: parseChrono(el.value).velocities.filter((x) => x > 0) };
    document.getElementById('dev-preview').innerHTML = devPreview();
    return;
  }
  if (el.hasAttribute('data-chrono-paste')) {
    updateChronoDraft(el.value);
    return;
  }
  if (el.dataset.fieldNote) {
    fieldNote(el.dataset.fieldNote, el.value);
    return;
  }
  if (el.hasAttribute('data-can-search')) {
    const i = el.dataset.canSearch;
    document.getElementById(`can-results-${i}`).innerHTML = canResultsHtml(el.value, i);
    return;
  }
  if (el.hasAttribute('data-scope-search')) {
    document.getElementById('scope-results').innerHTML = scopeResultsHtml(el.value);
    return;
  }
  if (el.name === 'muzzleVelocity' && el.form?.dataset.form === 'load' && el.form.elements.mvSource) {
    el.form.elements.mvSource.value = 'manual';
  }
  if (el.hasAttribute('data-lib-search')) {
    document.getElementById('lib-results').innerHTML = libResultsHtml(el.value);
    return;
  }
  if (el.dataset.fitEntry) {
    if (el.checked) ui.fitState.exclude.delete(el.dataset.fitEntry);
    else ui.fitState.exclude.add(el.dataset.fitEntry);
    ui.fitState.result = null;
    rerender();
    return;
  }
  if (el.dataset.wez) {
    const k = el.dataset.wez;
    const v = el.value.trim();
    S().wez = { ...wezSet(), [k]: (k === 'widthIn' || k === 'heightIn') && Number.isFinite(num(v)) ? Number(readLen(num(v)).toFixed(3)) : v };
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
  if (el.dataset.minicard && el.tagName === 'INPUT' && ['from', 'to', 'step'].includes(el.dataset.minicard)) {
    const { gun, load } = selected();
    if (gun && load) setSpan(gun, load, 'mini', el.dataset.minicard, el.value.trim());
    persist();
    const sheet = document.getElementById('minicard-sheet');
    if (sheet) sheet.innerHTML = miniCards();
    return;
  }
  if (el.dataset.minicard && el.tagName === 'INPUT') {
    S().minicard = { ...S().minicard, [el.dataset.minicard]: el.type === 'checkbox' ? el.checked : el.value.trim() };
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
    case 'cond.ammoTemp':
      c.ammoTempF = Number.isFinite(n) ? readTemp(n) : '';
      c.ammoTempAt = Number.isFinite(n) ? new Date().toISOString() : '';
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
    case 'card.step': {
      const { gun, load } = selected();
      if (gun && load) setSpan(gun, load, 'card', bind.split('.')[1], v);
      break;
    }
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
    ui.pendingDope = null;
    if (location.hash.startsWith('#dope/')) location.hash = `#dope/${gunId}/${loadId}`;
    else rerender();
    return;
  }
  if (el.name === 'action' && el.closest('form[data-form="gun"]')) {
    const form = el.closest('form');
    form.dataset.gunAction = el.value;
    const sh = form.elements.sightHeight;
    const bolt = document.querySelector('[data-sh="bolt"]');
    if (bolt && el.value === 'ar' && ['0.70', '1.78'].includes(bolt.value)) bolt.value = '';
    if (el.value === 'ar' && sh && Math.abs(readLen(num(sh.value)) - 1.5) < 0.01)
      toast('ARs usually sit 2.5–2.8 in above the bore (a riser mount), not 1.5: measure it with the helper below.');
    return;
  }
  if (el.name === 'optic.reticleStyle') {
    const form = el.closest('form');
    if (form) form.dataset.reticle = el.value;
    return;
  }
  if (el.name === 'optic.reticle') {
    const form = el.closest('form');
    if (form && fillReticle(form, el.value)) toast(`${el.value.trim()}: style filled in from the library.`);
    return;
  }
  if (el.name === 'optic.kind') {
    const form = el.closest('form');
    if (form) form.dataset.optic = el.value;
    return;
  }
  if (el.dataset.action === 'progress-load') {
    ui.progressLoad = el.value;
    rerender();
    return;
  }
  if (el.dataset.action === 'progress-setup') {
    ui.progressSetup = el.value === '*' ? null : el.value;
    rerender();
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
  if (el.dataset.action === 'cold-apply') {
    const g = store.findGun(state, el.dataset.gun);
    if (g) g.coldBoreApply = el.checked;
    persist();
    return;
  }
  if (el.dataset.action === 'map-layer') {
    setLayer(el.value);
    return;
  }
  if (el.dataset.action === 'map-follow') {
    if (el.checked) startFollow();
    else stopFollow();
    return;
  }
  if (el.dataset.action === 'map-toggle') {
    state.map[el.dataset.key] = el.checked;
    persist();
    drawMap();
    return;
  }
  if (el.dataset.action === 'hold-elev') {
    state.shot.holdElev = el.checked;
    persist();
    refreshDerived();
    return;
  }
  if (el.hasAttribute('data-chrono-unit')) {
    if (ui.chronoDraft) updateChronoDraft(ui.chronoDraft.raw, el.value);
    return;
  }
  if (el.dataset.action === 'dev-file' && el.files?.[0]) {
    const text = await el.files[0].text();
    el.value = '';
    const parsed = parseChrono(text);
    const metric = (parsed.unit || guessUnit(parsed.velocities)) === 'm/s';
    const fps = parsed.velocities.map((x) => (metric ? x / 0.3048 : x));
    ui.devDraft = { velocities: fps };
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
    if (ta) ta.value = ui.chronoDraft.velocities.map((v) => fmtIn(ui.chronoDraft.unit === 'm/s' ? v * 0.3048 : v, 1)).join('\n');
    if (!ui.chronoDraft.velocities.length) toast('No speeds found in that file.', true);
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
  if (el.dataset.compare) {
    state.compare = { ...comparePicksKeys(), [el.dataset.compare]: el.value };
    persist();
    rerender();
    return;
  }
  if (el.dataset.minicard) {
    S().minicard = { ...S().minicard, [el.dataset.minicard]: el.type === 'checkbox' ? el.checked : el.value.trim() };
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
      ui.pendingImport = { name: f.name, data };
      rerender();
      document.getElementById('backup')?.scrollIntoView({ block: 'center' });
    } catch (err) {
      toast(err.message || 'Could not read that file.', true);
    }
  }
});

// Tap or hover a point on a chart to read it.
app.addEventListener('click', (e) => chartTip(e.target));
app.addEventListener('pointerover', (e) => chartTip(e.target));
app.addEventListener('focusin', (e) => chartTip(e.target));

// Cards that fold remember whether you left them open. Only a tap counts,
// not the browser opening one while it draws the page.
app.addEventListener('click', (e) => {
  const sum = e.target.closest('summary');
  const d = sum?.parentElement;
  if (!d?.dataset.remember) return;
  setTimeout(() => {
    S().openCards = { ...(S().openCards || {}), [d.dataset.remember]: d.open };
    persist();
  });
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
    case 'wind-clear':
      sh.windMph = 0;
      sh.windZonesOn = false;
      ui.windCarried = null;
      persist();
      rerender();
      break;
    case 'wind-ok':
      ui.windCarried = null;
      rerender();
      break;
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
      if (!x || !undoPoint(`Lot ${x.lot || '(no number)'} deleted. The rounds on hand stay: edit the count if they are gone.`)) return;
      l.ammo.lots = l.ammo.lots.filter((y) => y !== x);
      persist();
      rerender();
      break;
    }
    case 'delete-log': {
      const g = store.findGun(state, btn.dataset.gun);
      store.snapshot(state, 'Before deleting a log entry');
      undoPoint('Log entry deleted.');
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
      if (btn.dataset.key === 'layer' && ui.leafletMap) {
        for (const l of Object.values(ui.mapLayers)) l.remove();
        ui.mapLayers[btn.dataset.val].addTo(ui.leafletMap);
      }
      persist();
      break;
    case 'map-gps':
      await locateMe(true);
      break;
    case 'map-hunt': {
      if (!ui.mapCalc) break;
      ui.huntDraft = null;
      ui.huntSeed = { kill: { ...state.map.target }, shotFrom: state.map.me ? { ...state.map.me } : null, rangeM: Math.round(ui.mapCalc.rangeM * 10) / 10 };
      location.hash = '#hunt/new';
      break;
    }
    case 'offline-save': {
      const name = (document.querySelector('[data-offline-name]')?.value || '').trim();
      btn.disabled = true;
      const r = await saveArea(name);
      btn.disabled = false;
      if (r) {
        const prog = document.getElementById('offline-progress')?.textContent;
        rerender();
        const p2 = document.getElementById('offline-progress');
        if (p2 && prog) p2.textContent = prog;
      }
      break;
    }
    case 'offline-delete': {
      const area = (state.map.saved || []).find((x) => x.id === btn.dataset.id);
      if (!area || !confirm(`Delete the offline map "${area.name}"?`)) break;
      await deleteArea(btn.dataset.id);
      ui.offlineOpen = true;
      rerender();
      toast('Offline map deleted.');
      break;
    }
    case 'offline-show':
      showArea(btn.dataset.id);
      break;
    case 'hunt-gps': {
      const form = btn.closest('form');
      readHuntForm(form);
      try {
        const p = await getPosition();
        ui.huntDraft[btn.dataset.key] = { lat: Number(p.latitude.toFixed(6)), lon: Number(p.longitude.toFixed(6)) };
        rerender();
        toast(btn.dataset.key === 'kill' ? 'Animal location set.' : 'Shooting position set.');
      } catch (err) {
        toast(err.message, true);
      }
      break;
    }
    case 'hunt-from-map': {
      readHuntForm(btn.closest('form'));
      if (state.map.target) ui.huntDraft.kill = { ...state.map.target };
      if (state.map.me) ui.huntDraft.shotFrom = { ...state.map.me };
      rerender();
      break;
    }
    case 'hunt-delete': {
      const h = (state.hunts || []).find((x) => x.id === btn.dataset.id);
      if (!h || !undoPoint(`${store.huntLabel(h)} deleted from the hunt log.`)) break;
      state.hunts = state.hunts.filter((x) => x !== h);
      ui.huntDraft = null;
      persist();
      location.hash = '#hunts';
      break;
    }
    case 'hunt-map': {
      const h = (state.hunts || []).find((x) => x.id === btn.dataset.id);
      if (!h?.kill) break;
      state.map.view = { lat: h.kill.lat, lon: h.kill.lon, zoom: 16 };
      state.map.hunts = true;
      persist();
      location.hash = '#map';
      break;
    }
    case 'hunts-gpx':
      download(`Hunt log ${store.localDate()}.gpx`, store.huntsGpx(state.hunts || []), 'application/gpx+xml');
      break;
    case 'map-use': {
      if (!ui.mapCalc) break;
      sh.rangeM = ui.mapCalc.rangeM;
      sh.lookAngleDeg = ui.mapCalc.angleDeg === null ? 0 : Math.round(ui.mapCalc.angleDeg * 2) / 2;
      sh.azimuthDeg = Math.round(ui.mapCalc.bearingDeg);
      sh.targetId = null;
      if (!Number.isFinite(num(state.conditions.latitude)) && state.map.me) state.conditions.latitude = Number(state.map.me.lat.toFixed(4));
      persist();
      location.hash = '#shoot';
      toast(`Range ${fmt(mToRange(sh.rangeM, ru()), 0)} ${ru()}, angle ${sh.lookAngleDeg}°, direction ${sh.azimuthDeg}°.`);
      break;
    }
    case 'map-save': {
      if (!ui.mapCalc) break;
      const stage = (document.querySelector('[data-map-stage]')?.value || '').trim();
      const name = (document.querySelector('[data-map-name]')?.value || '').trim() || `T${store.stageTargets(state, stage).length + 1}`;
      const { me, target } = state.map;
      state.targets.push({
        id: store.newId(),
        stage,
        name,
        rangeM: ui.mapCalc.rangeM,
        lookAngleDeg: ui.mapCalc.angleDeg === null ? 0 : Math.round(ui.mapCalc.angleDeg * 2) / 2,
        azimuthDeg: Math.round(ui.mapCalc.bearingDeg),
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
      if (!ui.currentShare) break;
      const title = `${store.gunLabel(ui.currentShare.gun)} for Ballistic App`;
      if (a === 'share-link' && navigator.share) {
        try {
          await navigator.share({ title, text: title, url: ui.currentShare.url });
        } catch {
          /* cancelled */
        }
        break;
      }
      try {
        await navigator.clipboard.writeText(ui.currentShare.url);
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
      if (!ui.incomingGun) break;
      const incoming = store.normalize({ guns: [ui.incomingGun] });
      store.snapshot(state, 'Before adding a shared rifle');
      const existed = !!store.findGun(state, incoming.guns[0].id);
      const { state: merged, added } = store.mergeInto(state, incoming);
      setState(merged);
      state.selection = { gunId: incoming.guns[0].id, loadId: incoming.guns[0].loads[0]?.id || null };
      ui.incomingGun = null;
      persist();
      toast(existed ? `Added ${added.loads} loads and ${added.dope} DOPE entries.` : `Added ${store.gunLabel(incoming.guns[0])}.`);
      location.hash = `#rifle/${incoming.guns[0].id}`;
      break;
    }
    case 'dev-row-delete':
    case 'dev-delete':
    case 'dev-use': {
      const gun = store.findGun(state, btn.dataset.gun);
      const t = gun?.loadDev.find((x) => x.id === btn.dataset.test);
      if (!t) break;
      if (a === 'dev-delete') {
        store.snapshot(state, `Before deleting load test ${t.name}`);
        undoPoint(`Test "${t.name}" deleted.`);
        gun.loadDev = gun.loadDev.filter((x) => x.id !== t.id);
        persist();
        location.hash = `#dev/${gun.id}`;
        break;
      }
      const r = t.rows.find((x) => x.id === btn.dataset.row);
      if (a === 'dev-row-delete') {
        undoPoint(`Step ${r.value} deleted.`);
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
        store.snapshot(state, 'Before deleting a chrono session');
        undoPoint('Chronograph session deleted.');
        l.chrono = l.chrono.filter((x) => x.id !== btn.dataset.session);
      } else if (a === 'chrono-use') {
        const x = l.chrono.find((c) => c.id === btn.dataset.session);
        if (
          !confirm(`Set muzzle velocity to ${Math.round(x.avg)} fps${Number.isFinite(x.tempF) ? ` at ${Math.round(showTemp(x.tempF))} ${tempLabel()}` : ''}?`)
        )
          return;
        store.snapshot(state, `Before setting MV from chrono (${l.muzzleVelocity} fps)`);
        l.muzzleVelocity = Math.round(x.avg);
        l.mvSource = 'chrono';
        store.markImportant(state, `You set ${store.loadLabel(l)} velocity from your chronograph`);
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
        toast(`Temperature sensitivity ${fmt(UNITS.perTemp.show(Number(l.mvTempSensitivity)), 2)} fps per ${tempLabel()}.`);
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
    case 'field-mark':
      fieldMark(btn.dataset.key, btn.dataset.status);
      rerender();
      break;
    case 'field-report':
      await copyFieldReport();
      break;
    case 'field-reset':
      if (!confirm('Clear all the field-test marks?')) break;
      state.fieldTest = {};
      persist();
      rerender();
      break;
    case 'can-pick': {
      const c = suppressorByKey(btn.dataset.key);
      const form = btn.closest('form');
      if (!c || !form) break;
      const i = btn.dataset.row;
      const can = suppressorFields(c);
      form.elements[`shift_${i}_can`].value = JSON.stringify(can);
      if (!form.elements[`shift_${i}_name`].value.trim()) form.elements[`shift_${i}_name`].value = `${c.model} on`;
      document.getElementById(`can-chosen-${i}`).innerHTML = canChosenHtml(can, i);
      const det = btn.closest('details');
      if (det) {
        det.open = false;
        det.querySelector('summary').textContent = 'Change suppressor';
      }
      const warn = canWarning(can, form.elements.caliber?.value);
      const notes = [`Filled in from ${c.maker}'s published specs.`];
      if (c.note) notes.push(c.note);
      notes.push('Shoot a group at 100 to measure the impact shift, and chronograph it for the velocity change.');
      toast(warn || notes.join(' '), !!warn);
      break;
    }
    case 'can-clear': {
      const form = btn.closest('form');
      const i = btn.dataset.row;
      const sum = btn.closest('fieldset')?.querySelector('.can-find summary');
      if (sum) sum.textContent = 'Pick a suppressor (optional)';
      form.elements[`shift_${i}_can`].value = '';
      document.getElementById(`can-chosen-${i}`).innerHTML = '';
      break;
    }
    case 'scope-pick': {
      const entry = ui.scopeResults[Number(btn.dataset.idx)];
      if (entry) fillScopeForm(entry);
      break;
    }
    case 'scope-lookup': {
      const form = btn.closest('form');
      const name = form.elements['optic.name'].value.trim() || document.querySelector('[data-scope-search]')?.value.trim();
      if (!name) {
        toast('Type the scope name first (maker, model and power).', true);
        form.elements['optic.name'].focus();
        break;
      }
      if (navigator.onLine === false) toast('No signal: the search will open when you are back online.', true);
      window.open(specSearchUrl(name), '_blank', 'noopener');
      break;
    }
    case 'sight-height': {
      const form = btn.closest('form');
      const top = num(document.querySelector('[data-sh="top"]').value);
      const bolt = num(document.querySelector('[data-sh="bolt"]').value);
      const tubeMm = num(form.elements['optic.tubeMm'].value);
      const dot = form.elements['optic.kind']?.value === 'dot';
      if (!(top > 0) || !(bolt > 0)) {
        toast('Enter both measurements.', true);
        break;
      }
      if (!dot && !(tubeMm > 0)) {
        toast('Pick the main tube size first.', true);
        break;
      }
      // For a red dot the measurement is to the dot's center already.
      const tubeIn = dot ? 0 : tubeMm / 25.4;
      const shIn = readLen(top) - tubeIn / 2 + readLen(bolt) / 2;
      if (!(shIn > 0.5 && shIn < 6)) {
        toast(`That gives ${fmtLen(shIn, 2)}, which looks wrong: check the measurements.`, true);
        break;
      }
      form.elements.sightHeight.value = fmtIn(showLen(shIn), 2);
      toast(`Sight height ${fmtLen(shIn, 2)} (center of bore to center of ${dot ? 'the dot' : 'scope'}). Save to keep it.`);
      break;
    }
    case 'lib-pick': {
      const entry = ui.libResults[Number(btn.dataset.idx)];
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
        ui.pendingDope = {
          range: fmtIn(mToRange(rangeM, ru()), 0),
          elev: bdcOptic(gun) ? fmtIn(retHold(gun, row.elevRad), 1) : fmtIn(dialElev(gun, row.elevRad), d),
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
    case 'card-image':
      await shareCardImage();
      break;
    case 'tip':
      e.preventDefault();
      showTip(btn.dataset.key);
      break;
    case 'sample-load': {
      const g = sampleGun();
      state.guns.push(g);
      state.selection = { gunId: g.id, loadId: g.loads[0].id };
      state.shot.rangeM = rangeToM(500, ru());
      if (state.meta.tour === null || state.meta.tour === undefined) state.meta.tour = 0;
      persist();
      toast('Sample rifle added. Remove it from the Rifles tab when you are done.');
      location.hash = '#shoot';
      break;
    }
    case 'sample-remove': {
      undoPoint('Sample rifle removed.');
      state.guns = state.guns.filter((g) => !g.sample);
      ensureSelection();
      location.hash = state.guns.length ? '#guns' : '#shoot';
      rerender();
      break;
    }
    case 'setup-zero-ok':
      state.meta.zeroOk = true;
      persist();
      rerender();
      break;
    case 'setup-done':
      state.meta.setupDone = true;
      persist();
      location.hash = '#shoot';
      break;
    case 'delete-gun': {
      const g = store.findGun(state, btn.dataset.gun);
      const dopeCount = g.loads.reduce((n, l) => n + l.dope.length, 0);
      store.snapshot(state, `Before deleting ${store.gunLabel(g)}`);
      undoPoint(
        `${store.gunLabel(g)} deleted, with ${g.loads.length} load${g.loads.length === 1 ? '' : 's'} and ${dopeCount} DOPE entr${dopeCount === 1 ? 'y' : 'ies'}.`,
      );
      state.guns = state.guns.filter((x) => x.id !== g.id);
      ensureSelection();
      location.hash = '#guns';
      break;
    }
    case 'delete-load': {
      const g = store.findGun(state, btn.dataset.gun);
      const l = g.loads.find((x) => x.id === btn.dataset.load);
      store.snapshot(state, `Before deleting ${store.loadLabel(l)}`);
      undoPoint(`${store.loadLabel(l)} deleted, with ${l.dope.length} DOPE entr${l.dope.length === 1 ? 'y' : 'ies'}.`);
      g.loads = g.loads.filter((x) => x.id !== l.id);
      ensureSelection();
      location.hash = `#rifle/${g.id}`;
      break;
    }
    case 'delete-dope': {
      const { load } = selected();
      store.snapshot(state, 'Before deleting a DOPE entry');
      undoPoint('DOPE entry deleted.');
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
      const pct = trackingPercent(units, val('dialed'), readLen(Number(val('measured'))), mToRange(rangeToM(Number(val('distance')), ru()), 'yd'));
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
      undoPoint('Run deleted.');
      state.timerRuns = (state.timerRuns || []).filter((r) => r.id !== btn.dataset.run);
      persist();
      rerender();
      break;
    case 'recipe-copy': {
      const r = (state.recipes || []).find((x) => x.id === btn.dataset.id);
      if (!r) break;
      ui.recipeDraft = { ...r, id: undefined, name: r.name ? `${r.name} (copy)` : '', velocity: '', sd: '', es: '', group: '', status: 'testing', date: '' };
      delete ui.recipeDraft.id;
      location.hash = '#recipe/new';
      toast('Copied. Change what you are testing, then Save.');
      break;
    }
    case 'recipe-delete': {
      const r = (state.recipes || []).find((x) => x.id === btn.dataset.id);
      if (!r || !undoPoint(`Recipe ${store.recipeLabel(r)} deleted.`)) break;
      state.recipes = state.recipes.filter((x) => x !== r);
      for (const g of state.guns) for (const l of g.loads) if (l.recipeId === r.id) l.recipeId = '';
      location.hash = '#recipes';
      break;
    }
    case 'recipe-load': {
      const r = (state.recipes || []).find((x) => x.id === btn.dataset.id);
      const gun = store.findGun(state, document.querySelector('[data-recipe-gun]')?.value);
      if (!r || !gun) break;
      ui.loadDraft = loadFromRecipe(r, gun);
      location.hash = `#load/${gun.id}/new`;
      toast('Filled in from the recipe. Pick the bullet in the library above for its BC, then Save.');
      break;
    }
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
    case 'power-set': {
      const { gun } = selected();
      if (!gun) break;
      const p = Number(btn.dataset.power);
      gun.optic.powerNow = p === Number(gun.optic.calibratedMag) ? '' : p;
      persist();
      refreshDerived();
      toast(gun.optic.powerNow ? `Reticle holds converted for ${p}×.` : `Back to ${p}× (calibrated).`);
      break;
    }
    case 'shot-record': {
      const { gun, load } = selected();
      const rangeM = num(sh.rangeM);
      if (!gun || !load || !(rangeM > 0)) return toast('Enter a range first.', true);
      let elev = '';
      let held = null;
      let cb = null;
      try {
        const res = computeShot([rangeM], gun, load);
        const row = res.rows[0];
        cb = res.coldBore || null;
        if (row) elev = Number(dialElev(gun, row.elevRad).toFixed(2));
        if (row && bdcOptic(gun)) {
          const h = retHold(gun, row.elevRad);
          held = { held: Number(h.toFixed(1)), heldUnits: gun.optic.reticleUnits || gun.optic.turretUnits, mark: bdcShort(bdcOf(gun), h) };
        }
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
        ...(held || {}),
        setup: activeShift(gun)?.name || '',
        ...(cb ? { coldUpRad: cb.upRad, coldRightRad: cb.rightRad } : {}),
      });
      persist();
      toast(`${shot.hit ? 'Hit' : 'Miss'} recorded${shot.cold ? ' (cold bore)' : ''}.`);
      const sl = document.getElementById('shotlog');
      if (sl) sl.innerHTML = shotLogHtml();
      break;
    }
    case 'add-loads': {
      const gun = store.findGun(state, btn.dataset.gun);
      const picked = [...document.querySelectorAll('[data-addload]:checked')].map((x) => ui.addLoads[Number(x.dataset.addload)]).filter(Boolean);
      if (!gun || !picked.length) return toast('Tick at least one load.', true);
      const added = picked.map((f) => loadFromFactory(f, gun));
      gun.loads.push(...added);
      state.selection = { gunId: gun.id, loadId: added[0].id };
      persist();
      toast(
        `Added ${added.length} load${added.length === 1 ? '' : 's'}. Velocities are box numbers${added.some((l) => l.mvSource === 'estimate') ? ' adjusted for your barrel' : ''}: chronograph to confirm.`,
      );
      location.hash = `#rifle/${gun.id}`;
      break;
    }
    case 'zero-set': {
      const { load } = selected();
      if (!load) break;
      store.snapshot(state, `Before changing ${store.loadLabel(load)} zero (${load.zeroRange || 'rifle'})`);
      load.zeroRange = btn.dataset.yd ? Number(btn.dataset.yd) : '';
      persist();
      toast(btn.dataset.yd ? `Zero for this load: ${btn.dataset.yd} yd.` : "This load uses the rifle's zero.");
      rerender();
      break;
    }
    case 'reestimate': {
      const gun = store.findGun(state, btn.dataset.gun);
      const re = gun ? reestimates(gun) : [];
      if (!re.length) break;
      store.snapshot(state, `Before re-estimating ${re.length} loads`);
      for (const x of re) x.load.muzzleVelocity = x.mv;
      persist();
      toast(`Re-estimated ${re.length} load${re.length === 1 ? '' : 's'}. Still estimates: chronograph to confirm.`);
      rerender();
      break;
    }
    case 'shooter-type': {
      const t = btn.dataset.type || '';
      const first = !state.meta.safetyAck;
      state.settings.shooterType = t;
      if (first) state.meta.safetyAck = new Date().toISOString();
      persist();
      const label = { hunter: 'hunting', prs: 'PRS and matches', range: 'range and practice' }[t];
      toast(label ? `Set up for ${label}. Everything else is under More tools.` : 'Showing everything.');
      rerender();
      break;
    }
    case 'checkup-ok':
      state.checkupOk = { ...(state.checkupOk || {}), [btn.dataset.key]: true };
      persist();
      rerender();
      break;
    case 'checkup-reset':
      state.checkupOk = Object.fromEntries(Object.entries(state.checkupOk || {}).filter(([k]) => !k.startsWith(`${btn.dataset.gun}:`)));
      persist();
      rerender();
      break;
    case 'card-span-reset': {
      const { load } = selected();
      if (load) load.card = null;
      persist();
      rerender();
      break;
    }
    case 'mv-measured': {
      const l = store.findLoad(state, btn.dataset.gun, btn.dataset.load);
      if (!l) break;
      l.mvSource = 'measured';
      persist();
      toast('Marked as measured.');
      rerender();
      break;
    }
    case 'cold-offset': {
      const { gun } = selected();
      const shot = (gun?.shots || []).find((x) => x.id === btn.dataset.shot);
      if (!shot) break;
      const box = btn.closest('.cold-offset');
      const units = box.querySelector('[data-cold="units"]').value;
      const sign = (k, pos) => (box.querySelector(`[data-cold="${k}dir"]`).value === pos ? 1 : -1);
      const up = num(box.querySelector('[data-cold="up"]').value);
      const right = num(box.querySelector('[data-cold="right"]').value);
      if (!Number.isFinite(up) && !Number.isFinite(right)) return toast('Enter how far it landed from your aim (0 if centered).', true);
      // Inches (cm) on the target from a red dot shooter: an angle at the shot's range.
      const ang = (v) => (units === 'in' ? Math.atan2(readLen(v) * 0.0254, num(shot.rangeM) || 91.44) : toRad(units, v));
      shot.offUpRad = ang((Number.isFinite(up) ? up : 0) * sign('up', 'high'));
      shot.offRightRad = ang((Number.isFinite(right) ? right : 0) * sign('right', 'right'));
      persist();
      const off = store.coldBoreOffset(gun);
      toast(
        off.n >= store.COLD_BORE_MIN
          ? `Saved. Average of ${off.n} cold-bore shots will be applied to your first shot each day.`
          : `Saved. After ${store.COLD_BORE_MIN - off.n} more cold-bore shot${store.COLD_BORE_MIN - off.n === 1 ? '' : 's'} the app applies the average.`,
      );
      const sl = document.getElementById('shotlog');
      if (sl) sl.innerHTML = shotLogHtml();
      break;
    }
    case 'cold-clear': {
      const g = store.findGun(state, btn.dataset.gun);
      const x = (g?.shots || []).find((s) => s.id === btn.dataset.shot);
      if (!x) break;
      delete x.offUpRad;
      delete x.offRightRad;
      persist();
      rerender();
      break;
    }
    case 'tour': {
      const go = btn.dataset.go;
      const t = Number.isInteger(state.meta.tour) ? state.meta.tour : 0;
      if (go === 'restart') {
        if (!state.guns.length) return toast('Add a rifle or the sample rifle first.', true);
        state.meta.tour = 0;
        persist();
        location.hash = '#shoot';
        setTimeout(() => tourFocus(true), 50);
        break;
      }
      state.meta.tour = go === 'done' ? 'done' : go === 'back' ? Math.max(0, t - 1) : t + 1 >= TOUR.length ? 'done' : t + 1;
      persist();
      if (state.meta.tour === 'done')
        toast(
          go === 'done'
            ? 'Walkthrough skipped. Settings → What you shoot can show it again.'
            : "That's it. Remove the sample rifle from the Rifles tab when you add your own.",
        );
      rerender();
      tourFocus(true);
      break;
    }
    case 'free-snapshots': {
      if (!confirm('Delete all restore points? Your data stays; you just cannot roll back to an earlier day.')) break;
      store.clearSnapshots();
      persist();
      toast('Restore points deleted.');
      rerender();
      break;
    }
    case 'free-shots': {
      const n = store.oldShots(state);
      if (!confirm(`Delete ${n} recorded shots older than a year? Back up first if you want to keep them.`)) break;
      store.removeOldShots(state);
      persist();
      toast(`${n} old shots deleted.`);
      rerender();
      break;
    }
    case 'app-link-copy': {
      try {
        await navigator.clipboard.writeText(appUrl());
        toast('Link copied.');
      } catch {
        toast(appUrl());
      }
      break;
    }
    case 'app-link-share': {
      try {
        await navigator.share({ title: 'Ballistic App', text: 'A free ballistic calculator: install it from this link.', url: appUrl() });
      } catch {
        /* cancelled */
      }
      break;
    }
    case 'shots-all': {
      ui.shotsAll = ui.shotsAll === btn.dataset.gun ? null : btn.dataset.gun;
      rerender();
      break;
    }
    case 'card-open': {
      state.selection = { gunId: btn.dataset.gun, loadId: btn.dataset.load };
      persist();
      location.hash = '#card';
      break;
    }
    case 'miss-dir': {
      const { gun } = selected();
      const last = [...(gun?.shots || [])].sort((a, b) => String(a.at).localeCompare(String(b.at))).pop();
      if (!last || last.hit) break;
      store.setMissDir(last, btn.dataset.axis, btn.dataset.dir);
      persist();
      const sl = document.getElementById('shotlog');
      if (sl) sl.innerHTML = shotLogHtml();
      break;
    }
    case 'shot-undo': {
      const { gun } = selected();
      const last = [...(gun.shots || [])].sort((a, b) => String(a.at).localeCompare(String(b.at))).pop();
      if (!last || last.logged) return toast(last ? 'That shot is already in the rifle log.' : 'Nothing to undo.', true);
      gun.shots = gun.shots.filter((x) => x !== last);
      persist();
      const sl = document.getElementById('shotlog');
      if (sl) sl.innerHTML = shotLogHtml();
      break;
    }
    case 'shot-delete': {
      const g = store.findGun(state, btn.dataset.gun);
      undoPoint('Shot deleted.');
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
      ui.pendingDope = {
        range: fmtIn(mToRange(num(sh.rangeM), ru()), 0),
        elev: bdcOptic(gun) ? fmtIn(retHold(gun, c.elevRad), 1) : fmtIn(dialElev(gun, c.elevRad), d),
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
      ui.editingTargets = !ui.editingTargets;
      rerender();
      break;
    case 'target-move':
      store.moveTarget(state, btn.dataset.id, Number(btn.dataset.dir));
      persist();
      refreshTargets();
      break;
    case 'target-delete': {
      const t = state.targets.find((x) => x.id === btn.dataset.id);
      if (!t || !undoPoint(`Target ${t.name} deleted.`)) break;
      state.targets = state.targets.filter((x) => x.id !== t.id);
      persist();
      refreshTargets();
      break;
    }
    case 'stage-clear': {
      const stage = state.targetStage || '';
      const n = store.stageTargets(state, stage).length;
      if (!n || !undoPoint(`${n} target${n === 1 ? '' : 's'} in ${stage || 'this list'} deleted.`)) break;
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
      download(`All DOPE ${store.localDate()}.csv`, store.dopeCsv(null, null, ru(), state.guns), 'text/csv');
      break;
    case 'import-cancel':
      ui.pendingImport = null;
      rerender();
      break;
    case 'import-merge': {
      const { state: merged, added } = store.mergeInto(state, ui.pendingImport.data);
      store.snapshot(state, 'Before merging a backup');
      merged.meta.lastChangeAt = new Date().toISOString();
      setState(merged);
      ui.pendingImport = null;
      persist();
      toast(
        added.rifles + added.loads + added.dope + added.log + added.chrono + added.targets + added.shots + (added.hunts || 0)
          ? `Added ${store.countsText(null, added)}${added.targets ? ` and ${added.targets} saved target${added.targets === 1 ? '' : 's'}` : ''}${added.hunts ? ` and ${added.hunts} hunt log entr${added.hunts === 1 ? 'y' : 'ies'}` : ''}.`
          : 'Nothing new in that backup: the phone already has all of it.',
      );
      rerender();
      break;
    }
    case 'import-replace': {
      if (!confirm(`Replace everything on this phone with the backup (${store.countsText(ui.pendingImport.data.guns)})?`)) return;
      store.snapshot(state, 'Before replacing with a backup');
      const incoming = ui.pendingImport.data;
      delete incoming.exportedAtShown;
      incoming.meta = { ...incoming.meta, lastChangeAt: new Date().toISOString() };
      setState(incoming);
      ui.pendingImport = null;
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
        setState(store.restoreSnapshot(state, snap.id));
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
        if (!x || !undoPoint(`${store.scopeName(x.optic)} deleted.`)) return;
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
      setState(store.emptyState());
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
    const fd = new FormData(form);
    const bigMv = [0, 1, 2].find((i) => Math.abs(num(fd.get(`shift_${i}_mv`)) || 0) > 300);
    if (bigMv !== undefined) {
      form.elements[`shift_${bigMv}_mv`].focus();
      toast(
        'A velocity change over 300 fps is almost certainly a typo: a suppressor usually changes velocity by 0–50 fps. Enter the difference, not the velocity.',
        true,
      );
      return;
    }
    readForm(form, gun);
    delete gun.optic.reticleAuto; // seen and saved
    gun.zeroShifts = [0, 1, 2]
      .map((i) => ({
        id: fd.get(`shift_${i}_id`) || store.newId(),
        name: String(fd.get(`shift_${i}_name`) || '').trim(),
        upIn: Number(readShift(num(fd.get(`shift_${i}_up`)) || 0).toFixed(3)),
        rightIn: Number(readShift(num(fd.get(`shift_${i}_right`)) || 0).toFixed(3)),
        mvFps: Math.round(num(fd.get(`shift_${i}_mv`)) || 0),
        suppressor: parseCan(fd.get(`shift_${i}_can`)),
      }))
      .filter((z) => z.name);
    if (!gun.zeroShifts.some((z) => z.id === gun.activeShift)) gun.activeShift = null;
    if (id === 'new') {
      state.guns.push(gun);
      toast('Rifle saved. Now add a load.');
      location.hash = `#load/${gun.id}/new`;
    } else {
      toast('Rifle saved.');
      location.hash = `#rifle/${gun.id}`;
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
    for (const k of ['boxVelocity', 'boxBarrelIn']) load[k] = num(load[k]) > 0 ? num(load[k]) : '';
    if (id === 'new') gun.loads.push(load);
    state.selection = { gunId: gun.id, loadId: load.id };
    persist();
    const m = diameterMismatch(gun, load);
    toast(m ? `Load saved. ${mismatchText(m)}` : 'Load saved.', !!m);
    location.hash = !state.meta.setupDone && state.guns.length === 1 && gun.loads.length === 1 ? '#setup' : `#rifle/${gun.id}`;
  } else if (kind === 'recipe') {
    const id = form.dataset.id;
    state.recipes = state.recipes || [];
    const r = id === 'new' ? store.newRecipe() : state.recipes.find((x) => x.id === id);
    if (!r) return;
    readForm(form, r);
    if (!String(r.cartridge).trim()) {
      toast('Enter the cartridge.', true);
      return;
    }
    if (id === 'new') state.recipes.push(r);
    ui.recipeDraft = null;
    store.markImportant(state, `You saved the recipe ${store.recipeLabel(r)}`);
    persist();
    toast('Recipe saved.');
    location.hash = '#recipes';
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
      date: fd.get('date') || store.localDate(),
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
      date: fd.get('date') || store.localDate(),
      variable: fd.get('variable'),
      unit: String(fd.get('unit') || '').trim(),
      distanceYd: Number(UNITS.dist.read(num(fd.get('distanceYd')) || 100).toFixed(2)),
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
    const groupIn = Number.isFinite(num(fd.get('groupIn'))) ? Number(readLen(num(fd.get('groupIn'))).toFixed(3)) : NaN;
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
    ui.devDraft = null;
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
        date: fd.get('date') || store.localDate(),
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
    if (!ui.chronoDraft || ui.chronoDraft.raw !== fd.get('paste')) updateChronoDraft(String(fd.get('paste') || ''), fd.get('unit'));
    const st = chronoStats(ui.chronoDraft.velocities);
    if (!st) {
      toast('No speeds to save.', true);
      return;
    }
    const tIn = num(fd.get('tempF'));
    const t = Number.isFinite(tIn) ? Number(readTemp(tIn).toFixed(1)) : NaN;
    load.chrono.push({
      id: store.newId(),
      date: fd.get('date') || store.localDate(),
      n: st.n,
      avg: Number(st.avg.toFixed(1)),
      sd: Number(st.sd.toFixed(1)),
      es: Number(st.es.toFixed(1)),
      tempF: Number.isFinite(t) ? t : null,
      notes: String(fd.get('notes') || '').trim(),
      lot: String(fd.get('lot') || '').trim(),
      velocities: ui.chronoDraft.velocities.map((v) => Number(v.toFixed(1))),
    });
    ui.chronoDraft = null;
    store.markImportant(state, `You saved a chronograph session for ${store.loadLabel(load)}`);
    persist();
    toast('Session saved.');
    rerender();
  } else if (kind === 'hunt') {
    const h = readHuntForm(form);
    if (!h) return;
    if (!(Number(h.rangeM) > 0) && huntMapRange(h)) h.rangeM = Math.round(huntMapRange(h) * 10) / 10;
    const isNew = form.dataset.id === 'new';
    const entry = { ...h, id: isNew ? store.newId() : h.id, shots: Number(h.shots) || '' };
    if (isNew && entry.date === store.localDate()) entry.conditions = huntConditions();
    state.hunts = state.hunts || [];
    if (isNew) state.hunts.push(entry);
    else state.hunts = state.hunts.map((x) => (x.id === entry.id ? entry : x));
    ui.huntDraft = null;
    if (entry.outcome === 'kill' || entry.outcome === 'lost') store.markImportant(state, `You logged a hunt (${store.huntLabel(entry)})`);
    persist();
    location.hash = '#hunts';
    toast(`${store.huntLabel(entry)} saved to the hunt log.`);
  } else if (kind === 'dope') {
    const { gun, load } = selected();
    const fd = new FormData(form);
    const range = num(fd.get('range'));
    const bdcGun = bdcOptic(gun);
    const typed = String(fd.get('elev') || '').trim();
    // A BDC: the hold as a reticle reading, typed as a number or a mark name.
    const elev = bdcGun ? bdcParseHold(bdcOf(gun), typed) : num(typed);
    if (!(range > 0) || !Number.isFinite(elev)) {
      toast(bdcGun ? 'Enter the range and what you held: a number, or a mark (dot, shoe, #1, #2…).' : 'Range and elevation are needed.', true);
      return;
    }
    const rangeM = rangeToM(range, ru());
    const tu = gun.optic.turretUnits;
    // A red dot or digital scope: the hold used, in inches (cm) at the target,
    // saved as the same angle in the turret's units so truing still works.
    const heldLen = holdOptic(gun) ? elev : null;
    const rtuNow = gun.optic.reticleUnits || tu;
    const elevSaved =
      heldLen !== null
        ? Number(dialElev(gun, Math.atan2(readLen(heldLen) * 0.0254, rangeM)).toFixed(2))
        : bdcGun
          ? Number(dialElev(gun, toRad(rtuNow, elev / retScale(gun))).toFixed(2))
          : elev;
    let calcElev = '';
    try {
      const row = computeAt([rangeM], gun, load, { ...state.shot, windMph: 0, windZonesOn: false }).rows[0];
      if (row) calcElev = Number(dialElev(gun, row.elevRad).toFixed(2));
    } catch {
      /* the entry is still worth keeping */
    }
    load.dope.push({
      id: store.newId(),
      date: fd.get('date') || store.localDate(),
      rangeM,
      elev: elevSaved,
      ...(heldLen !== null ? { heldLen, heldUnit: holdUnit() } : {}),
      ...(bdcGun
        ? { heldBdc: Number.isFinite(Number(typed)) ? `${typed} ${rtuNow}` : typed, ...(retScale(gun) !== 1 ? { heldPower: gun.optic.powerNow } : {}) }
        : {}),
      wind: String(fd.get('wind') || '').trim(),
      units: tu,
      calcElev,
      conditions: conditionsSnapshot(),
      scope: store.scopeName(gun.optic),
      setup: activeShift(gun)
        ? { name: activeShift(gun).name, upIn: activeShift(gun).upIn, rightIn: activeShift(gun).rightIn, mvFps: Number(activeShift(gun).mvFps) || 0 }
        : null,
      notes: String(fd.get('notes') || '').trim(),
    });
    ui.pendingDope = null;
    store.markImportant(state, `You saved DOPE for ${store.loadLabel(load)}`);
    persist();
    toast('DOPE saved.');
    rerender();
  }
});

/** A setup's suppressor from its hidden field, or null if empty or broken. */
function parseCan(text) {
  try {
    const c = JSON.parse(String(text || ''));
    return c && typeof c === 'object' && c.name ? c : null;
  } catch {
    return null;
  }
}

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
  const tl = truingLoad(gun, load);
  // Velocity the setup added is taken back out: the answer is the load's own MV.
  tl.load = { ...tl.load, mvChangeFps: Number(d.setup?.mvFps) || 0 };
  const elevRad = toRad(d.units, num(d.elev) * trackingOf(gun)) + (d.setup ? Math.atan2(Number(d.setup.upIn) || 0, 3600) : 0) + tl.addRad;
  const shot = { lookAngleDeg: 0, windMph: 0, spinDrift: false };
  const where = `${d.elev} ${d.units} at ${fmt(mToRange(d.rangeM, ru()), 0)} ${ru()}`;
  let from;
  let to;
  if (kind === 'bc') {
    const bc = trueBallisticCoefficient(gun, tl.load, dopeEnv(d), shot, d.rangeM, elevRad);
    if (!bc) {
      toast('No BC within 35% matches that entry. True the muzzle velocity first, and check sight height and zero.', true);
      return;
    }
    from = Number(load.bc);
    to = Number(bc.toFixed(3));
  } else {
    const mv = trueMuzzleVelocity(gun, tl.load, dopeEnv(d), shot, d.rangeM, elevRad);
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
    {
      id: store.newId(),
      date: store.localDate(),
      kind,
      from,
      to,
      rangeM: d.rangeM,
      elev: d.elev,
      units: d.units,
      prevSource: load.mvSource || '',
    },
  ];
  load.mvSource = 'trued';
  store.markImportant(state, `You trued ${store.loadLabel(load)}`);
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
  if (undo[0].prevSource !== undefined) load.mvSource = undo[0].prevSource;
  load.truing = list.slice(0, -n);
  persist();
  toast(`${text[0].toUpperCase()}${text.slice(1)}.`);
  rerender();
}

async function shareCardImage() {
  const { gun, load } = selected();
  const table = document.querySelector('#card-table table');
  if (!gun || !load || !table) return;
  const o = gun.optic;
  const c = state.conditions;
  const lines = [
    `Zero ${fmt(UNITS.dist.show(Number(load.zeroRange) || Number(gun.zeroRange) || 100), 0)} ${ru()} · ${o.turretUnits} ${o.clickValue}/click · ${load.dragModel} ${load.bc} · ${load.muzzleVelocity} fps`,
    setupText(gun),
    `${fmt(showTemp(num(c.tempF)), 0)} ${tempLabel()} · ${fmt(showPress(num(c.pressureInHg)), S().pressureUnit === 'hPa' ? 0 : 2)} ${S().pressureUnit} · ${fmt(num(c.humidity) || 0, 0)}% RH · ${new Date().toLocaleDateString()}`,
  ];
  const blob = await tableToPng(table, { title: `${store.gunLabel(gun)} · ${store.loadLabel(load)}`, lines });
  if (!blob) return toast('Could not make the image.');
  const name = `range-card-${store.gunLabel(gun).replace(/[^A-Za-z0-9]+/g, '-')}.png`.replace(/-+/g, '-');
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Range card' });
    } catch {
      /* cancelled */
    }
  } else download(name, blob, 'image/png');
}

export function download(name, text, type) {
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

// Scopes saved before reticles were added: fill in the ones the library
// sells with a single reticle (the rifle page says so).
if (autoFillReticles(state).length) persist();

/** The phone's own figure for everything the app stores, maps included. */
async function showStorageEstimate() {
  try {
    const e = await navigator.storage?.estimate?.();
    const el = document.getElementById('storage-estimate');
    if (!e || !el || !e.quota) return;
    const mb = (b) => `${(b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0)} MB`;
    el.innerHTML = `<br>In all, the app uses ${mb(e.usage)} of the ${mb(e.quota)} Chrome allows it on this phone.`;
  } catch {
    /* not available */
  }
}

window.addEventListener('hashchange', () => {
  window.scrollTo(0, 0);
  route();
  // Screen readers start reading the new page, not where the old one was.
  if (!document.querySelector('dialog[open]') && !route.focused) app.focus({ preventScroll: true });
});

route();

// Ask Chrome not to clear our storage when the phone runs low on space.
// Installed apps are usually granted this without a prompt.
(async () => {
  try {
    if (navigator.storage?.persisted) {
      ui.storagePersisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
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
      ui.offlineReady = true;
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
