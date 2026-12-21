// Load development: a ladder (powder charge) or seating-depth test is a
// set of rows, one per step, each with velocities and/or a group size.
// analyze() looks for the flattest stretch of velocity (a likely node) and
// the steps with the lowest SD and the smallest group.

/** Group size in MOA from inches at a distance in yards. */
export function groupMoa(inches, yd) {
  const i = Number(inches);
  const d = Number(yd);
  if (!(i > 0 && d > 0)) return null;
  return (Math.atan2(i, d * 36) * 180 * 60) / Math.PI;
}

export function analyze(test) {
  const rows = [...(test.rows || [])].filter((r) => Number.isFinite(Number(r.value))).sort((a, b) => Number(a.value) - Number(b.value));
  const withV = rows.filter((r) => Number(r.avg) > 0);
  const steps = [];
  for (let i = 1; i < withV.length; i++) {
    const a = withV[i - 1];
    const b = withV[i];
    const dv = Number(b.avg) - Number(a.avg);
    const dx = Number(b.value) - Number(a.value);
    steps.push({ fromId: a.id, toId: b.id, dv, perUnit: dx ? dv / dx : null });
  }

  // Flattest run of three steps in a row (two increments). Only call it a
  // node when it is clearly flatter than the test as a whole.
  let flat = null;
  if (withV.length >= 4) {
    const absSteps = steps.map((s) => Math.abs(s.dv)).sort((x, y) => x - y);
    const median = absSteps[Math.floor(absSteps.length / 2)];
    for (let i = 0; i + 2 < withV.length; i++) {
      const w = withV.slice(i, i + 3).map((r) => Number(r.avg));
      const spread = Math.max(...w) - Math.min(...w);
      if (!flat || spread < flat.spread) flat = { start: withV[i].id, middle: withV[i + 1].id, end: withV[i + 2].id, spread };
    }
    if (!(flat.spread < median)) flat = null; // nothing flatter than a single typical step over two steps
  }

  const bySd = rows.filter((r) => Number(r.n) >= 3 && Number.isFinite(Number(r.sd)));
  const bestSd = bySd.length ? bySd.reduce((a, b) => (Number(b.sd) < Number(a.sd) ? b : a)).id : null;
  const byGroup = rows.filter((r) => Number(r.groupIn) > 0);
  const bestGroup = byGroup.length ? byGroup.reduce((a, b) => (Number(b.groupIn) < Number(a.groupIn) ? b : a)).id : null;
  return { rows, steps, flat, bestSd, bestGroup };
}

/** Velocity-by-step chart as an SVG string, flat stretch shaded. */
export function chartSvg(test, a = analyze(test)) {
  const pts = a.rows.filter((r) => Number(r.avg) > 0);
  if (pts.length < 2) return '';
  const W = 320;
  const H = 150;
  const pad = { l: 44, r: 10, t: 10, b: 26 };
  const xs = pts.map((r) => Number(r.value));
  const ys = pts.map((r) => Number(r.avg));
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  let y0 = Math.min(...ys);
  let y1 = Math.max(...ys);
  if (y1 - y0 < 20) {
    const m = (y0 + y1) / 2;
    y0 = m - 10;
    y1 = m + 10;
  }
  const X = (v) => pad.l + ((v - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  let band = '';
  if (a.flat) {
    const s = pts.find((r) => r.id === a.flat.start);
    const e = pts.find((r) => r.id === a.flat.end);
    band = `<rect class="ld-flat" x="${X(Number(s.value)).toFixed(1)}" y="${pad.t}" width="${(X(Number(e.value)) - X(Number(s.value))).toFixed(1)}" height="${H - pad.t - pad.b}"/>`;
  }
  const line = pts.map((r) => `${X(Number(r.value)).toFixed(1)},${Y(Number(r.avg)).toFixed(1)}`).join(' ');
  const dots = pts.map((r) => `<circle class="ld-dot" cx="${X(Number(r.value)).toFixed(1)}" cy="${Y(Number(r.avg)).toFixed(1)}" r="3.5"/>`).join('');
  const xl = pts.map((r) => `<text class="ld-txt" x="${X(Number(r.value)).toFixed(1)}" y="${H - 8}" text-anchor="middle">${r.value}</text>`).join('');
  return `<svg class="ld-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Average velocity for each step">
    ${band}
    <text class="ld-txt" x="${pad.l - 4}" y="${Y(y1) + 4}" text-anchor="end">${Math.round(y1)}</text>
    <text class="ld-txt" x="${pad.l - 4}" y="${Y(y0)}" text-anchor="end">${Math.round(y0)}</text>
    <polyline class="ld-line" points="${line}"/>${dots}${xl}
  </svg>`;
}
