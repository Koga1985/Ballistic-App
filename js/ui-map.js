// Map ranging: tap a target on the map for range, direction and angle.
import * as store from './store.js';
import { distanceBearing, slant, compassPoint, fetchElevations } from './geo.js';
import { getPosition } from './weather.js';
import { mToRange } from './units.js';
import { esc, fmt, persist, ru, state, toast, ui, selected, forType, setupLoad, envFromConditions } from './ui-core.js';
import { ethicalRange } from './hunting.js';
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
  // The US government's maps (USGS, The National Map): public domain, US
  // only, and the only ones here that may be saved for offline use.
  sat: { name: 'Satellite (US)', url: usgs('USGSImageryOnly'), opts: usgsOpts(), usgs: true, kbPerTile: 25 },
  hybrid: { name: 'Satellite + topo (US)', url: usgs('USGSImageryTopo'), opts: usgsOpts(), usgs: true, kbPerTile: 30 },
  usgsTopo: { name: 'USGS topo (US)', url: usgs('USGSTopo'), opts: usgsOpts(), usgs: true, kbPerTile: 15 },
};
function usgs(service) {
  return `https://basemap.nationalmap.gov/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`;
}
function usgsOpts() {
  return {
    maxNativeZoom: 16,
    maxZoom: 19,
    attribution: 'Map: <a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>',
  };
}
export const MAP_LAYERS = LAYERS;
export const OFFLINE_CACHE = 'ballistic-app-offline-maps';
const MAX_SAVE_TILES = 3000;

const elevCache = new Map(); // "lat,lon" -> metres // last result: { horizontalM, bearingDeg, rangeM, angleDeg, riseM }

