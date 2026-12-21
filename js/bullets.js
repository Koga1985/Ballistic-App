// Built-in bullet library: published manufacturer figures, checked against
// the makers' listings and retailers that reproduce them (December 2026).
// It ships with the app, so it works offline.
//
// - BCs are the manufacturer's headline numbers (Hornady's are its
//   "200 yard" Doppler-measured values). Where only a G1 was confirmed,
//   g7 is null and the load uses G1.
// - Bullet length is not given: makers rarely publish it. Measure a bullet
//   with calipers; it is only used for spin drift and the stability check.
// - Factory velocities are the box numbers from the maker's test barrel
//   (24 in unless noted). Chronograph your own rifle.

const H = 'Hornady';
const B = 'Berger';
const S = 'Sierra';

// [maker, name, caliber, diameter (in), weight (gr), G1, G7 | null]
const RAW_BULLETS = [
  [H, 'ELD Match', '22 cal', 0.224, 88, 0.545, 0.274],
  [H, 'ELD Match', '6mm', 0.243, 108, 0.536, 0.27],
  [H, 'ELD Match', '6.5mm', 0.264, 123, 0.506, 0.255],
  [H, 'ELD Match', '6.5mm', 0.264, 140, 0.646, 0.326],
  [H, 'ELD Match', '6.5mm', 0.264, 147, 0.697, 0.351],
  [H, 'ELD Match', '7mm', 0.284, 180, 0.796, 0.401],
  [H, 'ELD Match', '30 cal', 0.308, 168, 0.523, 0.263],
  [H, 'ELD Match', '30 cal', 0.308, 178, 0.547, 0.275],
  [H, 'ELD Match', '30 cal', 0.308, 208, 0.69, null],
  [H, 'ELD Match', '30 cal', 0.308, 225, 0.777, 0.391],
  [H, 'ELD Match', '338', 0.338, 285, 0.829, 0.417],
  [H, 'ELD-X', '6mm', 0.243, 103, 0.512, 0.258],
  [H, 'ELD-X', '6.5mm', 0.264, 143, 0.625, 0.315],
  [H, 'ELD-X', '7mm', 0.284, 162, 0.631, null],
  [H, 'ELD-X', '30 cal', 0.308, 178, 0.552, 0.278],
  [H, 'ELD-X', '30 cal', 0.308, 200, 0.597, 0.301],
  [B, 'Hybrid Target', '6mm', 0.243, 105, 0.536, 0.275],
  [B, 'Long Range Hybrid Target', '6mm', 0.243, 109, 0.568, 0.292],
  [B, 'Hybrid Target', '6.5mm', 0.264, 140, 0.607, 0.311],
  [B, 'Long Range Hybrid Target', '6.5mm', 0.264, 144, 0.655, 0.336],
  [B, 'Hybrid Target', '7mm', 0.284, 180, 0.68, 0.349],
  [B, 'Juggernaut OTM Tactical', '30 cal', 0.308, 185, 0.552, 0.283],
  [B, 'Hybrid Target', '30 cal', 0.308, 215, 0.691, 0.354],
  [S, 'HPBT MatchKing', '30 cal', 0.308, 168, 0.462, null],
  [S, 'HPBT MatchKing', '30 cal', 0.308, 175, 0.505, 0.25],
];

export const BULLETS = RAW_BULLETS.map(([maker, name, caliber, diameter, weight, g1, g7]) => ({
  kind: 'bullet',
  maker,
  name,
  caliber,
  diameter,
  weight,
  g1,
  g7,
}));

const findBullet = (maker, name, diameter, weight) => {
  const b = BULLETS.find((x) => x.maker === maker && x.name === name && x.diameter === diameter && x.weight === weight);
  if (!b) throw new Error(`bullets.js: no ${maker} ${weight} gr ${name}`);
  return b;
};

// [maker, line, cartridge, bullet maker, bullet name, diameter, weight, muzzle velocity (fps)]
const RAW_FACTORY = [
  [H, 'Match', '6.5 Creedmoor', H, 'ELD Match', 0.264, 140, 2710],
  [H, 'Match', '6.5 Creedmoor', H, 'ELD Match', 0.264, 147, 2695],
  [H, 'Precision Hunter', '6.5 Creedmoor', H, 'ELD-X', 0.264, 143, 2700],
  [H, 'Match', '6.5 PRC', H, 'ELD Match', 0.264, 147, 2910],
  [H, 'Match', '7mm PRC', H, 'ELD Match', 0.284, 180, 2975],
  [H, 'Match', '308 Win', H, 'ELD Match', 0.308, 168, 2700],
  [H, 'Match', '300 PRC', H, 'ELD Match', 0.308, 225, 2810],
  ['Federal', 'Gold Medal (GM308M)', '308 Win', S, 'HPBT MatchKing', 0.308, 168, 2650],
  ['Federal', 'Gold Medal (GM308M2)', '308 Win', S, 'HPBT MatchKing', 0.308, 175, 2600],
];

export const FACTORY = RAW_FACTORY.map(([maker, line, cartridge, bMaker, bName, dia, wt, mv]) => ({
  kind: 'factory',
  maker,
  line,
  cartridge,
  bullet: findBullet(bMaker, bName, dia, wt),
  muzzleVelocity: mv,
}));

export function bulletLabel(b) {
  return `${b.maker} ${b.caliber} ${b.weight} gr ${b.name}`;
}

export function factoryLabel(f) {
  return `${f.maker} ${f.line} ${f.cartridge} ${f.bullet.weight} gr ${f.bullet.name}`;
}

/**
 * Search both lists. Every word must match somewhere ("6.5 147", "berger 30",
 * "308 175 gold"). Factory loads come first when the query names a cartridge.
 */
export function searchLibrary(query, limit = 25) {
  const words = String(query || '')
    .toLowerCase()
    .replace(/\bgr(ain)?s?\b/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [];
  const hay = (x) =>
    (x.kind === 'factory'
      ? `${factoryLabel(x)} ${x.bullet.caliber} ${x.bullet.diameter} ${x.cartridge.replace(/\s+/g, '')} factory ammo`
      : `${bulletLabel(x)} ${x.diameter} ${x.caliber.replace(/\s+/g, '')} bullet`
    ).toLowerCase();
  const matches = [...FACTORY, ...BULLETS].filter((x) => {
    const h = hay(x);
    return words.every((w) => h.includes(w));
  });
  return matches.slice(0, limit);
}

/** Load form fields to fill in from a library entry. */
export function loadFieldsFrom(entry) {
  const b = entry.kind === 'factory' ? entry.bullet : entry;
  const fields = {
    bullet: `${b.weight} gr ${b.maker} ${b.name}`,
    weight: b.weight,
    diameter: b.diameter,
    dragModel: b.g7 ? 'G7' : 'G1',
    bc: b.g7 || b.g1,
  };
  if (entry.kind === 'factory') {
    fields.name = `${entry.maker} ${entry.line} ${entry.cartridge}`;
    fields.muzzleVelocity = entry.muzzleVelocity;
  } else {
    fields.name = `${b.maker} ${b.name}`;
  }
  return fields;
}
