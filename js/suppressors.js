// Suppressor library: length, weight, caliber rating and mount from the
// makers' published specs (and retailer listings of them, cross-checked),
// so a setup fills in with one tap. Works offline.
//
// None of this changes a hold. Where a can moves your point of impact and
// how much velocity it adds depend on your rifle, so those are measured
// (a group at 100 yd, a chronograph string) and typed into the setup.
//
// maxBore is the largest bullet diameter (in) the can is built for, used
// to warn when the rifle's cartridge is too big for it. Length and weight
// are text because modular cans have two configurations. Where sources
// disagree, the maker's figure is used and the note says so.

const SRC = {
  omega36m: 'https://silencerco.com/shop/omega-36m/',
  hybrid46m: 'https://silencerco.com/shop/hybrid-46m/',
  harvester300: 'https://www.brownells.com/guns/suppressors-ae5a8d66/rifle-suppressors/harvester-suppressor-300-winchester-magnum-direct-thread',
  velosLbp: 'https://silencerco.com/wp-content/uploads/2024/04/ss-veloslbp-series-1.pdf',
  socom556: 'https://surefire.com/socom556-rc2',
  socom762: 'https://dealersupport.silencershop.com/en/articles/15002255-socom762-rc2',
  sandmanS: 'https://deadairsilencers.com/product/sandman-s/',
  sandmanL: 'https://deadairsilencers.com/product/sandman-l/',
  nomad30: 'https://deadairsilencers.com/silencers/nomad-30/',
  nomadTi: 'https://deadairsilencers.com/silencers/nomad-ti',
  ultra7: 'https://thunderbeastarms.com/products/ultra-7',
  ultra9: 'https://thunderbeastarms.com/products/ultra-9',
  flow556k: 'https://huxwrx.com/content/white-paper/FLOW-556k-White-Paper.pdf',
  flow762ti: 'https://huxwrx.com/flow-762-ti/',
  razor762: 'https://www.silencershop.com/rugged-suppressors-razor-7-62.html',
  razorTi: 'https://ruggedsuppressors.com/wp-content/uploads/2023/08/RazorTiProductSheet.pdf',
  surge762: 'https://silencershop.com/rugged-surge-762.html',
  banish30v2: 'https://www.silencercentral.com/products/banish-30-v2',
  hyperion: 'https://www.silencershop.com/cgs-hyperion.html',
  hyperionK: 'https://www.silencershop.com/cgs-hyperion-k.html',
  gemtechOne: 'https://www.silencershop.com/gemtech-one.html',
  a10warthog: 'https://www.silencershop.com/ab-suppressor-a10-warthog-556.html',
};