export function viewMap() {
  const m = state.map;
  const seg = (key, val, label) => `<button class="${m[key] === val ? 'on' : ''}" data-action="map-set" data-key="${key}" data-val="${val}">${label}</button>`;
  return `<div class="card map-card">
      <div class="row space"><h2>Map ranging</h2><a class="btn small" href="#shoot">Shoot</a></div>
      <div id="map" class="map"><p class="muted">Loading the map…</p></div>
      <div class="grid">
        <label>Tap the map to set<div class="seg">${seg('tapSets', 'target', 'Target')}${seg('tapSets', 'me', 'My position')}</div></label>
        <label>Map<select data-action="map-layer">${Object.entries(LAYERS)
          .map(([k, v]) => `<option value="${k}" ${m.layer === k ? 'selected' : ''}>${esc(v.name)}</option>`)
          .join('')}</select></label>
      </div>
      <div class="row">
        <label class="check small"><input type="checkbox" data-action="map-toggle" data-key="rings" ${m.rings !== false ? 'checked' : ''}> Range rings</label>
        <label class="check small"><input type="checkbox" data-action="map-toggle" data-key="hunts" ${m.hunts !== false ? 'checked' : ''}> Hunt log</label>
      </div>
      <div class="row"><button class="btn" data-action="map-gps">Put me at my GPS position</button><a class="btn small" href="#hunts">Hunt log</a></div>
      <label class="check"><input type="checkbox" data-action="map-follow" ${ui.mapFollowId != null ? 'checked' : ''}> Follow me: keep my position, rings and range up to date as I walk</label>
      <p class="hint small" id="follow-status" aria-live="polite">${followStatus()}</p>
      ${ethicalHint()}
      <div id="map-out">${mapOutHtml()}</div>
      ${offlineHtml()}
      <p class="hint">Map areas you have looked at stay available offline for a while; save an area (above) to be sure. Angles come from a 90 m terrain model, so they can be a degree or two off on steep or broken ground: check with the Level when you're there.</p>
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
  // USGS tiles are loaded without asking for CORS, so they show even if
  // that server doesn't allow it (the offline copy is made separately).
  ui.mapLayers = Object.fromEntries(Object.entries(LAYERS).map(([k, v]) => [k, L.tileLayer(v.url, { ...v.opts, crossOrigin: !v.usgs })]));
  (ui.mapLayers[m.layer] || ui.mapLayers.topo).addTo(ui.leafletMap);
  if (start) ui.leafletMap.setView([start.lat, start.lon], start.zoom || 15);
  else ui.leafletMap.setView([39.5, -98.35], 4); // the whole US until there is a position
  ui.leafletMap.on('zoomend', () => drawMap());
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
  if (me && state.map.rings !== false) drawRings(L, me);
  if (state.map.hunts !== false) drawHunts(L);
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
  // While following, a height looked up within 30 m of here is used again,
  // so walking doesn't ask the terrain service every few steps.
  if (!elevCache.has(key(me)) && ui.meElev && distanceBearing(ui.meElev.p, me).distanceM < 30) elevCache.set(key(me), ui.meElev.h);
  try {
    const need = [me, target].filter((p) => !elevCache.has(key(p)));
    if (need.length) {
      const hs = await fetchElevations(need);
      need.forEach((p, i) => elevCache.set(key(p), hs[i]));
    }
    // Still the same points?
    if (Number.isFinite(elevCache.get(key(me)))) ui.meElev = { p: me, h: elevCache.get(key(me)) };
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
    <div class="row"><button class="btn primary" data-action="map-use" ${c.pending ? 'disabled' : ''}>Use for this shot</button><button class="btn" data-action="map-hunt" ${c.pending ? 'disabled' : ''}>Log a hunt here</button></div>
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

// ---------- range rings ----------

/** Ring spacing and how far out, in yards or metres, for the zoom. */
export function ringPlan(zoom) {
  if (zoom >= 16) return { step: 100, max: 600 };
  if (zoom >= 15) return { step: 100, max: 1000 };
  if (zoom >= 14) return { step: 200, max: 1600 };
  if (zoom >= 12) return { step: 500, max: 3000 };
  return { step: 1000, max: 5000 };
}

function ringLabel(L, me, radiusM, text, cls, east = false) {
  // On the ring, straight north of you (or east, to stay clear of the others).
  const d = (radiusM / 6371000) * (180 / Math.PI);
  const at = east ? [me.lat, me.lon + d / Math.cos((me.lat * Math.PI) / 180)] : [me.lat + d, me.lon];
  return L.marker(at, { interactive: false, icon: L.divIcon({ className: `ring-label ${cls || ''}`, html: `<span>${esc(text)}</span>`, iconSize: null }) });
}

function drawRings(L, me) {
  const unitM = ru() === 'm' ? 1 : 0.9144;
  const { step, max } = ringPlan(ui.leafletMap.getZoom());
  for (let r = step; r <= max; r += step) {
    const m = r * unitM;
    // White on photos, dark on the light topo and street maps.
    const color = ['sat', 'hybrid'].includes(state.map.layer) ? '#ffffff' : '#1f2937';
    ui.mapShapes.push(L.circle([me.lat, me.lon], { radius: m, color, weight: 1, opacity: 0.75, fill: false, interactive: false }).addTo(ui.leafletMap));
    ui.mapShapes.push(ringLabel(L, me, m, `${r}`).addTo(ui.leafletMap));
  }
  // Hunters: how far this load is ethical today.
  if (forType('hunter')) {
    const { gun, load } = selected();
    let yd = null;
    try {
      yd = gun && load ? ethicalRange(gun, setupLoad(gun, load), envFromConditions())?.yd : null;
    } catch {
      /* no ring */
    }
    if (yd > 0) {
      const m = yd * 0.9144;
      ui.mapShapes.push(
        L.circle([me.lat, me.lon], { radius: m, color: '#f0a020', weight: 3, dashArray: '8 6', fill: false, interactive: false }).addTo(ui.leafletMap),
      );
      ui.mapShapes.push(ringLabel(L, me, m, `Ethical max ${fmt(mToRange(m, ru()), 0)} ${ru()}`, 'ethical').addTo(ui.leafletMap));
    }
  }
}

// ---------- hunt log on the map ----------

const HUNT_COLORS = { kill: '#b91c1c', lost: '#f97316', miss: '#9ca3af', seen: '#3b82f6' };

function drawHunts(L) {
  for (const h of state.hunts || []) {
    if (!h.kill) continue;
    const c = L.circleMarker([h.kill.lat, h.kill.lon], {
      radius: 7,
      color: '#000',
      weight: 1,
      fillColor: HUNT_COLORS[h.outcome] || '#b91c1c',
      fillOpacity: 0.9,
    })
      .bindTooltip(`${store.huntLabel(h)} · ${h.date} (${store.HUNT_OUTCOMES[h.outcome] || ''})`)
      .addTo(ui.leafletMap);
    c.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      location.hash = `#hunt/${h.id}`;
    });
    ui.mapShapes.push(c);
  }
}

