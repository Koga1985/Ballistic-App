// Built-in bullet library: published manufacturer figures, checked against
// the makers' listings and retailers that reproduce them (December 2026).
// It ships with the app, so it works offline.
//
// - BCs are the manufacturer's headline numbers (Hornady's are its
//   "200 yard" Doppler-measured values). Where only a G1 was confirmed,
//   g7 is null and the load uses G1.
// - Factory velocities are the box numbers from the maker's test barrel
//   (24 in unless noted; 300 Blackout makers often don't say). Chronograph
//   your own rifle: a 16 in barrel is often 100-200 fps slower.
// - Hornady's 75 gr BTHP and 178 gr BTHP (loaded ammo) and the Federal
//   loaded-only bullets have only a published G1 BC.
// - Loads added December 2026 from the user's own boxes: the maker's site
//   could not be read directly, so the figures are the maker's numbers as
//   quoted by retailers and checked against each other. Two have a weak
//   spot: Browning's 350 Legend FMJ BC (0.130) does not say G1 or G7, and
//   Winchester M193 listings give G1 0.246 or 0.267 (0.246 is used, the same
//   as Federal's XM193). Chronograph them and true the BC if it matters.
// - Sierra publishes a G1 BC for each speed band ([BC, from fps] below,
//   fastest first; the last band runs down to 0). Those bullets load as G1
//   with the bands, which tracks the bullet better far out than one BC.

const H = 'Hornady';
const B = 'Berger';
const S = 'Sierra';
const F = 'Federal';

// [maker, name, caliber, diameter (in), weight (gr), G1, G7 | null]
const RAW_BULLETS = [
  [H, 'V-MAX', '22 cal', 0.224, 55, 0.255, null],
  [H, 'ELD Match', '22 cal', 0.224, 73, 0.398, 0.2],
  [H, 'BTHP Match', '22 cal', 0.224, 75, 0.395, null],
  [H, 'ELD Match', '22 cal', 0.224, 88, 0.545, 0.274],
  [H, 'InterLock SP', '6.5mm', 0.264, 129, 0.445, null],
  [S, 'HP Varminter', '30 cal', 0.308, 115, 0.267, null],
  [
    S,
    'HPBT GameKing',
    '30 cal',
    0.308,
    165,
    0.363,
    null,
    [
      [0.363, 2600],
      [0.355, 1800],
      [0.363, 0],
    ],
  ],
  [
    S,
    'HPBT MatchKing',
    '22 cal',
    0.224,
    69,
    0.301,
    null,
    [
      [0.301, 2800],
      [0.305, 2200],
      [0.317, 0],
    ],
  ],
  [
    S,
    'HPBT MatchKing',
    '22 cal',
    0.224,
    77,
    0.372,
    0.188,
    [
      [0.372, 3000],
      [0.362, 1700],
      [0.343, 0],
    ],
  ],
  [H, 'BTHP Match', '6mm', 0.243, 105, 0.53, null],
  [H, 'ELD Match', '6mm', 0.243, 108, 0.536, 0.27],
  [H, 'ELD Match', '6.5mm', 0.264, 123, 0.506, 0.255],
  [H, 'ELD Match', '6.5mm', 0.264, 140, 0.646, 0.326],
  [
    S,
    'HPBT MatchKing',
    '6.5mm',
    0.264,
    140,
    0.535,
    0.261,
    [
      [0.535, 2800],
      [0.526, 2000],
      [0.521, 0],
    ],
  ],
  [B, 'AR Hybrid OTM Tactical', '6.5mm', 0.264, 130, 0.56, 0.287],
  [H, 'ELD Match', '6.5mm', 0.264, 147, 0.697, 0.351],
  [H, 'ELD Match', '7mm', 0.284, 180, 0.796, 0.401],
  [H, 'V-MAX', '30 cal', 0.308, 110, 0.29, null],
  ['Barnes', 'TAC-TX FB', '30 cal', 0.308, 110, 0.289, null],
  [H, 'Sub-X', '30 cal', 0.308, 190, 0.437, null],
  [H, 'BTHP Match', '30 cal', 0.308, 178, 0.53, null],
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
  [
    S,
    'HPBT MatchKing',
    '30 cal',
    0.308,
    168,
    0.462,
    null,
    [
      [0.462, 2600],
      [0.447, 2100],
      [0.424, 1600],
      [0.405, 0],
    ],
  ],
  [
    S,
    'HPBT MatchKing',
    '30 cal',
    0.308,
    175,
    0.505,
    0.25,
    [
      [0.505, 2800],
      [0.496, 1800],
      [0.485, 0],
    ],
  ],
];

