// Map ranging: tap a target on the map for range, direction and angle.
import * as store from './store.js';
import { distanceBearing, slant, compassPoint, fetchElevations } from './geo.js';
import { getPosition } from './weather.js';
import { mToRange } from './units.js';
import { esc, fmt, persist, ru, state, toast, ui } from './ui-core.js';
import { loadScript } from './ui-rifles.js';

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

const elevCache = new Map(); // "lat,lon" -> metres // last result: { horizontalM, bearingDeg, rangeM, angleDeg, riseM }

export function viewMap() {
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

/** Add a stylesheet once (the map's, only when the map opens). */
function loadStyle(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  document.head.appendChild(l);
}

export async function initMap() {
  const el = document.getElementById('map');
  try {
    loadStyle('vendor/leaflet/leaflet.css');
    await loadScript('vendor/leaflet/leaflet.js');
  } catch {
    el.innerHTML = '<p class="bad">The map needs signal the first time it opens.</p>';
    return;
  }
  const L = globalThis.L;
  el.innerHTML = '';
  const m = state.map;
  const start = m.view || (m.me ? { lat: m.me.lat, lon: m.me.lon, zoom: 15 } : null);
  ui.leafletMap = L.map(el, { zoomControl: true, attributionControl: true });
  ui.mapLayers = Object.fromEntries(Object.entries(LAYERS).map(([k, v]) => [k, L.tileLayer(v.url, { ...v.opts, crossOrigin: true })]));
  (ui.mapLayers[m.layer] || ui.mapLayers.topo).addTo(ui.leafletMap);
  if (start) ui.leafletMap.setView([start.lat, start.lon], start.zoom || 15);
  else ui.leafletMap.setView([39.5, -98.35], 4); // the whole US until there is a position
  ui.leafletMap.on('moveend', () => {
    const c = ui.leafletMap.getCenter();
    state.map.view = { lat: c.lat, lon: c.lng, zoom: ui.leafletMap.getZoom() };
    persist();
  });
  ui.leafletMap.on('click', (e) => {
    const p = { lat: e.latlng.lat, lon: e.latlng.lng };
    state.map[state.map.tapSets === 'me' ? 'me' : 'target'] = p;
    if (state.map.tapSets === 'me') setMapMode('tapSets', 'target'); // then tap the target
    persist();
    drawMap();
  });
  drawMap();
  if (!m.view && !m.me) locateMe(false);
}

export function setMapMode(key, val) {
  state.map[key] = val;
  for (const b of document.querySelectorAll(`[data-action="map-set"][data-key="${key}"]`)) b.classList.toggle('on', b.dataset.val === val);
}

export function drawMap() {
  const L = globalThis.L;
  if (!ui.leafletMap || !L) return;
  for (const s of ui.mapShapes) s.remove();
  ui.mapShapes = [];
  const { me, target } = state.map;
  const stage = store.stageTargets(state, state.targetStage || '').filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lon));
  for (const t of stage) {
    const c = L.circleMarker([t.lat, t.lon], { radius: 6, color: '#f0a020', weight: 2, fillOpacity: 0.5 }).bindTooltip(t.name).addTo(ui.leafletMap);
    c.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      state.map.target = { lat: t.lat, lon: t.lon };
      persist();
      drawMap();
    });
    ui.mapShapes.push(c);
  }
  if (me)
    ui.mapShapes.push(L.circleMarker([me.lat, me.lon], { radius: 8, color: '#3b82f6', weight: 3, fillOpacity: 0.8 }).bindTooltip('You').addTo(ui.leafletMap));
  if (target)
    ui.mapShapes.push(
      L.circleMarker([target.lat, target.lon], { radius: 8, color: '#ff3b30', weight: 3, fillOpacity: 0.8 }).bindTooltip('Target').addTo(ui.leafletMap),
    );
  if (me && target)
    ui.mapShapes.push(
      L.polyline(
        [
          [me.lat, me.lon],
          [target.lat, target.lon],
        ],
        { color: '#ff3b30', weight: 2, dashArray: '6 6' },
      ).addTo(ui.leafletMap),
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
    ui.mapCalc = null;
    out();
    return;
  }
  const db = distanceBearing(me, target);
  ui.mapCalc = { horizontalM: db.distanceM, bearingDeg: db.bearingDeg, rangeM: db.distanceM, angleDeg: null, riseM: null, pending: true };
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
    ui.mapCalc = { ...ui.mapCalc, ...sl, pending: false };
  } catch {
    ui.mapCalc = { ...ui.mapCalc, pending: false, noElevation: true };
  }
  out();
}

function mapOutHtml() {
  const { me, target } = state.map;
  if (!me) return '<p class="muted">Set your position: GPS, or choose "My position" and tap the map.</p>';
  if (!target) return '<p class="muted">Now tap the target on the map.</p>';
  if (!ui.mapCalc) return '';
  const c = ui.mapCalc;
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

export async function locateMe(announce = true) {
  try {
    const pos = await getPosition();
    state.map.me = { lat: pos.latitude, lon: pos.longitude };
    state.conditions.latitude = Number(pos.latitude.toFixed(4));
    state.conditions.longitude = Number(pos.longitude.toFixed(4));
    persist();
    if (ui.leafletMap) {
      ui.leafletMap.setView([pos.latitude, pos.longitude], Math.max(ui.leafletMap.getZoom(), 15));
      drawMap();
    }
    if (announce) toast('You are on the map. Now tap the target.');
  } catch (err) {
    if (announce) toast(err.message, true);
  }
}
