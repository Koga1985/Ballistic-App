// "Getting better": progress from recorded shots, and what to practice next.
import * as store from './store.js';
import { S, esc, ru, state, ui } from './ui-core.js';
import { tip } from './ui-settings.js';
import { viewShots } from './ui-shoot.js';

const pct = (h, n) => (n ? Math.round((h / n) * 100) : null);

export function viewProgress(gunId) {
  const gun = store.findGun(state, gunId);
  if (!gun) return '<div class="card">Rifle not found.</div>';
  const loads = gun.loads || [];
  const loadId = loads.some((l) => l.id === ui.progressLoad) ? ui.progressLoad : '';
  const unit = ru() === 'm' ? 'm' : 'yd';
  const setups = store.shotSetups(gun);
  const showSetups = setups.some(Boolean);
  const setup = showSetups && ui.progressSetup !== undefined && ui.progressSetup !== null && setups.includes(ui.progressSetup) ? ui.progressSetup : null;
  const p = store.progressStats(gun, { loadId, unit, setup });
  const advice = store.practiceAdvice(p, { shooterType: S().shooterType });
  return `
    <div class="card">
      <div class="row space"><h2>Getting better</h2><a class="btn small" href="#shoot">Shoot</a></div>
      <p class="muted small">${esc(store.gunLabel(gun))}</p>
      ${
        loads.length > 1
          ? `<label class="full">Load<select data-action="progress-load">
              <option value="">All loads</option>
              ${loads.map((l) => `<option value="${l.id}" ${l.id === loadId ? 'selected' : ''}>${esc(store.loadLabel(l))}</option>`).join('')}
            </select></label>`
          : ''
      }
      ${
        showSetups
          ? `<label class="full">Setup<select data-action="progress-setup">
              <option value="*" ${setup === null ? 'selected' : ''}>All setups</option>
              <option value="" ${setup === '' ? 'selected' : ''}>As zeroed (no setup)</option>
              ${setups
                .filter(Boolean)
                .map((n) => `<option value="${esc(n)}" ${n === setup ? 'selected' : ''}>${esc(n)}</option>`)
                .join('')}
            </select></label>`
          : ''
      }
      ${tiles(p)}
    </div>
    <div class="card practice">
      <h2>Practice next ${tip('practiceAdvice')}</h2>
      <ol class="advice">${advice
        .map((a) => `<li data-key="${a.key}"><b>${esc(a.title)}</b><div>${esc(a.text)}${a.href ? ` <a href="${a.href}">Go</a>` : ''}</div></li>`)
        .join('')}</ol>
      ${advice.length ? '' : '<p class="muted">Nothing stands out yet: keep recording, and mark where misses go.</p>'}
    </div>
    ${trendCard(p)}
    ${distanceCard(p)}
    ${missCard(p)}
    ${viewShots(gunId, { details: true })}`;
}

function tiles(p) {
  const tile = (v, label, sub) => `<div><b>${v === null ? '–' : `${v}%`}</b><small>${esc(label)}${sub ? `<br>${esc(sub)}` : ''}</small></div>`;
  const rec = p.sessions.filter((s) => p.recentDays.includes(s.date)).reduce((a, s) => [a[0] + s.firstHits, a[1] + s.firsts], [0, 0]);
  return `<div class="stats">
    ${tile(pct(p.firsts.hits, p.firsts.shots), 'first-round hits', `${p.firsts.hits}/${p.firsts.shots}`)}
    ${tile(p.hasEarlier ? pct(rec[0], rec[1]) : null, `last ${p.recentDays.length || 3} range days`, p.hasEarlier ? `${rec[0]}/${rec[1]}` : 'needs 4+ days')}
    ${tile(pct(p.cold.hits, p.cold.shots), 'cold bore', `${p.cold.hits}/${p.cold.shots}`)}
  </div>`;
}

