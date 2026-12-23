// Settings, backup and restore, and built-in help.
import { offlineBytes, UNPROTECTED } from './ui-map.js';
import * as store from './store.js';
import { TERMS, TRUING_GUIDE } from './help.js';
import { S, esc, persist, state, toast, ui, SHOOTER_TYPES } from './ui-core.js';
import { download, rerender } from './app.js';
import { loadScript } from './ui-rifles.js';

// ---------- settings ----------

/** A small "?" button that explains a term. */
export function tip(key) {
  const t = TERMS[key];
  return t ? `<button type="button" class="tip" data-action="tip" data-key="${key}" aria-label="What is ${esc(t.title)}?">?</button>` : '';
}

export function showTip(key) {
  const t = TERMS[key];
  if (!t) return;
  let d = document.getElementById('tip-sheet');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'tip-sheet';
    d.addEventListener('click', (e) => {
      // Tapping outside the box (on the backdrop) closes it too.
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    });
    document.body.append(d);
  }
  d.setAttribute('aria-labelledby', 'tip-title');
  d.innerHTML = `<div class="tip-box"><h2 id="tip-title">${esc(t.title)}</h2><p>${esc(t.text)}</p>
    <div class="row space"><a href="#help" data-close>All help</a><button class="btn primary" data-close autofocus>OK</button></div></div>`;
  d.showModal();
}

export function viewHelp() {
  const terms = Object.entries(TERMS)
    .sort((a, b) => a[1].title.localeCompare(b[1].title))
    .map(([k, t]) => `<details class="mover" id="help-${k}"><summary>${esc(t.title)}</summary><p>${esc(t.text)}</p></details>`)
    .join('');
  return `<div class="card">
      <div class="row space"><h2>Help</h2><a class="btn small" href="#settings">Settings</a></div>
      <p class="muted small">Tap any <span class="tip" aria-hidden="true">?</span> in the app for a short explanation. Set-up help: <a href="#setup">setup checklist</a>.</p>
    </div>
    <div class="card">${TRUING_GUIDE}</div>
    <div class="card"><h2>Terms</h2>${terms}</div>`;
}

// ---------- safety note and shooter type ----------

export const SAFETY_NOTE = [
  "The numbers here are calculations from what you enter. A wrong sight height, velocity or BC, or wind the weather service can't see, puts the shot somewhere else.",
  "Confirm your holds on paper at the distances you'll shoot before you shoot game or at distance, and again when anything changes: ammo lot, scope, conditions.",
  "Know your target and what's beyond it. The app is an aid to your judgment, not a replacement for it: every shot is your responsibility.",
];

/** First-open card: the safety note and "what do you shoot?". Shown until answered. */
export function welcomeNote() {
  if (state.meta.safetyAck) return '';
  return `<div class="card welcome no-print">
    <h2>Before you use it</h2>
    <ul class="safety">${SAFETY_NOTE.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    <p><b>What do you shoot mostly?</b> The app puts those tools first; everything else stays under More tools. Change it any time in Settings.</p>
    <div class="type-pick">${SHOOTER_TYPES.map(
      ([k, label, what]) => `<button class="btn" data-action="shooter-type" data-type="${k}"><b>${esc(label)}</b><small>${esc(what)}</small></button>`,
    ).join('')}</div>
    <button class="linkish" data-action="shooter-type" data-type="">I understand: show me everything</button>
    <p class="small muted">Your data stays on this phone. <a href="#privacy">Privacy</a></p>
  </div>`;
}

// ---------- first-time walkthrough (on the sample rifle) ----------

export const TOUR = [
  {
    title: 'Pick a rifle and load',
    text: 'The rifle and load at the top choose what the app calculates for. Each load (bullet weight) has its own DOPE and range card.',
    target: '[data-action=select-profile], .quick-profile, .quick-bar .muted',
  },
  {
    title: 'Get the weather',
    text: 'Get weather here fills in temperature, pressure and humidity for where you are. Air density changes the drop at long range.',
    target: '[data-action=weather]',
  },
  {
    title: 'Read the hold',
    text: "Enter the range and the wind. The big numbers are what to dial for elevation and hold for wind, in your scope's units and clicks.",
    target: '#solution, #quick-sol',
  },
  {
    title: 'Record the shot',
    text: 'After each shot, tap Hit or Miss, and where a miss went. That builds Getting better: your hit rates and what to practice next.',
    target: '#shotlog',
  },
];

/** The walkthrough strip, while a step is being shown. */
export function tourStrip() {
  const t = state.meta.tour;
  if (!state.meta.safetyAck || !Number.isInteger(t) || !TOUR[t]) return '';
  const st = TOUR[t];
  return `<div class="card tour no-print" role="region" aria-label="Walkthrough">
    <div class="row space"><span class="muted small">Walkthrough · ${t + 1} of ${TOUR.length}</span><button class="linkish small" data-action="tour" data-go="done">Skip</button></div>
    <h2>${esc(st.title)}</h2>
    <p>${esc(st.text)}</p>
    <div class="row">${t > 0 ? '<button class="btn small" data-action="tour" data-go="back">Back</button>' : ''}<button class="btn small primary" data-action="tour" data-go="next">${
      t === TOUR.length - 1 ? 'Done' : 'Next'
    }</button></div>
  </div>`;
}