// ---------- offline areas ----------

/** Slippy-map tile numbers for a point. */
export function tileXY(lat, lon, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return { x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y)) };
}

/** Every tile URL for an area [south, west, north, east] from zMin to zMax. */
export function areaTiles(layerKey, bounds, zMin, zMax) {
  const [s, w, n, e] = bounds;
  const url = LAYERS[layerKey].url;
  const out = [];
  for (let z = zMin; z <= zMax; z++) {
    const a = tileXY(n, w, z);
    const b = tileXY(s, e, z);
    for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) out.push(url.replace('{z}', z).replace('{x}', x).replace('{y}', y));
  }
  return out;
}

/** Zoom levels to save for the area on screen: a little wider than now, down to full detail, within the tile limit. */
export function savePlan(layerKey, bounds, zoom) {
  const zMin = Math.max(8, Math.min(zoom, 16) - 3);
  for (let zMax = 16; zMax >= Math.min(zoom, 16); zMax--) {
    const n = areaTiles(layerKey, bounds, zMin, zMax).length;
    if (n <= MAX_SAVE_TILES) return { zMin, zMax, n };
  }
  return null;
}

function offlineHtml() {
  const saved = state.map.saved || [];
  const mb = (a) => (areaBytes(a) / 1024 / 1024).toFixed(a.tiles > 400 ? 0 : 1);
  return `<details class="offline-maps" ${ui.offlineOpen ? 'open' : ''}>
    <summary><b>Offline maps</b> <span class="muted small">${saved.length ? `${saved.length} saved` : 'none saved'}</span></summary>
    <p class="hint">Saves the area on screen, so the map shows with no signal. Works with the USGS maps (Satellite, Satellite + topo, USGS topo), which cover the US; OpenStreetMap's rules don't allow saving its maps. Zoom to the area you'll hunt first: the closer in, the more detail is saved.</p>
    <div class="row"><input data-offline-name placeholder="Name, e.g. North unit" aria-label="Name for this area"><button class="btn" data-action="offline-save">Save this area</button></div>
    <p id="offline-progress" class="small" role="status"></p>
    ${saved.length && ui.storagePersisted === false ? `<p class="warn-text small">${esc(UNPROTECTED)}</p>` : ''}
    ${
      saved.length
        ? `<ul class="snap-list">${saved
            .map(
              (
                a,
              ) => `<li><div><b>${esc(a.name)}</b><div class="muted small">${esc(LAYERS[a.layer]?.name || a.layer)} · ${a.tiles} tiles, about ${mb(a)} MB · ${esc(
                a.at ? store.localDate(new Date(a.at)) : '',
              )}</div></div>
        <div class="row tight"><button class="btn small" data-action="offline-show" data-id="${a.id}">Show</button><button class="btn small danger" data-action="offline-delete" data-id="${a.id}">Delete</button></div></li>`,
            )
            .join('')}</ul>`
        : ''
    }
  </details>`;
}

