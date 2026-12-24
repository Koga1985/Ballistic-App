// Simplified reticles drawn from the shooter's side: the target stays in the
// middle and the reticle is moved by the hold, so the crosshair sits where
// you point it (right of the target for a right hold, above it for
// holdover). Formerly: simplified reticles with the hold marked: where to put the target in the
// scope. Drawn by style (plain hash marks, a "Christmas tree" of hold rows
// and wind dots, a BDC with its holdover marks, or a duplex), at the
// reticle's own MIL or MOA spacing. Not an exact copy of any maker's design.

/** BDC reference points below the center, in reticle units, nearest first. */
export function bdcPoints(bdc = {}) {
  const pts = [];
  const dot = Number(bdc.dot) > 0 ? Number(bdc.dot) : 0;
  const ring = Number(bdc.ring) > 0 ? Number(bdc.ring) : 0;
  if (dot) pts.push({ v: dot / 2, name: 'bottom of the center dot' });
  if (ring) pts.push({ v: ring / 2, name: 'bottom of the horseshoe' });
  parseMarks(bdc.marks).forEach((v, i) => pts.push({ v, name: `holdover mark ${i + 1}` }));
  return pts.sort((a, b) => a.v - b.v);
}

/** "2.4, 5.6 9.5" -> [2.4, 5.6, 9.5] (positive, ascending). */
export function parseMarks(text) {
  return String(text ?? '')
    .split(/[\s,;]+/)
    .map(Number)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
}

/**
 * Where to hold on a BDC, in words: elev is the hold in reticle units
 * (+ = aim higher, so the target sits below the center).
 */
export function bdcPhrase(bdc, elev) {
  const pts = bdcPoints(bdc);
  if (!pts.length) return '';
  const tol = Math.max(0.25, Math.abs(elev) * 0.06);
  if (elev < tol && elev > -tol) return 'Center on the target.';
  if (elev < 0) return `Hold ${Math.abs(elev).toFixed(1)} under the center (above the target): there are no marks above center.`;
  const near = pts.find((p) => Math.abs(p.v - elev) <= tol);
  if (near) return `Put the target on the ${near.name}.`;
  const below = pts.filter((p) => p.v < elev).pop();
  const above = pts.find((p) => p.v > elev);
  if (!above) return `Past the ${below.name} (${below.v}): hold ${(elev - below.v).toFixed(1)} lower than it.`;
  if (!below) return `Put the target between the center and the ${above.name}, ${Math.round((elev / above.v) * 100)}% of the way down.`;
  return `Put the target between the ${below.name} and the ${above.name}, ${Math.round(((elev - below.v) / (above.v - below.v)) * 100)}% of the way down.`;
}

/**
 * @param o.units   'MIL' | 'MOA' (reticle units)
 * @param o.elev    elevation correction to HOLD, reticle units (+ = aim higher)
 * @param o.wind    windage (and lead) correction to HOLD (+ = aim right)
 * @returns SVG markup
 */
