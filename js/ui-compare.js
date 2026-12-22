// Compare two loads side by side: elevation, wind drift, velocity and
// energy at the same distances, in today's conditions.
import * as store from './store.js';
import { state, esc, fmt, computeAt, selected, ru } from './ui-core.js';
import { radTo, rangeToM, mToRange } from './units.js';
import { cardSpan } from './ui-cards.js';

const WIND_MPH = 10;

function pick(key) {
  const [gid, lid] = String(key || '').split('|');
  const gun = store.findGun(state, gid);
  const load = gun?.loads.find((l) => l.id === lid);
  return gun && load ? { gun, load, key: `${gun.id}|${load.id}` } : null;
}

/** The two picks: what the user chose, else the load in use and the next one. */
export function comparePicks() {
  const all = state.guns.flatMap((g) => g.loads.map((l) => `${g.id}|${l.id}`));
  const cur = selected();
  const c = state.compare || {};
  const a = pick(c.a) || pick(cur.gun && cur.load ? `${cur.gun.id}|${cur.load.id}` : all[0]);
  const b = pick(c.b) || pick(all.find((k) => k !== a?.key));
  return { a, b, all };
}

function options(all, chosen) {
  return state.guns
    .filter((g) => g.loads.length)
    .map(
      (g) =>
        `<optgroup label="${esc(store.gunLabel(g))}">${g.loads
          .map((l) => {
            const k = `${g.id}|${l.id}`;
            return `<option value="${k}" ${k === chosen ? 'selected' : ''}>${esc(store.gunLabel(g))} · ${esc(store.loadLabel(l))}</option>`;
          })
          .join('')}</optgroup>`,
    )
    .join('');
}

/** Rows for one load: [{ rangeM, elev, wind, v, e }] in `units`, or an error string. */
function rowsFor(p, rangesM, units) {
  try {
    const shot = { ...state.shot, windMph: WIND_MPH, windFromDeg: 90, windZonesOn: false, lookAngleDeg: 0, coriolis: false };
    return computeAt(rangesM, p.gun, p.load, shot).rows.map((r) => ({
      rangeM: r.rangeM,
      elev: radTo(units, r.elevRad),
      wind: Math.abs(radTo(units, r.windRad)),
      v: r.velocityFps,
      e: r.energyFtLb,
    }));
  } catch (err) {
    return String(err.message || err);
  }
}

export function viewCompare() {
  const { a, b, all } = comparePicks();
  if (all.length < 2)
    return `<div class="card"><h2>Compare loads</h2><p>Add at least two loads (on one rifle or several) to compare them.</p><a class="btn" href="#guns">Rifles</a></div>`;
  const units = a.gun.optic.turretUnits === 'MOA' ? 'MOA' : 'MIL';
  const span = cardSpan(a.gun, a.load);
  const ranges = [];
  for (let r = Number(span.from); r <= Number(span.to) + 1e-9 && ranges.length < 40; r += Number(span.step)) if (r > 0) ranges.push(r);
  const rangesM = ranges.map((r) => rangeToM(r, ru()));
  const ra = rowsFor(a, rangesM, units);
  const rb = rowsFor(b, rangesM, units);
  const err = typeof ra === 'string' || typeof rb === 'string' ? `<p class="warn-text">${esc(typeof ra === 'string' ? ra : rb)}</p>` : '';
  const sonic = (v) => (v < 1125 ? ' class="sub"' : v < 1340 ? ' class="trans"' : '');
  const body =
    err ||
    ra
      .map((x, i) => {
        const y = rb[i];
        return `<tr><td>${fmt(mToRange(x.rangeM, ru()), 0)}</td>
          <td><b>${fmt(x.elev, 1)}</b></td><td><b>${fmt(y.elev, 1)}</b></td>
          <td>${fmt(x.wind, 1)}</td><td>${fmt(y.wind, 1)}</td>
          <td${sonic(x.v)}>${fmt(x.v, 0)}</td><td${sonic(y.v)}>${fmt(y.v, 0)}</td>
          <td>${fmt(x.e, 0)}</td><td>${fmt(y.e, 0)}</td></tr>`;
      })
      .join('');
  let summary = '';
  if (!err && ra.length) {
    const x = ra.at(-1);
    const y = rb.at(-1);
    const far = `${fmt(mToRange(x.rangeM, ru()), 0)} ${ru()}`;
    const elevMore = y.elev > x.elev ? 'B' : 'A';
    const windMore = y.wind > x.wind ? 'B' : 'A';
    const lo = Math.min(x.wind, y.wind);
    const pct = lo > 0 ? (Math.max(x.wind, y.wind) / lo - 1) * 100 : 0;
    summary = `<p>At ${far}: <b>${elevMore}</b> needs ${fmt(Math.abs(y.elev - x.elev), 1)} ${units} more elevation, and <b>${windMore}</b> drifts ${fmt(
      Math.abs(y.wind - x.wind),
      1,
    )} ${units} (${fmt(pct, 0)}%) more in a ${WIND_MPH} mph crosswind. Energy: A ${fmt(x.e, 0)}, B ${fmt(y.e, 0)} ft-lb.</p>`;
  }
  return `<div class="card">
      <div class="row space"><h2>Compare loads</h2><a class="btn small" href="#card">← Range card</a></div>
      <label class="full">A<select data-compare="a">${options(all, a.key)}</select></label>
      <label class="full">B<select data-compare="b">${options(all, b?.key)}</select></label>
      <p class="hint">Today's conditions, each load with its own rifle and zero. Wind is a full-value ${WIND_MPH} mph crosswind. Elevation and wind in ${units} (A's scope). Distances from A's range card.</p>
      ${summary}
    </div>
    <div class="card"><div class="table-wrap"><table class="compare-table">
      <thead><tr><th rowspan="2">${ru()}</th><th colspan="2">Elev ${units}</th><th colspan="2">Wind ${WIND_MPH} mph</th><th colspan="2">fps</th><th colspan="2">ft-lb</th></tr>
      <tr><th>A</th><th>B</th><th>A</th><th>B</th><th>A</th><th>B</th><th>A</th><th>B</th></tr></thead>
      <tbody>${body}</tbody></table></div>
      <p class="muted small">Orange: transonic. Red: subsonic.</p></div>`;
}