// Bullets sold only loaded in the maker's ammunition, not as components.
// They are not listed as bullets, only through their factory loads.
const RAW_LOADED_ONLY = [
  [F, 'FMJ BT (XM193)', '22 cal', 0.224, 55, 0.246, null],
  [F, 'FMJ penetrator (XM855)', '22 cal', 0.224, 62, 0.349, null],
  [F, 'FMJ BT', '30 cal', 0.308, 150, 0.408, null],
  [F, 'FMJ BT (300 BLK)', '30 cal', 0.308, 150, 0.406, null],
  [F, 'OTM subsonic', '30 cal', 0.308, 220, 0.65, null],
  ['Sellier & Bellot', 'HPBT', '30 cal', 0.308, 168, 0.458, 0.231],
  ['Magtech', 'FMJ subsonic', '30 cal', 0.308, 200, 0.56, null],
  ['Winchester', 'FMJ (M193)', '22 cal', 0.224, 55, 0.246, null],
  ['Winchester', 'Open Tip subsonic', '35 cal', 0.357, 255, 0.325, null],
  ['Browning', 'FMJ', '35 cal', 0.357, 124, 0.13, null],
];

const toBullet = ([maker, name, caliber, diameter, weight, g1, g7, bands]) => ({
  kind: 'bullet',
  maker,
  name,
  caliber,
  diameter,
  weight,
  g1,
  g7,
  ...(bands ? { g1Bands: bands.map(([bc, minFps]) => ({ bc, minFps })) } : {}),
});
const LOADED_ONLY = RAW_LOADED_ONLY.map(toBullet);

export const BULLETS = RAW_BULLETS.map(toBullet);

const findBullet = (maker, name, diameter, weight) => {
  const b = [...BULLETS, ...LOADED_ONLY].find((x) => x.maker === maker && x.name === name && x.diameter === diameter && x.weight === weight);
  if (!b) throw new Error(`bullets.js: no ${maker} ${weight} gr ${name}`);
  return b;
};

// [maker, line, cartridge, bullet maker, bullet name, diameter, weight,
//  muzzle velocity (fps), test barrel (in) when not 24 or not published]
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
  [H, 'Match', '308 Win', H, 'BTHP Match', 0.308, 178, 2600],
  [H, 'Precision Hunter', '308 Win', H, 'ELD-X', 0.308, 178, 2600],
  [F, 'American Eagle (AE308D)', '308 Win', F, 'FMJ BT', 0.308, 150, 2820],
  [F, 'American Eagle (XM193)', '5.56 NATO', F, 'FMJ BT (XM193)', 0.224, 55, 3165],
  [F, 'American Eagle (XM855)', '5.56 NATO', F, 'FMJ penetrator (XM855)', 0.224, 62, 3020],
  [H, 'Superformance Match', '5.56 NATO', H, 'BTHP Match', 0.224, 75, 2910, 20],
  [H, 'Match', '223 Rem', H, 'ELD Match', 0.224, 73, 2790],
  [H, 'Varmint Express', '223 Rem', H, 'V-MAX', 0.224, 55, 3240],
  [F, 'Gold Medal (GM223M)', '223 Rem', S, 'HPBT MatchKing', 0.224, 69, 2950],
  [F, 'Gold Medal (GM223M3)', '223 Rem', S, 'HPBT MatchKing', 0.224, 77, 2720],
  [H, 'BLACK', '300 Blackout', H, 'V-MAX', 0.308, 110, 2375, 0],
  ['Barnes', 'VOR-TX', '300 Blackout', 'Barnes', 'TAC-TX FB', 0.308, 110, 2350, 16],
  [F, 'American Eagle (AE300BLK1)', '300 Blackout', F, 'FMJ BT (300 BLK)', 0.308, 150, 1900, 0],
  [H, 'Subsonic', '300 Blackout', H, 'Sub-X', 0.308, 190, 1050, 0],
  [F, 'American Eagle Suppressor (AE300BLKSUP2)', '300 Blackout', F, 'OTM subsonic', 0.308, 220, 1000, 0],
  [H, 'Match', '6mm ARC', H, 'ELD Match', 0.243, 108, 2750],
  [H, 'BLACK', '6mm ARC', H, 'BTHP Match', 0.243, 105, 2750],
  [H, 'Precision Hunter', '6mm ARC', H, 'ELD-X', 0.243, 103, 2800],
  [F, 'Gold Medal (GM65CRD1)', '6.5 Creedmoor', S, 'HPBT MatchKing', 0.264, 140, 2675],
  [F, 'Gold Medal Berger (GM65CRDBH130)', '6.5 Creedmoor', B, 'AR Hybrid OTM Tactical', 0.264, 130, 2875],
  [H, 'American Whitetail (81489)', '6.5 Creedmoor', H, 'InterLock SP', 0.264, 129, 2820],
  ['Sellier & Bellot', 'Match (SB308G)', '308 Win', 'Sellier & Bellot', 'HPBT', 0.308, 168, 2628, 23.5],
  ['SIG Sauer', 'Marksman Hunter (E308GK165)', '308 Win', S, 'HPBT GameKing', 0.308, 165, 2700],
  ['Winchester', 'USA M193 (WM193K)', '5.56 NATO', 'Winchester', 'FMJ (M193)', 0.224, 55, 3180, 0],
  [S, 'Outdoor Master / Sports Master (A2116-33, A2116-34)', '300 Blackout', S, 'HP Varminter', 0.308, 115, 2290, 0],
  ['Magtech', 'Tactical Subsonic (300BLKSUBA)', '300 Blackout', 'Magtech', 'FMJ subsonic', 0.308, 200, 1050, 16],
  ['Winchester', 'Super Suppressed (SUP350)', '350 Legend', 'Winchester', 'Open Tip subsonic', 0.357, 255, 1060, 0],
  ['Browning', 'Training & Practice (B192803501)', '350 Legend', 'Browning', 'FMJ', 0.357, 124, 2500, 0],
];