export function reticleSvg({ units, elev, wind, style = 'hash', bdc = null }) {
  if (style === 'bdc') return bdcSvg({ units, elev, wind, bdc: bdc || {} });
  if (style === 'duplex') return duplexSvg({ units, elev, wind });
  const mil = units !== 'MOA';
  const minor = mil ? 0.5 : 1;
  const major = mil ? 1 : 2;
  const label = mil ? 2 : 10;
  // Aiming higher / right puts the target below / left of the center.
  const tx = -(wind || 0);
  const ty = -(elev || 0);
  const need = Math.max(Math.abs(tx), Math.abs(ty));
  const span = Math.max(mil ? 4 : 12, Math.ceil((need * 1.25 + (mil ? 0.6 : 2)) / major) * major);
  const size = 300;
  const c = size / 2;
  const k = (c - 12) / span; // px per unit
  const px = (u) => c + u * k;
  const py = (u) => c - u * k;
  const out = [];
  // Drawn past the edge: the picture moves the reticle by the hold.
  out.push(`<line x1="${px(-3 * span)}" y1="${c}" x2="${px(3 * span)}" y2="${c}" class="rt-line"/>`);
  out.push(`<line x1="${c}" y1="${py(3 * span)}" x2="${c}" y2="${py(-3 * span)}" class="rt-line"/>`);
  const steps = Math.round((2 * span) / minor);
  for (let i = -steps; i <= steps; i++) {
    if (i === 0) continue;
    const u = i * minor;
    const isMajor = Math.abs(u / major - Math.round(u / major)) < 1e-9;
    const len = isMajor ? 7 : 4;
    out.push(`<line x1="${px(u)}" y1="${c - len}" x2="${px(u)}" y2="${c + len}" class="rt-tick"/>`);
    out.push(`<line x1="${c - len}" y1="${py(u)}" x2="${c + len}" y2="${py(u)}" class="rt-tick"/>`);
    if (Math.abs(u / label - Math.round(u / label)) < 1e-9) {
      out.push(`<text x="${px(u)}" y="${c + 20}" class="rt-num">${Math.abs(u)}</text>`);
      // On a tree the rows below the center carry the numbers' place.
      if (!(style === 'tree' && u < 0)) out.push(`<text x="${c + 13}" y="${py(u) + 4}" class="rt-num" text-anchor="start">${Math.abs(u)}</text>`);
    }
  }
  if (style === 'tree') {
    // Hold rows below the center at each major mark, with wind dots that
    // widen with depth: a "Christmas tree".
    for (let r = 1; r * major <= 2 * span; r++) {
      const y = py(-r * major);
      const half = Math.min(2 * span, (r + 1) * major * 0.6);
      out.push(`<line x1="${px(-half)}" y1="${y}" x2="${px(half)}" y2="${y}" class="rt-tick rt-tree"/>`);
      for (let w = major; w <= half + 1e-9; w += major) {
        out.push(`<circle cx="${px(w)}" cy="${y}" r="1.6" class="rt-dot"/>`, `<circle cx="${px(-w)}" cy="${y}" r="1.6" class="rt-dot"/>`);
      }
    }
  }
  return frame({ size, parts: out, hx: px(tx), hy: py(ty), label: aimWords(units, wind, elev, mil ? 0.05 : 0.15) });
}

/**
 * A red dot (and ring, if it has one) with the hold marked: where to put the
 * target in the window. Sizes and holds in MOA.
 */
export function dotSvg({ dotMoa, ringMoa, elev, wind }) {
  const dot = Number(dotMoa) > 0 ? Number(dotMoa) : 2;
  const ring = Number(ringMoa) > 0 ? Number(ringMoa) : 0;
  const tx = -(wind || 0);
  const ty = -(elev || 0);
  const need = Math.max(Math.abs(tx), Math.abs(ty), ring / 2);
  const span = Math.max(8, need * 1.3 + 2);
  const size = 300;
  const c = size / 2;
  const k = (c - 12) / span;
  const out = [];
  if (ring) out.push(`<circle cx="${c}" cy="${c}" r="${(ring / 2) * k}" class="rd-ring"/>`);
  out.push(`<circle cx="${c}" cy="${c}" r="${Math.max(2.5, (dot / 2) * k)}" class="rd-dot"/>`);
  const label = aimWords('MOA', wind, elev, dot / 2).replace('Crosshair', 'Dot');
  return frame({
    size,
    parts: out,
    hx: c + tx * k,
    hy: c - ty * k,
    label,
    fixed: [`<text x="${c}" y="${size - 18}" class="rt-num">${Math.round(span)} MOA to the edge</text>`],
  });
}

let frameId = 0;

/**
 * The picture: `parts` is the reticle drawn around (c, c); (hx, hy) is
 * where the target sits on it. The reticle is moved so that point lands
 * on the target in the middle; `fixed` (the scope ring, notes) stays put.
 */