/** Outline the part of the screen the current step is about (and scroll to it). */
export function tourFocus(scroll = false) {
  document.querySelectorAll('.tour-focus').forEach((e) => e.classList.remove('tour-focus'));
  const t = state.meta.tour;
  if (!Number.isInteger(t) || !TOUR[t] || !state.meta.safetyAck) return;
  const el = [...document.querySelectorAll(TOUR[t].target)].find((e) => e.offsetParent !== null || e.closest('details:not([open])'));
  if (!el) return;
  const closed = el.closest('details:not([open])');
  if (closed) closed.open = true;
  el.classList.add('tour-focus');
  // The walkthrough card sits over the bottom of the screen: keep the target above it.
  if (scroll) el.scrollIntoView({ block: el.offsetHeight > window.innerHeight / 2 ? 'start' : 'center', behavior: 'smooth' });
}

// ---------- privacy, and sharing the app ----------

export function viewPrivacy() {
  const row = (title, text) => `<li><b>${esc(title)}</b><div>${text}</div></li>`;
  return `<div class="card"><div class="row space"><h2>Privacy</h2><a class="btn small" href="#settings">← Settings</a></div>
    <p>No account, no tracking, no ads. Your rifles, loads, DOPE, shots and notes are stored only on this phone.</p>
    <h3>What leaves the phone, and only when you use it</h3>
    <ul class="privacy">
      ${row('Get weather here', 'Sends your GPS position to <b>Open-Meteo</b>, a free weather service, for the temperature, pressure, humidity, wind and ground elevation there. Nothing else is sent with it. Entering the weather by hand sends nothing.')}
      ${row('Map', 'Loads map pictures for the area you look at from <b>OpenStreetMap</b> or <b>OpenTopoMap</b>, which see which area is shown.')}
      ${row('Talk', "Chrome's speech recognition usually sends what you say to Google to turn it into text, unless your phone recognizes speech offline. The spoken answer (Read) is made on the phone.")}
      ${row('Backups and sharing a rifle', "Go only where you send them (Google Drive, a text, email). A shared rifle's link or QR code carries the rifle in the part after #, which the app's website never receives.")}
      ${row('Look up links', "Open the maker's or a store's page, or a Google search, in your browser, only when you tap them.")}
    </ul>
    <p class="hint">The app itself is served by GitHub Pages, which, like any website host, sees that the page was loaded. Location, microphone and camera are asked for only when you tap the button that needs them, and the phone's settings can take them back.</p>
  </div>`;
}

/** The address people install the app from (this page, without anything after #). */
export const appUrl = () => location.origin + location.pathname;

export function viewShareApp() {
  const url = appUrl();
  return `<div class="card"><div class="row space"><h2>Share this app</h2><a class="btn small" href="#settings">← Settings</a></div>
    <p>Let someone scan this with their phone's camera, or send them the link.</p>
    <div id="app-qr" class="qr-box" aria-label="QR code for the app's address"></div>
    <p class="url-text small">${esc(url)}</p>
    <div class="row">
      <button class="btn primary" data-action="app-link-copy">Copy link</button>
      ${navigator.share ? '<button class="btn" data-action="app-link-share">Share</button>' : ''}
    </div>
    <h3>Installing it</h3>
    <ul class="privacy">
      <li><b>Android:</b> open the link in Chrome, tap ⋮ → Add to Home screen → Install.</li>
      <li><b>iPhone:</b> open it in Safari, tap Share → Add to Home Screen.</li>
    </ul>
    <p class="hint">It's free, with no sign-up. Their rifles and data stay on their own phone; nothing of yours is shared.</p>
  </div>`;
}

export async function renderAppCode() {
  const box = document.getElementById('app-qr');
  if (!box) return;
  try {
    await loadScript('vendor/qrcode.js');
    const qr = globalThis.qrcode(0, 'M');
    qr.addData(appUrl(), 'Byte');
    qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 4, scalable: true, alt: "QR code for the app's address" });
  } catch (e) {
    box.innerHTML = `<p class="bad">${esc(e.message)}</p>`;
  }
}

export function viewSafety() {
  return `<div class="card"><div class="row space"><h2>Safety note</h2><a class="btn small" href="#settings">← Settings</a></div>
    <ul class="safety">${SAFETY_NOTE.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    ${state.meta.safetyAck ? `<p class="muted small">Read on ${esc(new Date(state.meta.safetyAck).toLocaleDateString())}.</p>` : ''}</div>`;
}

