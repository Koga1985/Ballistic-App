// A plain grid reticle (generic MIL or MOA hash marks, not any maker's
// design) with the hold marked: where to put the target in the scope.

/**
 * @param o.units   'MIL' | 'MOA' (reticle units)
 * @param o.elev    elevation correction to HOLD, reticle units (+ = aim higher)
 * @param o.wind    windage (and lead) correction to HOLD (+ = aim right)
 * @returns SVG markup
 */
export function reticleSvg({ units, elev, wind }) {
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
  out.push(`<circle cx="${c}" cy="${c}" r="${c - 2}" class="rt-ring"/>`);
  out.push(`<line x1="${px(-span)}" y1="${c}" x2="${px(span)}" y2="${c}" class="rt-line"/>`);
  out.push(`<line x1="${c}" y1="${py(span)}" x2="${c}" y2="${py(-span)}" class="rt-line"/>`);
  const steps = Math.round(span / minor);
  for (let i = -steps; i <= steps; i++) {
    if (i === 0) continue;
    const u = i * minor;
    const isMajor = Math.abs(u / major - Math.round(u / major)) < 1e-9;
    const len = isMajor ? 7 : 4;
    out.push(`<line x1="${px(u)}" y1="${c - len}" x2="${px(u)}" y2="${c + len}" class="rt-tick"/>`);
    out.push(`<line x1="${c - len}" y1="${py(u)}" x2="${c + len}" y2="${py(u)}" class="rt-tick"/>`);
    if (Math.abs(u / label - Math.round(u / label)) < 1e-9 && Math.abs(u) < span) {
      out.push(`<text x="${px(u)}" y="${c + 20}" class="rt-num">${Math.abs(u)}</text>`);
      out.push(`<text x="${c + 13}" y="${py(u) + 4}" class="rt-num" text-anchor="start">${Math.abs(u)}</text>`);
    }
  }
  const hx = px(tx);
  const hy = py(ty);
  const centered = need < (mil ? 0.05 : 0.15);
  out.push(`<circle cx="${hx}" cy="${hy}" r="9" class="rt-hold"/>`);
  out.push(`<circle cx="${hx}" cy="${hy}" r="2.5" class="rt-hold-dot"/>`);
  return `<svg viewBox="0 0 ${size} ${size}" class="reticle" role="img" aria-label="${
    centered
      ? 'Hold center'
      : `Put the target ${Math.abs(ty).toFixed(1)} ${units} ${ty < 0 ? 'below' : 'above'} and ${Math.abs(tx).toFixed(1)} ${units} ${tx < 0 ? 'left' : 'right'} of center`
  }">${out.join('')}</svg>`;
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
  const out = [`<circle cx="${c}" cy="${c}" r="${c - 2}" class="rt-ring"/>`];
  if (ring) out.push(`<circle cx="${c}" cy="${c}" r="${(ring / 2) * k}" class="rd-ring"/>`);
  out.push(`<circle cx="${c}" cy="${c}" r="${Math.max(2.5, (dot / 2) * k)}" class="rd-dot"/>`);
  out.push(`<text x="${c}" y="${size - 18}" class="rt-num">${Math.round(span)} MOA to the edge</text>`);
  const hx = c + tx * k;
  const hy = c - ty * k;
  out.push(`<circle cx="${hx}" cy="${hy}" r="9" class="rt-hold"/>`);
  out.push(`<circle cx="${hx}" cy="${hy}" r="2.5" class="rt-hold-dot"/>`);
  const centered = Math.max(Math.abs(tx), Math.abs(ty)) < dot / 2;
  return `<svg viewBox="0 0 ${size} ${size}" class="reticle" role="img" aria-label="${
    centered
      ? 'Dot on the target'
      : `Put the target ${Math.abs(ty).toFixed(1)} MOA ${ty < 0 ? 'below' : 'above'} and ${Math.abs(tx).toFixed(1)} MOA ${tx < 0 ? 'left' : 'right'} of the dot`
  }">${out.join('')}</svg>`;
}
