// Chronograph sessions: read a CSV / text export (Garmin Xero, LabRadar,
// MagnetoSpeed, or a pasted list), work out the statistics, and estimate
// how much the load's velocity changes with temperature.

/** Split one CSV line, honouring quotes ("2,701.3" stays one field). */
export function splitLine(line, delim) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else q = !q;
    } else if (c === delim && !q) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** "2,701.3" or "2701,3" (European) -> number, or NaN. */
export function toNumber(s) {
  let t = String(s ?? '')
    .trim()
    .replace(/\s/g, '');
  if (!t) return NaN;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else if (/^-?\d+,\d+$/.test(t)) t = t.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

const SPEED_HEADER = /speed|velocity|vel\b|v0|fps|m\/s/i;

/**
 * Read velocities out of a chronograph export or a pasted list.
 * @returns {{ velocities: number[], unit: 'fps'|'m/s'|null, source: string }}
 *   unit is null when the file does not say; the caller should ask.
 */
export function parseChrono(text) {
  const lines = String(text || '')
    .replace(/\r/g, '')
    .split('\n')
    .filter((l) => l.trim());
  if (!lines.length) return { velocities: [], unit: null, source: 'empty' };

  const delims = [',', ';', '\t'];
  const delim = delims.map((d) => [d, lines.filter((l) => l.includes(d)).length]).sort((a, b) => b[1] - a[1])[0];
  const d = delim[1] > 0 ? delim[0] : null;

  if (d) {
    const rows = lines.map((l) => splitLine(l, d));
    // A header row naming a speed column.
    for (let h = 0; h < rows.length; h++) {
      const col = rows[h].findIndex((c) => SPEED_HEADER.test(c) && !/avg|average|Δ|delta|spread|sd|ke|energy|power/i.test(c));
      if (col < 0) continue;
      const header = rows[h][col];
      const unit = /m\/s|mps/i.test(header) ? 'm/s' : /fps|ft\/s|feet/i.test(header) ? 'fps' : null;
      const velocities = [];
      for (const r of rows.slice(h + 1)) {
        // Data rows start with a shot number; summary rows ("AVERAGE SPEED") do not.
        const first = toNumber(r[0]);
        const v = toNumber(r[col]);
        if (Number.isFinite(v) && v > 0 && (Number.isFinite(first) || col === 0)) velocities.push(v);
      }
      if (velocities.length) return { velocities, unit, source: `column "${header}"` };
    }
  }

  // No usable header: every number in a plausible velocity range, one per line.
  const velocities = [];
  for (const l of lines) {
    const parts = d ? splitLine(l, d) : l.split(/\s+/);
    const nums = parts.map(toNumber).filter((n) => Number.isFinite(n) && n >= 150 && n <= 4500);
    if (nums.length) velocities.push(nums[nums.length === 1 ? 0 : nums.length - 1]);
  }
  return { velocities, unit: null, source: 'numbers' };
}

/** Guess the unit when the file does not say: rifle speeds in fps are > 1300. */
export function guessUnit(velocities) {
  if (!velocities.length) return 'fps';
  const avg = velocities.reduce((a, b) => a + b, 0) / velocities.length;
  return avg < 1300 ? 'm/s' : 'fps';
}

export function stats(velocitiesFps) {
  const v = velocitiesFps.filter(Number.isFinite);
  const n = v.length;
  if (!n) return null;
  const avg = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - avg) ** 2, 0) / (n - 1)) : 0;
  return { n, avg, sd, es: Math.max(...v) - Math.min(...v), min: Math.min(...v), max: Math.max(...v) };
}

/**
 * Temperature sensitivity from sessions at different temperatures:
 * least-squares slope of average velocity against temperature (fps per °F).
 * Needs two or more sessions spanning at least 15 °F.
 */
export function tempSensitivity(sessions) {
  const pts = sessions.filter((s) => Number.isFinite(s.tempF) && Number.isFinite(s.avg)).map((s) => [s.tempF, s.avg, s.n || 1]);
  if (pts.length < 2) return null;
  const temps = pts.map((p) => p[0]);
  if (Math.max(...temps) - Math.min(...temps) < 15) return null;
  // Weighted by shots per session.
  const W = pts.reduce((a, p) => a + p[2], 0);
  const mx = pts.reduce((a, p) => a + p[0] * p[2], 0) / W;
  const my = pts.reduce((a, p) => a + p[1] * p[2], 0) / W;
  const sxx = pts.reduce((a, p) => a + p[2] * (p[0] - mx) ** 2, 0);
  const sxy = pts.reduce((a, p) => a + p[2] * (p[0] - mx) * (p[1] - my), 0);
  return { fpsPerF: sxy / sxx, refTempF: mx, refFps: my, sessions: pts.length };
}
