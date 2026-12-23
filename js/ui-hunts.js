// Hunt log: each hunt with where the animal was and where the shot came
// from, the rifle and load, the range and what happened. Kept on the phone
// and in backups only (never in a shared rifle).
import * as store from './store.js';
import { distanceBearing } from './geo.js';
import { mToRange, rangeToM } from './units.js';
import { esc, fmt, ru, state, ui, selected } from './ui-core.js';
import { fmtIn } from './ui-shoot.js';

const SPECIES = ['Whitetail deer', 'Mule deer', 'Elk', 'Pronghorn', 'Black bear', 'Moose', 'Wild hog', 'Coyote', 'Turkey', 'Sheep', 'Mountain goat', 'Caribou'];

const pos = (p) => (p ? `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}` : 'not set');

function rifleLoadLabel(h) {
  const g = (state.guns || []).find((x) => x.id === h.gunId);
  const l = g?.loads.find((x) => x.id === h.loadId);
  return g ? `${store.gunLabel(g)}${l ? ` · ${store.loadLabel(l)}` : ''}` : '';
}

/** Range between the two points, metres, or null. */
export function huntMapRange(h) {
  return h.kill && h.shotFrom ? distanceBearing(h.shotFrom, h.kill).distanceM : null;
}

export function viewHunts() {
  const hunts = [...(state.hunts || [])].sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  const count = (o) => hunts.filter((h) => h.outcome === o).length;
  const kills = hunts.filter((h) => h.outcome === 'kill' && Number(h.rangeM) > 0);
  const avg = kills.length ? kills.reduce((n, h) => n + Number(h.rangeM), 0) / kills.length : 0;
  const far = kills.length ? Math.max(...kills.map((h) => Number(h.rangeM))) : 0;
  return `<div class="card">
      <div class="row space"><h2>Hunt log</h2><a class="btn primary small" href="#hunt/new">Log a hunt</a></div>
      ${
        hunts.length
          ? `<p>${count('kill')} kill${count('kill') === 1 ? '' : 's'}${count('lost') ? ` · ${count('lost')} hit, not recovered` : ''}${count('miss') ? ` · ${count('miss')} miss${count('miss') === 1 ? '' : 'es'}` : ''}${
              kills.length ? ` · kills at ${fmt(mToRange(avg, ru()), 0)} ${ru()} on average, farthest ${fmt(mToRange(far, ru()), 0)} ${ru()}` : ''
            }</p>`
          : '<p class="muted">Nothing logged yet. Log a hunt from here, or from the map: range the animal, then tap "Log a hunt here".</p>'
      }
      <div class="row"><a class="btn small" href="#map">Show on the map</a>${hunts.some((h) => h.kill || h.shotFrom) ? '<button class="btn small" data-action="hunts-gpx">Export GPX</button>' : ''}</div>
      <p class="hint">Locations stay on this phone and in your backups. They're never included when you share a rifle. GPX opens in most map apps.</p>
    </div>
    ${
      hunts.length
        ? `<div class="card"><ul class="log-list">${hunts
            .map(
              (
                h,
              ) => `<li><div><b>${esc(store.huntLabel(h))}</b> · <span class="hunt-${esc(h.outcome)}">${esc(store.HUNT_OUTCOMES[h.outcome] || h.outcome)}</span>${
                Number(h.rangeM) > 0 ? ` · ${fmt(mToRange(Number(h.rangeM), ru()), 0)} ${ru()}` : ''
              }<div class="muted small">${esc(h.date)}${h.time ? ` ${esc(h.time)}` : ''}${rifleLoadLabel(h) ? ` · ${esc(rifleLoadLabel(h))}` : ''}${h.kill ? '' : ' · no location'}</div></div>
              <div class="row tight">${h.kill ? `<button class="btn small" data-action="hunt-map" data-id="${h.id}">Map</button>` : ''}<a class="btn small" href="#hunt/${h.id}">Edit</a></div></li>`,
            )
            .join('')}</ul></div>`
        : ''
    }`;
}