function shooterTypeCard() {
  const cur = S().shooterType || '';
  return `<div class="card">
    <h2>What you shoot</h2>
    <p class="hint">Puts the tools you use first on the Shoot and Card tabs. The rest stay under More tools.</p>
    <div class="seg">${[...SHOOTER_TYPES.map(([k, label]) => [k, label]), ['', 'Everything']]
      .map(([k, label]) => `<button class="${cur === k ? 'on' : ''}" data-action="shooter-type" data-type="${k}">${esc(label)}</button>`)
      .join('')}</div>
    <p class="small"><a href="#safety">Read the safety note</a> · <button class="linkish" data-action="tour" data-go="restart">Show the walkthrough again</button></p>
  </div>`;
}

export function viewSettings() {
  const s = S();
  const opt = (name, value, options) =>
    `<select data-setting="${name}">${options.map(([v, t]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `
    ${shooterTypeCard()}
    <div class="card row space"><div><b>Help</b><div class="muted small">What the terms mean, and how to true your rifle.</div></div><a class="btn small" href="#help">Open</a></div>
    <div class="card row space"><div><b>Share this app</b><div class="muted small">A QR code and link so someone can install it.</div></div><a class="btn small" href="#shareapp">Open</a></div>
    <div class="card row space"><div><b>Privacy</b><div class="muted small">What stays on this phone, and what leaves it.</div></div><a class="btn small" href="#privacy">Open</a></div>
    <div class="card row space"><div><b>Rifle checkup</b><div class="muted small">What's missing or worth a look for each rifle and load.</div></div><a class="btn small" href="#checkup">Open</a></div>
    <div class="card row space"><div><b>Field test</b><div class="muted small">A checklist for trying the sensor, speech, sharing and offline features on your phone.</div></div><a class="btn small" href="#fieldtest">Open</a></div>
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
      <label class="check"><input type="checkbox" data-setting="keepAwake" ${s.keepAwake !== false ? 'checked' : ''}> Keep the screen on while on the Shoot tab and the stage timer</label>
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
    ui.storagePersisted === true
      ? 'Storage is protected: Chrome will not clear it to free space.'
      : ui.storagePersisted === false
        ? 'Storage is not protected yet: install the app to the home screen (Chrome usually protects installed apps).'
        : '',
    ui.offlineReady ? 'Works offline: the app is saved on this phone.' : '',
    storageLine(),
  ].filter(Boolean);
  const imp = ui.pendingImport
    ? `<div class="import-box">
        <p><b>${esc(ui.pendingImport.name)}</b>: ${esc(store.countsText(ui.pendingImport.data.guns))}${ui.pendingImport.data.exportedAtShown ? `, saved ${esc(ui.pendingImport.data.exportedAtShown)}` : ''}.</p>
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
      ${freeSpace()}
    </div>`;
}

const mb = (b) => `${(b / 1024 / 1024).toFixed(b < 100 * 1024 ? 2 : 1)} MB`;

function storageLine() {
  const u = store.storageUsed();
  const text = `Storage used: ${mb(u.total)} of about ${mb(store.STORAGE_LIMIT)} (${Math.round(u.share * 100)}%): your data ${mb(u.data)}, restore points ${mb(u.restore)}.`;
  const saved = state.map?.saved || [];
  const maps = saved.length
    ? `<br>Offline maps: ${saved.length} area${saved.length === 1 ? '' : 's'}, about ${mb(offlineBytes())}, kept separately (they don't count toward the 5 MB).${
        ui.storagePersisted === false ? `<br><b class="warn-text">${esc(UNPROTECTED)}</b>` : ''
      }`
    : '';
  const est = '<span id="storage-estimate"></span>';
  return (u.share > 0.8 || ui.saveFailed ? `<b class="warn-text">${esc(text)}</b>` : esc(text)) + maps + est;
}

/** Ways to make room, once storage is past half full (or a save failed). */
function freeSpace() {
  const u = store.storageUsed();
  if (u.share < 0.5 && !ui.saveFailed) return '';
  const old = store.oldShots(state);
  return `<div class="import-box">
    <p><b>Free up space</b>: back up first, so nothing is lost for good.</p>
    <div class="row tight">
      ${store.snapshots().length ? `<button class="btn small" data-action="free-snapshots">Delete restore points (${mb(u.restore)})</button>` : ''}
      ${old ? `<button class="btn small" data-action="free-shots">Delete ${old} recorded shot${old === 1 ? '' : 's'} older than a year</button>` : ''}
    </div>
    <p class="hint">Old shots leave Getting better and the hit rates; your backup files still have them.</p>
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

export async function shareBackup() {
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

export function saveBackupFile() {
  download(store.backupFileName(), store.exportJson(state), 'application/json');
  store.markBackedUp(state);
  persist();
  toast('Backup saved to Downloads.');
  rerender();
}