// More factory loads (December 2026), with the bullet given inline because
// these bullets are only sold loaded. Figures are each maker's published box
// numbers: Federal, CCI, Winchester, Hornady, SIG Sauer, Barnes and Underwood
// product pages (BCs are G1 unless a G7 is given). Where the maker's test
// barrel could not be confirmed it is 0 (not published), so the app won't
// estimate a barrel-length change from it.
// - Rimfire (22 LR, 17 HMR): makers don't state the test barrel. BCs are
//   small and rimfire velocity varies a lot from rifle to rifle and lot to
//   lot, so chronograph before trusting holds past 100 yd (22 LR) or 200 yd
//   (17 HMR).
// - 10mm: velocities are from a 5 in pistol barrel; a carbine is faster.
// [maker, line, cartridge, bullet name, diameter, weight, mv, G1, G7 | null,
//  test barrel (in; 24 when left out, 0 = not published)]
const RAW_FACTORY_INLINE = [
  // 22 LR
  ['CCI', 'Mini-Mag (30)', '22 LR', 'copper-plated RN', 0.223, 40, 1235, 0.13, null, 0],
  ['CCI', 'Stinger (50)', '22 LR', 'copper-plated HP', 0.223, 32, 1640, 0.084, null, 0],
  ['CCI', 'Velocitor (47)', '22 LR', 'copper-plated HP', 0.223, 40, 1435, 0.125, null, 0],
  ['CCI', 'AR Tactical (956)', '22 LR', 'copper-plated RN', 0.223, 40, 1200, 0.12, null, 0],
  ['CCI', 'Blazer (21)', '22 LR', 'lead RN', 0.223, 40, 1235, 0.133, null, 0],
  ['CCI', 'Blazer (10026)', '22 LR', 'lead RN', 0.223, 38, 1235, 0.128, null, 0],
  ['CCI', 'Sub-Sonic HP (56)', '22 LR', 'lead HP', 0.223, 40, 1050, 0.12, null, 0],
  ['CCI', 'Quiet-22 (960)', '22 LR', 'lead RN', 0.223, 40, 710, 0.12, null, 0],
  [F, 'American Eagle (AE22)', '22 LR', 'copper-plated HP', 0.223, 38, 1260, 0.131, null, 0],
  [F, 'Champion Training (745)', '22 LR', 'copper-plated HP', 0.223, 36, 1260, 0.125, null, 0],
  [F, 'Champion Training (AM22)', '22 LR', 'lead RN', 0.223, 40, 1200, 0.138, null, 0],
  [F, 'Personal Defense Punch (PD22L1)', '22 LR', 'Punch', 0.223, 29, 1080, 0.084, null, 0],
  // 17 HMR
  [H, 'Varmint Express (83170)', '17 HMR', 'V-MAX', 0.172, 17, 2550, 0.125, null, 0],
  [H, 'Varmint Express (83171)', '17 HMR', 'NTX', 0.172, 15.5, 2525, 0.115, null, 0],
  ['CCI', 'A17 Varmint Tip (949CC)', '17 HMR', 'Varmint Tip', 0.172, 17, 2650, 0.128, null, 0],
  // 10mm Auto (5 in pistol barrel)
  [H, 'Custom (9126)', '10mm Auto', 'XTP', 0.4, 180, 1275, 0.164, null, 5],
  [H, 'Critical Duty', '10mm Auto', 'FlexLock', 0.4, 175, 1160, 0.16, null, 5],
  ['SIG Sauer', 'Elite V-Crown', '10mm Auto', 'V-Crown JHP', 0.4, 200, 1050, 0.15, null, 5],
  // 5.56 NATO / 223 Rem
  [F, 'Power-Shok (223A)', '223 Rem', 'soft point', 0.224, 55, 3240, 0.222, null],
  [F, 'American Eagle (AE223)', '223 Rem', 'FMJ', 0.224, 55, 3240, 0.269, null],
  [F, 'American Eagle Varmint (AE223G)', '223 Rem', 'JHP', 0.224, 50, 3325, 0.204, null],
  [F, 'American Eagle (AE223N)', '223 Rem', 'FMJ BT', 0.224, 62, 3020, 0.307, null],
  [F, 'American Eagle (AE223T75)', '223 Rem', 'TMJ', 0.224, 75, 2775, 0.4, null],
  // 300 Blackout
  [F, 'Power-Shok (300BLKB)', '300 Blackout', 'soft point', 0.308, 150, 1900, 0.33, null, 0],
  [F, 'Power-Shok Copper (300BLK120LFA)', '300 Blackout', 'copper HP', 0.308, 120, 2100, 0.251, null, 0],
  [F, 'Subsonic (F300BMSR3)', '300 Blackout', 'Fusion Tipped subsonic', 0.308, 190, 1000, 0.494, null, 0],
  // 22 ARC
  [H, 'Match', '22 ARC', 'ELD Match', 0.224, 88, 2820, 0.545, 0.274],
  [H, 'BLACK', '22 ARC', 'ELD Match', 0.224, 75, 3075, 0.467, null],
  [H, 'V-Match', '22 ARC', 'ELD-VT', 0.224, 62, 3300, 0.395, 0.199],
  [F, 'American Eagle (AE22ARC1)', '22 ARC', 'TMJ', 0.224, 75, 2975, 0.4, null, 0],
  [F, 'Fusion (F22ARCFS3)', '22 ARC', 'Fusion SP', 0.224, 90, 2700, 0.424, null, 0],
  // 338 ARC (16 in)
  [H, 'BLACK (82271)', '338 ARC', 'HP Match', 0.338, 175, 2075, 0.385, null, 16],
  [H, 'Subsonic (82272)', '338 ARC', 'Sub-X', 0.338, 307, 1050, 0.375, null, 16],
  // 6mm ARC
  [F, 'American Eagle (AE6ARC1)', '6mm ARC', 'TMJ', 0.243, 110, 2550, 0.44, null, 0],
  [F, 'Gold Medal Berger (GM6ARCBT1)', '6mm ARC', 'Berger BT Target', 0.243, 108, 2650, 0.522, 0.268, 0],
  // 7.62x39
  [H, 'BLACK (80784)', '7.62x39', 'SST', 0.31, 123, 2350, 0.295, null, 20],
  [F, 'American Eagle (A76239A)', '7.62x39', 'FMJ', 0.31, 124, 2350, 0.298, null, 0],
  [F, 'Power-Shok (76239B)', '7.62x39', 'soft point', 0.31, 123, 2350, 0.274, null, 0],
  [F, 'Fusion (F76239FS1)', '7.62x39', 'Fusion SP', 0.31, 123, 2350, 0.297, null, 0],
  // 224 Valkyrie
  [F, 'Gold Medal (GM224VLK1)', '224 Valkyrie', 'Sierra MatchKing', 0.224, 90, 2700, 0.563, null],
  [F, 'Gold Medal Berger (GM224VLKBH2)', '224 Valkyrie', 'Berger BT Target', 0.224, 80.5, 2925, 0.441, null],
  [F, 'American Eagle (AE224VLK1)', '224 Valkyrie', 'FMJ', 0.224, 75, 3000, 0.4, null],
  [F, 'Varmint & Predator (V224VLKVM60)', '224 Valkyrie', 'V-MAX', 0.224, 60, 3300, 0.265, null],
  [F, 'Nosler Ballistic Tip (P224VLKBT1)', '224 Valkyrie', 'Nosler Ballistic Tip', 0.224, 60, 3300, 0.27, null],
  // 6.5 Grendel
  [H, 'BLACK (81528)', '6.5 Grendel', 'ELD Match', 0.264, 123, 2580, 0.506, 0.255],
  [H, 'V-Match', '6.5 Grendel', 'ELD-VT', 0.264, 100, 2730, 0.448, 0.226],
  [F, 'American Eagle (AE65GDL1)', '6.5 Grendel', 'OTM', 0.264, 120, 2610, 0.421, null, 0],
  [F, 'Fusion MSR (F65GDLMSR1)', '6.5 Grendel', 'Fusion SP', 0.264, 120, 2600, 0.34, null, 0],
  // 6.8 SPC
  [H, 'Custom (8347)', '6.8 SPC', 'SST', 0.277, 120, 2460, 0.4, null, 0],
  [F, 'Fusion MSR (F68MSR1)', '6.8 SPC', 'Fusion SP', 0.277, 115, 2470, 0.378, null, 0],
  // 350 Legend
  [F, 'Power-Shok (350LA)', '350 Legend', 'soft point', 0.357, 180, 2100, 0.245, null, 0],
  ['Winchester', 'Deer Season XP', '350 Legend', 'Extreme Point', 0.357, 150, 2325, 0.223, null, 0],
  ['Winchester', 'Defender', '350 Legend', 'Bonded JHP', 0.357, 160, 2170, 0.202, null, 0],
  // 400 Legend
  ['Winchester', 'Deer Season XP (X400DS)', '400 Legend', 'Extreme Point', 0.4, 190, 2400, 0.198, null, 0],
  ['Winchester', 'Power-Point (X4001)', '400 Legend', 'Power-Point', 0.4, 215, 2250, 0.206, null, 0],
  ['Winchester', 'Super Suppressed', '400 Legend', 'Open Tip subsonic', 0.4, 300, 1060, 0.318, null, 0],
  // 450 Bushmaster
  [F, 'Power-Shok (450BMB)', '450 Bushmaster', 'soft point', 0.452, 300, 1900, 0.225, null, 0],
  [F, 'Fusion (F450BMFS1)', '450 Bushmaster', 'Fusion SP', 0.452, 260, 2200, 0.18, null, 0],
  [F, 'American Eagle (AE450BM)', '450 Bushmaster', 'FMJ', 0.452, 260, 2040, 0.186, null, 0],
  // 458 SOCOM
  ['Underwood', 'Ballistic Tip', '458 SOCOM', 'Nosler Ballistic Tip', 0.458, 300, 1900, 0.25, null, 0],
  ['Underwood', 'XTP', '458 SOCOM', 'XTP JHP', 0.458, 300, 1900, 0.197, null, 0],
  // 8.6 Blackout (16 in)
  ['Barnes', 'VOR-TX', '8.6 Blackout', 'TAC-TX BT', 0.338, 200, 2200, 0.415, 0.211, 16],
  // 8.6 Blackout subsonic: the BCs are the ammo makers' own claims, and they
  // differ a lot between makers. True the BC from your DOPE past 200 yd.
  ['Gorilla', 'Subsonic', '8.6 Blackout', 'Sierra MatchKing subsonic', 0.338, 300, 1030, 0.75, null, 16],
  ['Fort Scott', 'Subsonic', '8.6 Blackout', 'TUI subsonic', 0.338, 285, 1056, 0.7, null, 12],
  ['Steinel', 'Subsonic', '8.6 Blackout', 'SCHP subsonic', 0.338, 350, 1000, 0.53, null, 16],
  // 308 Win
  [F, 'Terminal Ascent (P308TA1)', '308 Win', 'Terminal Ascent', 0.308, 175, 2600, 0.52, 0.258],
  [F, 'Fusion (F308FS3)', '308 Win', 'Fusion SP', 0.308, 180, 2600, 0.503, null],
  [F, 'Fusion Tipped (F308TFS3)', '308 Win', 'Fusion Tipped', 0.308, 180, 2600, 0.501, null],
  [F, 'Berger Hybrid Hunter (P308BCH1)', '308 Win', 'Berger Hybrid Hunter', 0.308, 168, 2700, 0.489, null],
  [F, 'Trophy Bonded Tip (P308TT2)', '308 Win', 'Trophy Bonded Tip', 0.308, 165, 2700, 0.45, null],
  [F, 'Trophy Copper (P308TC3)', '308 Win', 'Trophy Copper', 0.308, 150, 2820, 0.469, null],
  [F, 'Varmint & Predator (AE308130VP)', '308 Win', 'JHP', 0.308, 130, 3050, 0.263, null],
  [F, 'Subsonic (F308TF3SUB)', '308 Win', 'Fusion Tipped subsonic', 0.308, 190, 1000, 0.494, null],
  ['Winchester', 'Deer Season XP', '308 Win', 'Extreme Point', 0.308, 150, 2820, 0.392, null, 0],
  ['Winchester', 'Deer Season XP', '308 Win', 'Extreme Point', 0.308, 168, 2670, 0.396, null, 0],
  // 6.5 Creedmoor
  [F, 'American Eagle (AE65CRD2)', '6.5 Creedmoor', 'OTM', 0.264, 120, 2900, 0.421, null],
  [F, 'Power-Shok (65CRDB)', '6.5 Creedmoor', 'soft point', 0.264, 140, 2725, 0.439, null],
  [F, 'Fusion (F65CRDFS1)', '6.5 Creedmoor', 'Fusion SP', 0.264, 140, 2725, 0.439, null],
  [F, 'Gold Medal Berger (GM65CRDBH2)', '6.5 Creedmoor', 'Berger Hybrid', 0.264, 140, 2725, 0.607, null],
  [F, 'Berger Hybrid Hunter (P65CRDBCH1)', '6.5 Creedmoor', 'Berger Hybrid Hunter', 0.264, 135, 2775, 0.584, null],
  [F, 'Gold Medal CenterStrike (GM65CRDOTM1)', '6.5 Creedmoor', 'OTM', 0.264, 140, 2675, 0.552, null],
  ['Winchester', 'Deer Season XP', '6.5 Creedmoor', 'Extreme Point', 0.264, 125, 2850, 0.54, null, 0],
  ['Winchester', 'Deer Season XP', '6.5 Creedmoor', 'Extreme Point', 0.264, 140, 2650, 0.478, null, 0],
  // 243 Win
  [F, 'Power-Shok (243AS)', '243 Win', 'soft point', 0.243, 80, 3330, 0.365, null],
  [F, 'Power-Shok (243B)', '243 Win', 'soft point', 0.243, 100, 2960, 0.355, null],
  [F, 'ELD-X (P243ELDX1)', '243 Win', 'ELD-X', 0.243, 90, 3150, 0.409, null],
  [F, 'Trophy Copper (P243TC1)', '243 Win', 'Trophy Copper', 0.243, 85, 3200, 0.391, null],
  [F, 'Berger Hybrid Hunter (P243BCH1)', '243 Win', 'Berger Hybrid Hunter', 0.243, 95, 3050, 0.434, 0.223],
  [F, 'Fusion Tipped (F243TFS1)', '243 Win', 'Fusion Tipped', 0.243, 95, 3050, 0.428, null],
  [F, 'Nosler Partition (P243E)', '243 Win', 'Nosler Partition', 0.243, 100, 2850, 0.384, null],
  ['Winchester', 'Deer Season XP', '243 Win', 'Extreme Point', 0.243, 95, 3100, 0.363, null, 0],
  // 22 Creedmoor
  [F, 'American Eagle (AE22CRD1)', '22 Creedmoor', 'TMJ', 0.224, 75, 3300, 0.4, null],
  [F, 'Fusion (F22CRDFS2)', '22 Creedmoor', 'Fusion SP', 0.224, 75, 3300, 0.298, null],
  [H, 'Match (83411)', '22 Creedmoor', 'ELD Match', 0.224, 80, 3285, 0.485, 0.244],
  // 270 Win
  [F, 'Power-Shok (270A)', '270 Win', 'soft point', 0.277, 130, 3060, 0.372, null],
  [F, 'Barnes TSX (P270L)', '270 Win', 'Barnes TSX', 0.277, 130, 3060, 0.374, null],
  [F, 'Trophy Copper (P270TC1)', '270 Win', 'Trophy Copper', 0.277, 130, 3060, 0.459, null],
  [F, 'Trophy Bonded Tip (P270TT1)', '270 Win', 'Trophy Bonded Tip', 0.277, 130, 3060, 0.44, null],
  [F, 'Terminal Ascent (P270TA1)', '270 Win', 'Terminal Ascent', 0.277, 136, 3000, 0.493, 0.247],
  [F, 'Trophy Bonded Tip (P270TT3)', '270 Win', 'Trophy Bonded Tip', 0.277, 140, 2950, 0.455, null],
  [F, 'Nosler Partition', '270 Win', 'Nosler Partition', 0.277, 150, 2830, 0.466, null],
  ['Winchester', 'Deer Season XP', '270 Win', 'Extreme Point', 0.277, 130, 3060, 0.45, null, 0],
  // 30-06
  [F, 'American Eagle (AE3006N)', '30-06', 'FMJ BT', 0.308, 150, 2910, 0.408, null],
  [F, 'Fusion (F3006FS2)', '30-06', 'Fusion SP', 0.308, 165, 2790, 0.454, null],
  [F, 'Barnes TSX (P3006AF)', '30-06', 'Barnes TSX', 0.308, 165, 2800, 0.398, null],
  [F, 'Trophy Copper (P3006TC1)', '30-06', 'Trophy Copper', 0.308, 165, 2800, 0.503, null],
  [F, 'Gold Medal (GM3006M)', '30-06', 'Sierra MatchKing', 0.308, 168, 2700, 0.463, 0.224],
  [F, 'ELD-X (P3006ELDX1)', '30-06', 'ELD-X', 0.308, 178, 2750, 0.552, null],
  [F, 'Fusion (F3006FS3)', '30-06', 'Fusion SP', 0.308, 180, 2700, 0.498, null],
  [F, 'Trophy Copper (P3006TC2)', '30-06', 'Trophy Copper', 0.308, 180, 2700, 0.523, null],
  ['Winchester', 'Deer Season XP', '30-06', 'Extreme Point', 0.308, 150, 2920, 0.392, null, 0],
  ['Winchester', 'Deer Season XP', '30-06', 'Extreme Point', 0.308, 180, 2750, 0.422, null, 0],
];