export function viewHuntForm(id) {
  const existing = id !== 'new' ? (state.hunts || []).find((h) => h.id === id) : null;
  if (id !== 'new' && !existing) return '<div class="card">Hunt not found.</div>';
  // A draft keeps positions picked with GPS before the form is saved.
  if (!ui.huntDraft || ui.huntDraft.id !== (existing?.id || 'new')) {
    const { gun, load } = selected();
    ui.huntDraft = existing
      ? structuredClone(existing)
      : { ...store.newHunt(), id: 'new', gunId: gun?.id || '', loadId: load?.id || '', ...(ui.huntSeed || {}) };
    ui.huntSeed = null;
  }
  const h = ui.huntDraft;
  const mapM = huntMapRange(h);
  const rangeShown = Number(h.rangeM) > 0 ? fmtIn(mToRange(Number(h.rangeM), ru()), 0) : '';
  const opts = (state.guns || [])
    .flatMap((g) => g.loads.map((l) => [`${g.id}|${l.id}`, `${store.gunLabel(g)} · ${store.loadLabel(l)}`]))
    .map(([v, t]) => `<option value="${esc(v)}" ${v === `${h.gunId}|${h.loadId}` ? 'selected' : ''}>${esc(t)}</option>`)
    .join('');
  return `<form class="card" data-form="hunt" data-id="${esc(existing?.id || 'new')}">
    <h2>${existing ? 'Edit hunt' : 'Log a hunt'}</h2>
    <div class="grid">
      <label>Date<input type="date" name="date" value="${esc(h.date)}" required></label>
      <label>Time<input type="time" name="time" value="${esc(h.time)}"></label>
      <label>Species<input name="species" list="species-list" value="${esc(h.species)}" placeholder="e.g. Mule deer" autocomplete="off"></label>
      <datalist id="species-list">${SPECIES.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
      <label>Animal<input name="animal" value="${esc(h.animal)}" placeholder="e.g. 4x4 buck"></label>
      <label>What happened<select name="outcome">${Object.entries(store.HUNT_OUTCOMES)
        .map(([k, v]) => `<option value="${k}" ${h.outcome === k ? 'selected' : ''}>${esc(v)}</option>`)
        .join('')}</select></label>
      <label>Shots fired<input name="shots" inputmode="decimal" value="${esc(h.shots ?? '')}"></label>
      <label class="full">Rifle · load<select name="rifleLoad"><option value="">None</option>${opts}</select></label>
      <label>Range (${ru()})<input name="range" inputmode="decimal" value="${esc(rangeShown)}" placeholder="${mapM ? fmt(mToRange(mapM, ru()), 0) : ''}"></label>
      <label>After the shot<input name="recovered" value="${esc(h.recovered)}" placeholder="e.g. went 40 yd, down in sight"></label>
    </div>
    <h3>Where</h3>
    <p class="small"><b>Animal:</b> ${esc(pos(h.kill))}<br><b>Shot from:</b> ${esc(pos(h.shotFrom))}${
      mapM
        ? `<br><span class="muted">${fmt(mToRange(mapM, ru()), 0)} ${ru()} apart${Number(h.rangeM) > 0 ? '' : ': used as the range if you leave it blank'}</span>`
        : ''
    }</p>
    <div class="row">
      <button type="button" class="btn small" data-action="hunt-gps" data-key="kill">I'm at the animal: use my GPS</button>
      <button type="button" class="btn small" data-action="hunt-gps" data-key="shotFrom">I shot from here: use my GPS</button>
      ${state.map.target || state.map.me ? '<button type="button" class="btn small" data-action="hunt-from-map">Use the map\'s target and position</button>' : ''}
    </div>
    <label class="full">Notes<textarea name="notes" rows="3" placeholder="Shot placement, blood trail, wind, what you'd do differently">${esc(h.notes)}</textarea></label>
    <div class="row">
      <button class="btn primary" type="submit">Save</button>
      <a class="btn" href="#hunts">Cancel</a>
      ${existing ? `<button type="button" class="btn danger" data-action="hunt-delete" data-id="${existing.id}">Delete</button>` : ''}
    </div>
  </form>`;
}

/** Read the form into the draft (so a GPS fix doesn't lose typed text). */
export function readHuntForm(form) {
  const h = ui.huntDraft;
  if (!h || !form) return h;
  const fd = new FormData(form);
  for (const k of ['date', 'time', 'species', 'animal', 'outcome', 'recovered', 'notes']) h[k] = String(fd.get(k) ?? '').trim();
  h.shots = String(fd.get('shots') ?? '').trim();
  const [gunId, loadId] = String(fd.get('rifleLoad') || '|').split('|');
  h.gunId = gunId || '';
  h.loadId = loadId || '';
  const r = Number(String(fd.get('range') ?? '').trim());
  h.rangeM = r > 0 ? rangeToM(r, ru()) : '';
  return h;
}
