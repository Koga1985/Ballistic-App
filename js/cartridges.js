// Cartridges: what a rifle's caliber text means (bullet diameter), and a
// rule-of-thumb velocity change per inch of barrel for estimating a factory
// load's speed in a shorter or longer barrel than the maker tested in.
//
// The fps-per-inch figures are typical values, not a measurement of any one
// rifle: they are only used until the load is chronographed or trued.

// [name, bullet diameter (in), fps per inch of barrel, pattern on the
//  rifle's caliber text (lowercase, spaces and dots removed)]
const TABLE = [
  ['22 LR', 0.223, 0, /22lr|22longrifle/],
  ['17 HMR', 0.172, 0, /17hmr/],
  ['10mm Auto', 0.4, 0, /10mm/],
  ['22 ARC', 0.224, 25, /22arc/],
  ['338 ARC', 0.338, 20, /338arc/],
  ['7.62x39', 0.31, 20, /762x39/],
  ['6.8 SPC', 0.277, 25, /68(mm)?(rem)?spc/],
  ['400 Legend', 0.4, 20, /400leg/],
  ['458 SOCOM', 0.458, 20, /458soc/],
  ['8.6 Blackout', 0.338, 20, /86(mm)?(blk|blackout)/],
  ['5.56 NATO', 0.224, 30, /556|5\.?56x45|223rem|^223$|^\.?223(wylde)?$|223wylde/],
  ['224 Valkyrie', 0.224, 30, /224valk/],
  ['22-250', 0.224, 30, /22-?250/],
  ['22 Creedmoor', 0.224, 30, /22creed/],
  ['6mm ARC', 0.243, 25, /6mmarc|6arc/],
  ['6mm Creedmoor', 0.243, 25, /6mmcreed|6creed/],
  ['243 Win', 0.243, 25, /243/],
  ['25-06', 0.257, 25, /25-?06/],
  ['6.5 Grendel', 0.264, 25, /grendel/],
  ['6.5 Creedmoor', 0.264, 25, /65c(reed|m)|65mmcreed|6\.5c/],
  ['6.5 PRC', 0.264, 30, /65prc/],
  ['270 Win', 0.277, 25, /270/],
  ['6.8 Western', 0.277, 30, /68west/],
  ['7mm-08', 0.284, 25, /7mm-?08/],
  ['7mm PRC', 0.284, 30, /7mmprc/],
  ['7mm Rem Mag', 0.284, 30, /7mm(rem|remington)?mag|7rm/],
  ['28 Nosler', 0.284, 30, /28nos/],
  ['300 Blackout', 0.308, 20, /300(aac)?(blk|blackout)|300bo|762x35/],
  ['300 PRC', 0.308, 30, /300prc/],
  ['300 Win Mag', 0.308, 30, /300(win)?mag|300wm/],
  ['300 WSM', 0.308, 30, /300wsm|300winshort/],
  ['300 Norma', 0.308, 30, /300norma/],
  ['30-06', 0.308, 25, /30-?06|3006/],
  ['308 Win', 0.308, 25, /308|762x51|7\.62x51/],
  ['338 Lapua', 0.338, 30, /338(lapua|lm)/],
  ['338 Win Mag', 0.338, 30, /338(win)?mag/],
  ['350 Legend', 0.357, 20, /350leg|350$/],
  ['450 Bushmaster', 0.452, 20, /450bush/],
];

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\s.]/g, '')
    .replace(/["']/g, '');

/** The cartridge a rifle's caliber text names, or null: { name, diameter, fpsPerInch }. */
export function cartridgeFor(text) {
  const t = norm(text);
  if (!t) return null;
  // Patterns above were written with the dot kept in a few places; try both.
  const raw = String(text || '')
    .toLowerCase()
    .replace(/\s/g, '');
  const hit = TABLE.find(([, , , re]) => re.test(t) || re.test(raw));
  return hit ? { name: hit[0], diameter: hit[1], fpsPerInch: hit[2] } : null;
}

/** 5.56 NATO and 223 Rem share one library shortcut; so do others with aliases. */
export function sameCartridge(rifleCartridge, libraryCartridge) {
  if (!rifleCartridge || !libraryCartridge) return false;
  const a = rifleCartridge.name;
  const b = libraryCartridge;
  if (a === b) return true;
  return a === '5.56 NATO' && b === '223 Rem';
}

/**
 * The bullet doesn't fit the rifle: the load's diameter differs from the
 * caliber's. Returns { cartridge, want, have } or null (fine, or unknown).
 */
export function diameterMismatch(gun, load) {
  const c = cartridgeFor(gun?.caliber);
  const have = Number(load?.diameter);
  if (!c || !(have > 0)) return null;
  return Math.abs(have - c.diameter) > 0.004 ? { cartridge: c.name, want: c.diameter, have } : null;
}

/**
 * Box velocity adjusted for the rifle's barrel. Returns { mv, perInch, inches }
 * or null when there's nothing to estimate (subsonic, unknown barrel, same
 * length within half an inch, or unknown cartridge).
 */
export function estimateMv({ boxMv, boxBarrelIn, gunBarrelIn, caliber, subsonic, perInchOverride }) {
  const box = Number(boxMv);
  const tested = Number(boxBarrelIn);
  const mine = Number(gunBarrelIn);
  if (subsonic || !(box > 0) || !(tested > 0) || !(mine > 4) || Math.abs(tested - mine) < 0.5) return null;
  const c = cartridgeFor(caliber);
  const learned = Number(perInchOverride) > 0;
  // Rimfire and pistol cartridges (fpsPerInch 0) gain speed with barrel
  // length by no set amount: a 10mm box number is from a 5 in pistol barrel.
  if (c && c.fpsPerInch === 0 && !learned) return null;
  const perInch = learned ? Math.round(Number(perInchOverride)) : c ? c.fpsPerInch : 25;
  const inches = mine - tested;
  return { mv: Math.round(box + perInch * inches), perInch, inches, guessed: !c && !learned, learned };
}

/**
 * What this rifle's chronograph says about its barrel: for each factory load
 * with a measured velocity (chronograph or "measured") and a stated test
 * barrel at least 2 in from the rifle's, the fps lost per inch. Returns
 * { perInch, n, loads: [{ name, perInch }] } (average of the plausible ones,
 * 5-60 fps/in) or null. Supersonic loads only.
 */
export function learnedLoss(gun) {
  const mine = Number(gun?.barrelLength);
  if (!(mine > 4)) return null;
  const loads = [];
  for (const l of gun.loads || []) {
    const box = Number(l.boxVelocity);
    const tested = Number(l.boxBarrelIn);
    const mv = Number(l.muzzleVelocity);
    if (!['chrono', 'measured'].includes(l.mvSource) || !(box > 1200) || !(tested > 0) || !(mv > 0)) continue;
    const inches = tested - mine;
    if (Math.abs(inches) < 2) continue;
    const perInch = (box - mv) / inches;
    if (perInch >= 5 && perInch <= 60) loads.push({ name: l.name, id: l.id, perInch });
  }
  if (!loads.length) return null;
  return { perInch: loads.reduce((a, x) => a + x.perInch, 0) / loads.length, n: loads.length, loads };
}

const UNCONFIRMED = new Set(['box', 'estimate']);

/**
 * Is the load's muzzle velocity still the box number (or an estimate from
 * it)? Loads saved before this was tracked (no mvSource) count as
 * unconfirmed until they have a chronograph session or a truing change, or
 * are marked as measured (mvSource 'measured').
 */
export function mvUnconfirmed(load) {
  if (!load) return false;
  if (load.mvSource) return UNCONFIRMED.has(load.mvSource);
  return !(load.chrono || []).length && !(load.truing || []).length;
}

/**
 * A range card span that suits the load: subsonic loads 25-300 yd in 25s,
 * otherwise out to where the bullet slows to about 1,100 fps (rounded down,
 * 300-1500 yd). `transonicYd` is that distance, or null if past 1500.
 */
export function defaultCardRange(subsonic, transonicYd, cartridge) {
  if (cartridge === '22 LR' || cartridge === '10mm Auto') return { from: 25, to: 200, step: 25 };
  if (cartridge === '17 HMR') return { from: 25, to: 300, step: 25 };
  if (subsonic) return { from: 25, to: 300, step: 25 };
  const far = transonicYd === null || transonicYd === undefined ? 1500 : Math.max(300, Math.min(1500, Math.floor(transonicYd / 100) * 100));
  if (far <= 400) return { from: 25, to: far, step: 25 };
  if (far <= 800) return { from: 50, to: far, step: 50 };
  return { from: 100, to: far, step: 100 };
}