// Other names people search by.
const ALIASES = {
  '308 Win': '308win 7.62x51 762x51 .308',
  '5.56 NATO': '556 5.56x45 556x45 223 223 wylde 223wylde',
  '223 Rem': '223rem .223 5.56 556 223 wylde 223wylde',
  '300 Blackout': '300blk 300 blk 300 aac blackout 300aac',
  '6mm ARC': '6arc 6 arc',
  '6.5 Creedmoor': '6.5cm 65cm 6.5 cm creedmoor creedmore creedmoore 65 creed',
  '350 Legend': '350leg 350 legend legend 357',
  '22 LR': '22lr 22 lr .22 long rifle rimfire',
  '17 HMR': '17hmr .17 hmr rimfire',
  '10mm Auto': '10mm 10 mm auto',
  '22 ARC': '22arc 22 arc',
  '338 ARC': '338arc 338 arc',
  '7.62x39': '762x39 7.62 x 39 ak',
  '224 Valkyrie': '224valk valkyrie 224 valk',
  '6.5 Grendel': '65grendel grendel 6.5 grendal grendal',
  '6.8 SPC': '68spc 6.8 spc 6.8 rem spc 6.8mm',
  '400 Legend': '400leg 400 legend legend',
  '450 Bushmaster': '450bm 450 bm bushmaster',
  '458 SOCOM': '458socom 458 socom',
  '8.6 Blackout': '86blk 8.6 blk 8.6 blackout blackout',
  '243 Win': '243win .243 243 winchester',
  '22 Creedmoor': '22cm 22 creedmoor creedmore creedmoore',
  '270 Win': '270win .270 270 winchester',
  '30-06': '3006 30-06 30 06 springfield ought six',
};