// [maker, model, max bullet diameter (in), caliber rating, length (in), weight (oz), mount, source, note]
const RAW = [
  [
    'SilencerCo',
    'Omega 36M',
    0.36,
    '9mm to .36 cal: 5.56 to .338 Lapua Mag, up to 350 Legend',
    '4.9–6.85',
    '9.8–12.5',
    'SilencerCo mounts (direct thread, ASR, brake)',
    SRC.omega36m,
    'Modular: short or long. Retailers measure it a little longer with the mount.',
  ],
  [
    'SilencerCo',
    'Hybrid 46M',
    0.458,
    '9mm to .458: 5.56 to .45-70, up to .338 Lapua Mag',
    '5.78–7.72',
    '12.2–14.9',
    'SilencerCo mounts (direct thread, ASR, brake)',
    SRC.hybrid46m,
    'Modular: short or long. Length and weight without the mount.',
  ],
  ['SilencerCo', 'Harvester 300', 0.308, '5.56 to .300 Win Mag', '8.8', '11.0', 'Direct thread', SRC.harvester300, 'Some retailers list 11.3 oz.'],
  ['SilencerCo', 'Velos LBP 556K', 0.224, '.223 Rem / 5.56 NATO', '4.76', '12.4', 'SilencerCo mounts', SRC.velosLbp],
  ['SilencerCo', 'Velos LBP 556', 0.224, '.223 Rem / 5.56 NATO', '5.98', '15.2', 'SilencerCo mounts', SRC.velosLbp],
  ['SilencerCo', 'Velos LBP 762', 0.308, '5.56 to .300 RUM', '6.4', '16.5', 'SilencerCo mounts', SRC.velosLbp],
  [
    'SureFire',
    'SOCOM556-RC2',
    0.224,
    '5.56 NATO',
    '6.4',
    '17',
    'SureFire Fast-Attach',
    SRC.socom556,
    'Adds about 3.8 in to the rifle, depending on the adapter.',
  ],
  ['SureFire', 'SOCOM762-RC2', 0.308, '7.62 NATO to .300 Win Mag', '8.4', '21', 'SureFire Fast-Attach', SRC.socom762, 'Some retailers list 19.5 oz.'],
  ['Dead Air', 'Sandman-S', 0.308, '.30 cal, up to .300 RUM', '6.8', '17.7', 'KeyMo', SRC.sandmanS],
  ['Dead Air', 'Sandman-L', 0.308, '.30 cal, up to .300 RUM', '8.9', '21.8', 'KeyMo', SRC.sandmanL],
  ['Dead Air', 'Nomad-30', 0.308, '.30 cal, up to .300 Win Mag', '6.5', '14.5', 'Direct thread 5/8x24 (HUB)', SRC.nomad30],
  [
    'Dead Air',
    'Nomad-Ti',
    0.308,
    '.30 cal, up to .300 Norma Mag',
    '6.5',
    '9.7',
    'Direct thread 5/8x24 (HUB)',
    SRC.nomadTi,
    '5.56 only from barrels 12.5 in or longer (slow fire).',
  ],
  [
    'Thunder Beast',
    'Ultra 7 (Gen2)',
    0.308,
    '.30 cal',
    '7.0',
    '8.0 (CB) / 9.8 (direct thread)',
    'CB brake or direct thread',
    SRC.ultra7,
    'Also made in 6.5 mm.',
  ],
  [
    'Thunder Beast',
    'Ultra 9 (Gen2)',
    0.308,
    '.30 cal, up to .300 Win Mag',
    '9.0',
    '10.0 (CB) / 11.8 (direct thread)',
    'CB brake or direct thread',
    SRC.ultra9,
    'Also made in 6.5 mm.',
  ],
  ['HUXWRX', 'FLOW 556k', 0.224, '5.56 (also 17 HMR, 5.7)', '5.5', '11.8–12.9', 'HUXWRX QD', SRC.flow556k],
  ['HUXWRX', 'FLOW 762 Ti', 0.308, '.30 cal', '6.7', '11.8', 'HUXWRX QD (brake included)', SRC.flow762ti, 'Adds about 6.1 in to the barrel.'],
  ['Rugged', 'Razor 762', 0.308, '7.62 to .300 RUM', '6.4', '15.3', 'Rugged mounts', SRC.razor762],
  ['Rugged', 'Razor 762 Ti', 0.308, '7.62 to .300 RUM', '6.4', '8.9', 'Rugged mounts', SRC.razorTi],
  ['Rugged', 'Surge 762', 0.308, '.30 cal', '7.5–9', '17.5–21.5', 'Rugged mounts', SRC.surge762, 'Modular: short or standard.'],
  [
    'Silencer Central',
    'Banish 30-V2',
    0.308,
    '.30 cal',
    '6.4–8.17',
    '9.5–12.4',
    'Direct thread 5/8x24 (included)',
    SRC.banish30v2,
    'Modular: short or full length.',
  ],
  ['CGS', 'Hyperion', 0.308, '.30 cal, up to .300 RUM', '9.5', '15.1', 'CGS mounts', SRC.hyperion],
  ['CGS', 'Hyperion K', 0.308, '.30 cal', '6.3', '10.2', 'CGS mounts (thread adapter)', SRC.hyperionK, 'Some listings give 6.4 in and 10.5 oz.'],
  [
    'Gemtech',
    'ONE',
    0.308,
    '.30 cal: .17 HMR to .300 Win Mag',
    '7.5',
    '16.3',
    'Gemtech QuickMount or direct thread',
    SRC.gemtechOne,
    '.300 Win Mag from barrels 24 in or longer; 5.56 from 7.5 in or longer. Some retailers list 7.75 in and 16.9 oz.',
  ],
  [
    'AB Suppressor',
    'A10 Warthog 5.56',
    0.224,
    '5.56 NATO',
    '5.5',
    '10.6',
    '1.375x24 QD (1/2x28 flush mount included)',
    SRC.a10warthog,
    'Barrels 10.5 in or longer. The flush mount adds about 0.2 in and 1.5 oz.',
  ],
];

export const SUPPRESSORS = RAW.map(([maker, model, maxBore, rating, lengthIn, weightOz, mount, source, note]) => ({
  key: `${maker} ${model}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  maker,
  model,
  maxBore,
  rating,
  lengthIn,
  weightOz,
  mount,
  source,
  note: note || '',
}));

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Library cans matching every word typed (maker, model or caliber). */
export function searchSuppressors(query, limit = 8) {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  return SUPPRESSORS.filter((c) => {
    const hay = norm(`${c.maker} ${c.model} ${c.rating}`).replace(/ /g, '');
    return words.every((w) => hay.includes(w));
  }).slice(0, limit);
}

export function suppressorByKey(key) {
  return SUPPRESSORS.find((c) => c.key === key) || null;
}

/** What a setup keeps about its can (a copy, so a later library change doesn't move it). */
export function suppressorFields(c) {
  return { key: c.key, name: `${c.maker} ${c.model}`, maxBore: c.maxBore, rating: c.rating, lengthIn: c.lengthIn, weightOz: c.weightOz, mount: c.mount };
}

/**
 * Null when the bullet fits the can, else a warning: a bullet wider than the
 * can's bore strikes the baffles. bulletDia is the rifle's cartridge
 * diameter (in), when known.
 */
export function suppressorMismatch(can, bulletDia) {
  const max = Number(can?.maxBore);
  const d = Number(bulletDia);
  if (!(max > 0) || !(d > 0) || d <= max + 0.002) return null;
  return `${can.name} is built for bullets up to .${String(Math.round(max * 1000)).padStart(3, '0')} in (${can.rating}). This rifle's bullets are .${String(Math.round(d * 1000)).padStart(3, '0')} in: they would hit the baffles. Don't shoot it with this can.`;
}
