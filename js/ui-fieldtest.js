// Field test: a checklist of the features that can only be proven on a real
// phone (sensors, speech, sharing, printing, offline), with Pass / Fail
// marks and a report to copy.
import { state, persist, esc, toast } from './ui-core.js';
import { APP_VERSION } from './version.js';

export const FIELD_TESTS = [
  [
    'weather',
    'Weather at your spot',
    'Shoot → Conditions → Get weather here. Allow location. Temperature and humidity should match a weather app; pressure should be station pressure (lower than the forecast number, about 1 inHg less per 1,000 ft of elevation).',
    '#shoot',
  ],
  [
    'compass',
    'Compass',
    'Full view → Shot → Compass with the phone flat and its top toward the target. Compare with a compass app (both true north, within a few degrees).',
    '#shoot',
  ],
  [
    'level',
    'Level (up/down angle)',
    'Full view → Shot → Level with the phone held along the barrel. Flat should read 0; compare one slope with a known angle.',
    '#shoot',
  ],
  [
    'map',
    'Map ranging',
    'More tools → Map ranging. Map tiles load, the blue dot is where you stand, tapping a target gives range and angle. Check one range against a rangefinder.',
    '#map',
  ],
  [
    'talk',
    'Talk',
    'Trigger view → Talk, allow the microphone, say "five hundred". It should repeat the range and speak the dial. Then try it in airplane mode.',
    '#quick',
  ],
  ['read', 'Read aloud', 'Trigger view → Read. You should hear the current dial and hold.', '#quick'],
  ['timer', 'Stage timer beeps', 'Stage timer → Start. With media volume up you should hear the start beep and, with a par time, the par beep.', '#timer'],
  ['awake', 'Screen stays on', 'Leave the Shoot tab open longer than your screen time-out. The screen should not dim or lock.', '#shoot'],
  ['backup', 'Back up (share)', 'Settings → Back up (share) → Google Drive or Gmail. Check the file arrives.', '#settings'],
  ['restore', 'Restore from file', 'Settings → Restore from file → pick that backup → Merge. Nothing is lost or doubled.', '#settings'],
  ['offline', 'Offline', 'Airplane mode on, close the app completely, open it again. It opens with an Offline badge and still calls shots.', '#shoot'],
  ['cardimage', 'Range card as an image', 'Card → Share as image. The share menu opens and the picture is readable.', '#card'],
  ['print', 'Printing a DOPE card', 'Card → Small DOPE card → Print at 100% ("Actual size"). Measure it: it should be the size you picked.', '#minicard'],
  ['qr', 'Share a rifle by QR code', 'Rifle → Share. Scan the QR code with another phone camera; the rifle should open in the app there.', '#guns'],
  ['chrono', 'Chronograph file', 'Load → Chronograph → import a file exported from your chronograph. The shot speeds should match its app.', '#guns'],
  ['kestrel', 'Kestrel file', 'Shoot → Conditions → Import Kestrel file. Temperature, pressure and wind should match the Kestrel.', '#shoot'],
  ['lookup', 'Look up scope specs', 'Edit rifle → type a scope name → Look up specs. A browser search for its spec sheet opens.', '#guns'],
  ['shortcuts', 'Home-screen shortcuts', 'Long-press the app icon. Trigger view, Talk, Stage timer and Range card appear and open the right screen.', ''],
  ['storage', 'Protected storage', 'Settings → Backup should say your data is protected from automatic clearing.', '#settings'],
].map(([key, title, how, href]) => ({ key, title, how, href }));

function results() {
  if (!state.fieldTest || typeof state.fieldTest !== 'object') state.fieldTest = {};
  return state.fieldTest;
}

export function viewFieldTest() {
  const r = results();
  const done = FIELD_TESTS.filter((t) => r[t.key]?.status).length;
  const failed = FIELD_TESTS.filter((t) => r[t.key]?.status === 'fail').length;
  const items = FIELD_TESTS.map((t) => {
    const x = r[t.key] || {};
    const btn = (status, label) =>
      `<button type="button" class="btn small ${x.status === status ? (status === 'fail' ? 'danger on' : 'primary') : ''}" data-action="field-mark" data-key="${t.key}" data-status="${status}" aria-pressed="${x.status === status}">${label}</button>`;
    return `<li class="ft-item ${x.status || ''}">
      <div class="row space"><b>${x.status === 'pass' ? '✓ ' : x.status === 'fail' ? '✗ ' : ''}${esc(t.title)}</b>${t.href ? `<a class="small" href="${t.href}">Open</a>` : ''}</div>
      <p class="small muted">${esc(t.how)}</p>
      <div class="row">${btn('pass', 'Works')}${btn('fail', 'Problem')}${btn('skip', 'Skip')}</div>
      ${x.status === 'fail' ? `<label class="full">What happened?<textarea rows="2" data-field-note="${t.key}" placeholder="What you did and what you saw">${esc(x.note || '')}</textarea></label>` : ''}
    </li>`;
  }).join('');
  return `<div class="card">
      <div class="row space"><h2>Field test</h2><a class="btn small" href="#settings">Settings</a></div>
      <p class="muted small">These features use the phone's sensors, speaker, microphone, camera or share menu, so they can only be fully tested on your phone. Try each one, mark it, and send the report if something is wrong.</p>
      <p><b>${done} of ${FIELD_TESTS.length}</b> checked${failed ? ` · <span class="bad">${failed} with problems</span>` : ''}</p>
      <div class="row"><button class="btn primary" data-action="field-report">Copy report</button><button class="btn" data-action="field-reset">Start over</button></div>
    </div>
    <div class="card"><ul class="ft-list">${items}</ul></div>`;
}

export function fieldReport() {
  const r = results();
  const line = (t) => {
    const x = r[t.key] || {};
    const mark = x.status === 'pass' ? 'OK  ' : x.status === 'fail' ? 'FAIL' : x.status === 'skip' ? 'skip' : '  - ';
    return `${mark} ${t.title}${x.status === 'fail' && x.note ? `\n       ${x.note.replace(/\s+/g, ' ')}` : ''}`;
  };
  return [
    `Ballistic App field test, ${new Date().toLocaleDateString()}`,
    `App ${APP_VERSION} · ${navigator.userAgent.replace(/\s*\(KHTML.*$/, '')}`,
    `Installed: ${window.matchMedia?.('(display-mode: standalone)').matches ? 'yes' : 'no (browser tab)'}`,
    '',
    ...FIELD_TESTS.map(line),
  ].join('\n');
}

export function fieldMark(key, status) {
  const r = results();
  const prev = r[key] || {};
  r[key] = prev.status === status ? {} : { ...prev, status, at: new Date().toISOString() };
  persist();
}

export function fieldNote(key, note) {
  const r = results();
  r[key] = { ...(r[key] || {}), note };
  persist();
}

export async function copyFieldReport() {
  const text = fieldReport();
  try {
    if (navigator.share && navigator.canShare?.({ text })) {
      await navigator.share({ title: 'Ballistic App field test', text });
      return;
    }
  } catch {
    /* cancelled: fall back to copying */
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Report copied. Paste it into a message.');
  } catch {
    toast('Could not copy the report on this phone.', true);
  }
}