/** Shortcuts shown above the search box. */
export const CARTRIDGES = [
  ['.308', '308 win'],
  ['5.56', '5.56 nato'],
  ['.223', '223 rem'],
  ['300 BLK', '300 blackout supersonic'],
  ['300 BLK sub', '300 blackout subsonic'],
  ['6mm ARC', '6mm arc'],
  ['6.5 CM', '6.5 creedmoor'],
  ['350 Legend', '350 legend'],
  ['22 LR', '22 lr'],
  ['17 HMR', '17 hmr'],
  ['10mm', '10mm auto'],
  ['22 ARC', '22 arc'],
  ['338 ARC', '338 arc'],
  ['7.62x39', '7.62x39'],
  ['224 Valk', '224 valkyrie'],
  ['6.5 Grendel', '6.5 grendel'],
  ['6.8 SPC', '6.8 spc'],
  ['400 Legend', '400 legend'],
  ['450 BM', '450 bushmaster'],
  ['458 SOCOM', '458 socom'],
  ['8.6 BLK', '8.6 blackout'],
  ['.243', '243 win'],
  ['22 CM', '22 creedmoor'],
  ['.270', '270 win'],
  ['30-06', '30-06'],
];

const CAL_NAME = {
  0.172: '17 cal',
  0.223: '22 cal',
  0.224: '22 cal',
  0.243: '6mm',
  0.264: '6.5mm',
  0.277: '270 cal',
  0.308: '30 cal',
  0.31: '30 cal',
  0.338: '338',
  0.357: '35 cal',
  0.4: '40 cal',
  0.452: '45 cal',
  0.458: '45 cal',
};