function frame({ size, parts, fixed = [], hx, hy, label }) {
  const c = size / 2;
  const id = `rt-clip-${++frameId}`;
  return `<svg viewBox="0 0 ${size} ${size}" class="reticle" role="img" aria-label="${label}">
    <defs><clipPath id="${id}"><circle cx="${c}" cy="${c}" r="${c - 3}"/></clipPath></defs>
    <g clip-path="url(#${id})"><g transform="translate(${c - hx} ${c - hy})">${parts.join('')}</g></g>
    <circle cx="${c}" cy="${c}" r="${c - 2}" class="rt-ring"/>
    <circle cx="${c}" cy="${c}" r="11" class="rt-target"/><circle cx="${c}" cy="${c}" r="5.5" class="rt-target"/><circle cx="${c}" cy="${c}" r="2.2" class="rt-target-dot"/>
    ${fixed.join('')}</svg>`;
}

/** The hold in words, matching the picture (wind/elev: + = aim right/high). */
export function aimWords(units, wind, elev, small) {
  const w = Number(wind) || 0;
  const e = Number(elev) || 0;
  if (Math.max(Math.abs(w), Math.abs(e)) < small) return 'Crosshair on the target';
  const bits = [];
  if (Math.abs(e) >= small) bits.push(`${Math.abs(e).toFixed(1)} ${units} ${e > 0 ? 'above' : 'below'}`);
  if (Math.abs(w) >= small) bits.push(`${Math.abs(w).toFixed(1)} ${units} ${w > 0 ? 'right of' : 'left of'}`);
  return `Crosshair ${bits.join(' and ')} the target`;
}

/** A BDC: center dot, horseshoe and holdover marks at their published (or entered) values. */
function bdcSvg({ units, elev, wind, bdc }) {
  const tx = -(wind || 0);
  const ty = -(elev || 0);
  const pts = bdcPoints(bdc);
  const deepest = pts.length ? pts[pts.length - 1].v : 0;
  const ring = Number(bdc.ring) > 0 ? Number(bdc.ring) : 0;
  const span = Math.max(units === 'MOA' ? 8 : 3, (Math.max(Math.abs(tx), Math.abs(ty), deepest, ring / 2) + (units === 'MOA' ? 2 : 0.6)) * 1.15);
  const size = 300;
  const c = size / 2;
  const k = (c - 12) / span;
  const out = [];
  // Thin crosshair outside the horseshoe (drawn past the edge: the picture
  // moves the reticle by the hold).
  const gap = Math.max(ring / 2 + (units === 'MOA' ? 1.5 : 0.4), units === 'MOA' ? 3 : 1) * k;
  out.push(
    `<line x1="${-size}" y1="${c}" x2="${c - gap}" y2="${c}" class="rt-line"/>`,
    `<line x1="${c + gap}" y1="${c}" x2="${2 * size}" y2="${c}" class="rt-line"/>`,
  );
  out.push(`<line x1="${c}" y1="${-size}" x2="${c}" y2="${c - gap}" class="rt-line"/>`);
  if (ring) {
    const r = (ring / 2) * k;
    const lower = bdc.arc === 'lower';
    // A lower semicircle, or a horseshoe open at the top.
    const a0 = lower ? 0 : -50;
    const a1 = lower ? 180 : 230;
    const pt = (a) => [c + r * Math.cos((a * Math.PI) / 180), c + r * Math.sin((a * Math.PI) / 180)];
    const [x0, y0] = pt(a0);
    const [x1, y1] = pt(a1);
    out.push(`<path d="M ${x0} ${y0} A ${r} ${r} 0 1 1 ${x1} ${y1}" class="rt-bdc-ring"/>`);
  }
  const dot = Number(bdc.dot) > 0 ? Number(bdc.dot) : units === 'MOA' ? 1 : 0.3;
  out.push(`<circle cx="${c}" cy="${c}" r="${Math.max(2, (dot / 2) * k)}" class="rt-bdc-dot"/>`);
  parseMarks(bdc.marks).forEach((v, i) => {
    const y = c + v * k;
    const half = Math.min(c - 20, (6 + i * 4) * (units === 'MOA' ? 1 : 0.3) * k);
    out.push(`<line x1="${c - half}" y1="${y}" x2="${c + half}" y2="${y}" class="rt-line"/>`);
    out.push(`<text x="${c + half + 6}" y="${y + 4}" class="rt-num" text-anchor="start">${i + 1}</text>`);
  });
  const below = deepest ? c + deepest * k + 10 : c + gap;
  out.push(`<line x1="${c}" y1="${below}" x2="${c}" y2="${2 * size}" class="rt-line"/>`);
  const fixed = parseMarks(bdc.marks).length ? [] : [`<text x="${c}" y="${size - 22}" class="rt-num">holdover marks: enter them on the rifle page</text>`];
  return frame({ size, parts: out, hx: c + tx * k, hy: c - ty * k, label: aimWords(units, wind, elev, dot / 2), fixed });
}