/** First-round hit rate per range day: a line with dots, 0–100%. */
function trendCard(p) {
  const days = p.sessions.filter((s) => s.firsts > 0);
  if (days.length < 2) {
    return `<div class="card"><h2>First-round hits by range day</h2><p class="muted">Shows once you've recorded shots on two days.</p></div>`;
  }
  const W = 320;
  const H = 150;
  const L = 34;
  const R = 10;
  const T = 10;
  const B = 24;
  const x = (i) => L + (days.length === 1 ? 0 : (i * (W - L - R)) / (days.length - 1));
  const y = (v) => T + (1 - v) * (H - T - B);
  const pts = days.map((s, i) => ({ s, cx: x(i), cy: y(s.firstHits / s.firsts) }));
  const grid = [0, 0.5, 1]
    .map(
      (v) =>
        `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`,
    )
    .join('');
  const tipText = (s) => `${s.date}: ${s.firstHits}/${s.firsts} first-round hits (${pct(s.firstHits, s.firsts)}%), ${s.hits}/${s.shots} all shots`;
  return `<div class="card">
    <h2>First-round hits by range day ${tip('firstRound')}</h2>
    <div class="chart" data-chart="trend">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="First-round hit rate for each of ${days.length} range days, from ${esc(days[0].date)} to ${esc(days[days.length - 1].date)}">
        ${grid}
        <polyline class="series" points="${pts.map((q) => `${q.cx.toFixed(1)},${q.cy.toFixed(1)}`).join(' ')}"/>
        ${pts.map((q) => `<circle class="dot" cx="${q.cx.toFixed(1)}" cy="${q.cy.toFixed(1)}" r="4.5"/>`).join('')}
        ${pts
          .map(
            (q, i) =>
              `<rect class="hit" x="${(q.cx - (W - L - R) / Math.max(1, days.length - 1) / 2).toFixed(1)}" y="0" width="${((W - L - R) / Math.max(1, days.length - 1)).toFixed(1)}" height="${H}" data-tip="${esc(tipText(q.s))}" data-i="${i}" tabindex="0"><title>${esc(tipText(q.s))}</title></rect>`,
          )
          .join('')}
        <text class="axis" x="${L}" y="${H - 6}">${esc(days[0].date)}</text>
        <text class="axis" x="${W - R}" y="${H - 6}" text-anchor="end">${esc(days[days.length - 1].date)}</text>
      </svg>
      <div class="chart-tip" aria-live="polite"></div>
    </div>
    <details><summary class="small">As a table</summary>
      <table class="dope-table"><thead><tr><th>Day</th><th>First round</th><th>All shots</th></tr></thead><tbody>${[...days]
        .reverse()
        .map(
          (s) =>
            `<tr><td>${esc(s.date)}</td><td>${pct(s.firstHits, s.firsts)}% <span class="muted small">${s.firstHits}/${s.firsts}</span></td><td>${s.hits}/${s.shots}</td></tr>`,
        )
        .join('')}</tbody></table>
    </details>
  </div>`;
}

/** First-round hit rate per distance band: bar = all days, tick = before your last 3 days. */
function distanceCard(p) {
  if (!p.bands.length) return '';
  const showEarlier = p.hasEarlier;
  const rows = p.bands
    .map((b) => {
      const all = pct(b.all.firstHits, b.all.firsts);
      const rec = b.recent.firsts >= 3 ? pct(b.recent.firstHits, b.recent.firsts) : null;
      const ear = b.earlier.firsts >= 3 ? pct(b.earlier.firstHits, b.earlier.firsts) : null;
      const d = rec !== null && ear !== null ? rec - ear : null;
      return `<li>
        <span class="m-name">${b.from}–${b.to - 1} ${p.unit}</span>
        <span class="m-bar" title="${all}% of ${b.all.firsts} first-round shots"><span class="m-fill" style="width:${all}%"></span>${
          showEarlier && ear !== null ? `<span class="m-tick" style="left:${ear}%" title="Before: ${ear}%"></span>` : ''
        }</span>
        <span class="m-fig"><b>${all}%</b></span>
        <span class="m-sub muted small">${b.all.firstHits} of ${b.all.firsts} first-round hits${
          d !== null && d !== 0 ? ` · ${d > 0 ? '▲ up' : '▼ down'} ${Math.abs(d)} points lately` : ''
        }${b.all.firsts < 5 ? ' · few shots' : ''}</span>
      </li>`;
    })
    .join('');
  return `<div class="card">
    <h2>First-round hits by distance ${tip('firstRound')}</h2>
    ${showEarlier ? '<p class="legend small"><span class="key-fill"></span> all days <span class="key-tick"></span> before your last 3 range days</p>' : ''}
    <ul class="meters">${rows}</ul>
    <p class="hint">Bands with fewer than 5 first-round shots are too few to read much into.</p>
  </div>`;
}

/** Where misses went: wind (left/right) vs elevation (high/low). */
function missCard(p) {
  const m = p.misses;
  if (!m.total) return '';
  const wind = m.left + m.right;
  const elev = m.high + m.low;
  const max = Math.max(1, wind, elev);
  const row = (name, n, parts) => `<li>
      <span class="m-name">${esc(name)}</span>
      <span class="m-bar"><span class="m-fill" style="width:${(n / max) * 100}%"></span></span>
      <span class="m-fig"><b>${n}</b></span>
      <span class="m-sub muted small">${esc(parts)}</span>
    </li>`;
  const list = [
    ['Left / right (wind)', wind, `${m.left} left · ${m.right} right`],
    ['High / low (elevation)', elev, `${m.high} high · ${m.low} low`],
  ].sort((a, b) => b[1] - a[1]);
  return `<div class="card">
    <h2>Where misses went</h2>
    ${m.marked ? `<ul class="meters">${list.map((r) => row(...r)).join('')}</ul>` : ''}
    <p class="hint">${m.marked} of ${m.total} misses marked. After a miss, tap High, Low, Left or Right under Hit / Miss. A miss can be both (high and left).</p>
  </div>`;
}

/** Tap or hover a day on the trend chart to read it. */
export function chartTip(target) {
  const r = target.closest('[data-tip]');
  const chart = target.closest('.chart');
  if (!r || !chart) return false;
  const tip = chart.querySelector('.chart-tip');
  if (tip) tip.textContent = r.dataset.tip;
  chart.querySelectorAll('.dot').forEach((d, i) => d.classList.toggle('on', String(i) === r.dataset.i));
  return true;
}