const factoryEntry = (maker, line, cartridge, bullet, mv, barrel) => ({
  kind: 'factory',
  maker,
  line,
  cartridge,
  bullet,
  muzzleVelocity: mv,
  barrelIn: barrel || null,
  subsonic: mv < 1125,
});

export const FACTORY = [
  ...RAW_FACTORY.map(([maker, line, cartridge, bMaker, bName, dia, wt, mv, barrel = 24]) =>
    factoryEntry(maker, line, cartridge, findBullet(bMaker, bName, dia, wt), mv, barrel),
  ),
  ...RAW_FACTORY_INLINE.map(([maker, line, cartridge, bName, dia, wt, mv, g1, g7, barrel = 24]) =>
    factoryEntry(maker, line, cartridge, toBullet([maker, bName, CAL_NAME[dia] || `${dia} in`, dia, wt, g1, g7]), mv, barrel),
  ),
];

export function bulletLabel(b) {
  return `${b.maker} ${b.caliber} ${b.weight} gr ${b.name}`;
}

/** "24 in test barrel", "16 in test barrel" or "test barrel not published". */
export function barrelNote(f) {
  return f.barrelIn ? `${f.barrelIn} in test barrel` : 'test barrel not published';
}

export function factoryLabel(f) {
  return `${f.maker} ${f.line} ${f.cartridge} ${f.bullet.weight} gr ${f.bullet.name}`;
}