/** A duplex: heavy outer posts, thin center crosshair, no marks. */
function duplexSvg({ units, elev, wind }) {
  const tx = -(wind || 0);
  const ty = -(elev || 0);
  const span = Math.max(units === 'MOA' ? 12 : 4, (Math.max(Math.abs(tx), Math.abs(ty)) + (units === 'MOA' ? 2 : 0.6)) * 1.25);
  const size = 300;
  const c = size / 2;
  const k = (c - 12) / span;
  const post = c * 0.45;
  const out = [];
  out.push(
    `<line x1="${-size}" y1="${c}" x2="${2 * size}" y2="${c}" class="rt-line"/>`,
    `<line x1="${c}" y1="${-size}" x2="${c}" y2="${2 * size}" class="rt-line"/>`,
  );
  out.push(
    `<line x1="${-size}" y1="${c}" x2="${c - post}" y2="${c}" class="rt-post"/>`,
    `<line x1="${c + post}" y1="${c}" x2="${2 * size}" y2="${c}" class="rt-post"/>`,
    `<line x1="${c}" y1="${-size}" x2="${c}" y2="${c - post}" class="rt-post"/>`,
    `<line x1="${c}" y1="${c + post}" x2="${c}" y2="${2 * size}" class="rt-post"/>`,
  );
  return frame({
    size,
    parts: out,
    hx: c + tx * k,
    hy: c - ty * k,
    label: aimWords(units, wind, elev, units === 'MOA' ? 0.3 : 0.1),
    fixed: [`<text x="${c}" y="${size - 18}" class="rt-num">${Math.round(span)} ${units} to the edge</text>`],
  });
}

/** A BDC mark in a few characters, for card cells: "dot", "shoe", "#2", "#2–3", "#4+". */
export function bdcShort(bdc, elev) {
  const pts = bdcPoints(bdc);
  if (!pts.length) return '';
  const tol = Math.max(0.25, Math.abs(elev) * 0.06);
  const nm = (p) => (p.name.startsWith('holdover mark ') ? `#${p.name.slice(14)}` : p.name.includes('dot') ? 'dot' : 'shoe');
  if (Math.abs(elev) < tol) return 'center';
  if (elev < 0) return '↑ctr';
  const near = pts.find((p) => Math.abs(p.v - elev) <= tol);
  if (near) return nm(near);
  const below = pts.filter((p) => p.v < elev).pop();
  const above = pts.find((p) => p.v > elev);
  if (!above) return `${nm(below)}+`;
  if (!below) return `ctr–${nm(above)}`;
  const a = nm(below);
  const b = nm(above);
  return a.startsWith('#') && b.startsWith('#') ? `${a}–${b.slice(1)}` : `${a}–${b}`;
}

/** A BDC hold typed as a number ("6.9", "-1") or a mark ("shoe", "#2", "mark 2", "dot", "center"): reticle reading, or NaN. */
export function bdcParseHold(bdc, text) {
  const t = String(text ?? '')
    .trim()
    .toLowerCase();
  if (t === '') return NaN;
  const n = Number(t);
  if (Number.isFinite(n)) return n;
  if (/^(center|centre|ctr|crosshair)$/.test(t)) return 0;
  const pts = bdcPoints(bdc);
  if (/dot/.test(t)) return pts.find((p) => p.name.includes('dot'))?.v ?? NaN;
  if (/shoe|horse|circle|ring/.test(t)) return pts.find((p) => p.name.includes('horseshoe'))?.v ?? NaN;
  const m = t.match(/^(?:#|mark\s*|m)(\d+)$/);
  if (m) return pts.find((p) => p.name === `holdover mark ${m[1]}`)?.v ?? NaN;
  return NaN;
}