/** Download the area on screen into the offline cache. */
export async function saveArea(name) {
  const layer = state.map.layer;
  if (!LAYERS[layer]?.usgs) return toast('Pick Satellite, Satellite + topo or USGS topo first: only the USGS maps can be saved.', true);
  if (!ui.leafletMap) return;
  if (!('caches' in window)) return toast("This browser can't save maps.", true);
  const b = ui.leafletMap.getBounds();
  const bounds = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((v) => Number(v.toFixed(5)));
  const plan = savePlan(layer, bounds, ui.leafletMap.getZoom());
  if (!plan) return toast('That area is too big to save. Zoom in closer to where you will hunt.', true);
  const mb = ((plan.n * LAYERS[layer].kbPerTile) / 1024).toFixed(1);
  if (!confirm(`Save ${plan.n} map tiles (about ${mb} MB) for offline use? Use Wi-Fi if you can.`)) return;
  const urls = areaTiles(layer, bounds, plan.zMin, plan.zMax);
  const cache = await caches.open(OFFLINE_CACHE);
  const prog = () => document.getElementById('offline-progress');
  let done = 0;
  let ok = 0;
  let bytes = 0;
  let i = 0;
  const worker = async () => {
    while (i < urls.length) {
      const u = urls[i++];
      try {
        const have = await cache.match(u);
        if (have) {
          ok++;
          bytes += (await have.blob()).size;
        } else {
          const res = await fetch(u, { mode: 'cors', credentials: 'omit' });
          if (res.ok) {
            bytes += (await res.clone().blob()).size;
            await cache.put(u, res);
            ok++;
          }
        }
      } catch {
        /* counted as missing */
      }
      done++;
      if (done % 10 === 0 && prog()) prog().textContent = `Saving… ${done} of ${urls.length}`;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (!ok) {
    if (prog()) prog().textContent = '';
    return toast("Couldn't save any of it: no signal, or the USGS map server refused. Try again with signal.", true);
  }
  state.map.saved = [
    ...(state.map.saved || []),
    {
      id: store.newId(),
      name: name || `Area ${(state.map.saved || []).length + 1}`,
      layer,
      bounds,
      zMin: plan.zMin,
      zMax: plan.zMax,
      tiles: ok,
      bytes,
      at: new Date().toISOString(),
    },
  ];
  persist();
  ui.offlineOpen = true;
  if (prog())
    prog().textContent =
      ok < urls.length ? `Saved ${ok} of ${urls.length} tiles; ${urls.length - ok} failed (try again to fill them in).` : `Saved all ${ok} tiles.`;
  return { ok, total: urls.length };
}

/** Delete a saved area's tiles, keeping any another saved area still needs. */
export async function deleteArea(id) {
  const a = (state.map.saved || []).find((x) => x.id === id);
  if (!a) return;
  state.map.saved = state.map.saved.filter((x) => x !== a);
  persist();
  if (!('caches' in window)) return;
  const keep = new Set(state.map.saved.flatMap((x) => areaTiles(x.layer, x.bounds, x.zMin, x.zMax)));
  const cache = await caches.open(OFFLINE_CACHE);
  await Promise.all(
    areaTiles(a.layer, a.bounds, a.zMin, a.zMax)
      .filter((u) => !keep.has(u))
      .map((u) => cache.delete(u)),
  );
}

export function showArea(id) {
  const a = (state.map.saved || []).find((x) => x.id === id);
  if (!a || !ui.leafletMap) return;
  setLayer(a.layer);
  ui.leafletMap.fitBounds([
    [a.bounds[0], a.bounds[1]],
    [a.bounds[2], a.bounds[3]],
  ]);
}

export function setLayer(key) {
  if (!LAYERS[key]) return;
  state.map.layer = key;
  persist();
  const sel = document.querySelector('[data-action="map-layer"]');
  if (sel) sel.value = key;
  if (!ui.leafletMap) return;
  for (const l of Object.values(ui.mapLayers)) l.remove();
  ui.mapLayers[key].addTo(ui.leafletMap);
  drawMap(); // ring colour follows the map
}

/** Hunters whose load has no minimum: say how to get the ethical range ring. */
function ethicalHint() {
  if (!forType('hunter') || state.map.rings === false) return '';
  const { gun, load } = selected();
  if (!load || Number(load.minVelocity) > 0 || Number(load.minEnergy) > 0) return '';
  return `<p class="hint small">Set a minimum velocity or energy on <a href="#load/${gun.id}/${load.id}">this load</a> to see your ethical range ring.</p>`;
}

// ---------- follow me ----------

function followStatus() {
  if (ui.mapFollowId == null) return '';
  const f = ui.mapFollowFix;
  if (!f) return ui.mapFollowLost ? 'No GPS signal yet, still trying…' : 'Waiting for GPS…';
  if (ui.mapFollowLost) return 'GPS signal lost, still trying: your position shows where it last had a fix.';
  return `Following: GPS within about ${Math.round(f.accuracy)} m${f.accuracy > 30 ? ' (weak: rings and range may jump)' : ''}. Stops when you leave the map.`;
}

function showFollowStatus() {
  const el = document.getElementById('follow-status');
  if (el) el.textContent = followStatus();
}

/** Watch the GPS while the map is open; moves of under 5 m are ignored. */
export function startFollow() {
  if (ui.mapFollowId != null) return;
  if (!('geolocation' in navigator)) {
    toast('This browser has no location access.', true);
    return;
  }
  ui.mapFollowFix = null;
  ui.mapFollowId = navigator.geolocation.watchPosition(
    (pos) => {
      const c = pos.coords;
      const p = { lat: c.latitude, lon: c.longitude };
      const first = !ui.mapFollowFix;
      ui.mapFollowFix = { accuracy: c.accuracy || 0 };
      ui.mapFollowLost = false;
      showFollowStatus();
      const old = state.map.me;
      if (!first && old && distanceBearing(old, p).distanceM < 5) return;
      state.map.me = p;
      // Saved now and then, not on every step.
      if (first || Date.now() - (ui.mapFollowSaved || 0) > 30000) {
        ui.mapFollowSaved = Date.now();
        state.conditions.latitude = Number(p.lat.toFixed(4));
        state.conditions.longitude = Number(p.lon.toFixed(4));
        persist();
      }
      if (!ui.leafletMap) return;
      if (first) ui.leafletMap.setView([p.lat, p.lon], Math.max(ui.leafletMap.getZoom(), 15));
      else if (!ui.leafletMap.getBounds().pad(-0.15).contains([p.lat, p.lon])) ui.leafletMap.panTo([p.lat, p.lon]);
      drawMap();
    },
    (err) => {
      // Under trees or in a canyon the GPS drops out now and then: keep
      // watching. Only a refused permission turns Follow me off.
      if (err.code !== 1) {
        ui.mapFollowLost = true;
        showFollowStatus();
        return;
      }
      stopFollow();
      const box = document.querySelector('[data-action=map-follow]');
      if (box) box.checked = false;
      toast('Location permission was denied.', true);
    },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
  );
  showFollowStatus();
}

export function stopFollow() {
  if (ui.mapFollowId == null) return;
  navigator.geolocation?.clearWatch(ui.mapFollowId);
  ui.mapFollowId = null;
  ui.mapFollowFix = null;
  if (state.map.me) persist();
  showFollowStatus();
}

export const UNPROTECTED =
  "Chrome hasn't protected this app's storage, so it may clear saved maps (and your data) when the phone runs low on space. Install the app to the home screen, which usually protects it, and keep a backup.";

/** Bytes an area holds: measured when saved, else estimated. */
export function areaBytes(a) {
  return a.bytes > 0 ? a.bytes : a.tiles * (LAYERS[a.layer]?.kbPerTile || 25) * 1024;
}

/** Offline maps' total size (shared tiles counted once per area). */
export function offlineBytes() {
  return (state.map.saved || []).reduce((n, a) => n + areaBytes(a), 0);
}