/** Factory loads for a cartridge (5.56 NATO includes 223 Rem), fastest first. */
export function factoryFor(cartridgeName) {
  const names = cartridgeName === '5.56 NATO' ? ['5.56 NATO', '223 Rem'] : [cartridgeName];
  return FACTORY.filter((f) => names.includes(f.cartridge)).sort((a, b) => b.muzzleVelocity - a.muzzleVelocity);
}

/**
 * Search both lists. Every word must match somewhere ("6.5 147", "berger 30",
 * "308 175 gold"). Factory loads come first when the query names a cartridge.
 */
export function searchLibrary(query, limit = 40) {
  const words = String(query || '')
    .toLowerCase()
    .replace(/\bgr(ain)?s?\b/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return [];
  const hay = (x) =>
    (x.kind === 'factory'
      ? `${factoryLabel(x)} ${x.bullet.caliber} ${x.cartridge.replace(/\s+/g, '')} ${ALIASES[x.cartridge] || ''} factory ammo ${
          x.subsonic ? 'subsonic' : 'supersonic'
        }`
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
    dragModel: b.g1Bands || !b.g7 ? 'G1' : 'G7',
    bc: b.g1Bands || !b.g7 ? b.g1 : b.g7,
    bcBands: b.g1Bands ? b.g1Bands.map((x) => ({ ...x })) : [],
  };
  if (entry.kind === 'factory') {
    fields.name = `${entry.maker} ${entry.line} ${entry.cartridge}`;
    fields.muzzleVelocity = entry.muzzleVelocity;
  } else {
    fields.name = `${b.maker} ${b.name}`;
  }
  return fields;
}
