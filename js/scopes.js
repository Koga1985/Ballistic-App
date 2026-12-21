// Scope library: turret, reticle and tube specs from the makers' published
// spec sheets (and retailer listings of them), so the rifle form fills in
// with one tap. Works offline. A scope that is not here can be typed in by
// hand, or looked up with the "Look up specs" link.
//
// elev is total elevation travel in the turret's own units, or null where
// the published figures disagree or could not be confirmed. Variants of a
// model (MIL or MOA turrets) are separate entries.

const SRC = {
  sigDmr: 'https://www.sigsauer.com/tango-dmr-3-18x44mm.html',
  sigT4: 'https://www.sigsauer.com/media/sigsauer/resources/19SIG2958-TANGO4-7400252-01-R02-HR.pdf',
  sigMsr: 'https://www.sigsauer.com/tango-msr-compact-1-6x24mm.html',
  nfAtacr7: 'https://www.primaryarms.com/nightforce-atacr-f1-7-35x56mm-ffp-rifle-scope-mil-r-reticle',
  nfAtacr5: 'https://cdn.shopify.com/s/files/1/0604/4313/files/Nightforce_ATACR_5-25x56_Information_Sheet.pdf',
  nfNx8: 'https://www.silencershop.com/nightforce-nx8-2-5-20x50mm-f1-mil-xt-reticle.html',
  nfNx818: 'https://www.thefirearmblog.com/blog/2021/12/28/tfb-review-nightforce-optics-nx8-1-8x24/',
  leuM5: 'https://www.leupold.com/mark-5hd-5-25x56-m5c3-ffp-pr2-mil',
  leuM5s:
    'https://www.sportsmans.com/hunting-gear-supplies/optics-binoculars-scopes-rangefinders/rifle-scopes-red-dots/leupold-mark-5hd-36-18x-44mm-rifle-scope-illum-tmr/p/1498579',
  vxRazor3: 'https://vortexoptics.com/optics/razor-hd-gen-iii-6-36x56.html',
  vxRazor110: 'https://www.recoilweb.com/vortex-takes-it-up-to-10-with-its-new-razor-hd-gen-iii-1-10x24-riflescope-155823.html',
  vxSe525: 'https://www.midwestgunworks.com/page/mgwi/prod/se-52504',
  vxVenom: 'https://www.adorama.com/vortex-optics-5-25-x-56-venom-riflescope-34-mm-tube/p/voven52502',
  vxPst: 'https://vortexoptics.com/viper-pst-gen-2-5-25x50-ffp+reticle-EBR-7C~MRAD',
  vxDbt: 'https://www.pyramydair.com/product/vortex-diamondback-tactical-6-24x50-ffp-riflescope-ebr-2c-mrad-1-10?a=19402',
  vxSe18: 'https://vortexoptics.com/vortex-strike-eagle-1-8x24-ar-bdc3.html',
  vxSe18f: 'https://vortexoptics.com/strike-eagle-1-8x24-ffp-riflescope.html',
  tjTen: 'https://www.midwestgunworks.com/page/mgwi/prod/tm3056-c-3000013',
  eoVudu: 'https://www.silencershop.com/eotech-vudu-1-10x28-ffp-mrad.html',
  zco: 'https://paramounttactical.com/product/zc527',
  athlon: 'https://athlonoptics.com/storage/2024/10/212113-Ares-ETR-GEN2-UHD-4.5-30x56-Spec-Sheet.pdf',
  arken: 'https://www.midwestgunworks.com/page/mgwi/prod/ep5-5251vpr',
  paPlx: 'https://www.primaryarms.com/REFURB-PA-PLX8-1-8X24F-GRIF-MIL',
  paPlxc: 'https://www.primaryarms.com/primary-arms-compact-plxc-1-8x24-ffp-rifle-scope-illuminated-acss-griffin-mil-m8-reticle-fde',
};

// [maker, model, magnification, tube mm, focal plane, turret units, click, total elevation, source, note]
const RAW = [
  ['Sig Sauer', 'Tango-DMR', '3-18x44', 34, 'FFP', 'MIL', 0.1, 45, SRC.sigDmr],
  ['Sig Sauer', 'Tango-DMR', '3-18x44', 34, 'FFP', 'MOA', 0.25, 152, SRC.sigDmr],
  ['Sig Sauer', 'Tango4', '6-24x50', 30, 'FFP', 'MIL', 0.1, 17, SRC.sigT4],
  ['Sig Sauer', 'Tango-MSR', '1-6x24', 30, 'SFP', 'MOA', 0.5, null, SRC.sigMsr, 'BDC reticle, calibrated at 6x. Sig lists over 80 MOA of travel.'],
  ['Nightforce', 'ATACR F1', '7-35x56', 34, 'FFP', 'MIL', 0.1, 29, SRC.nfAtacr7, 'Some listings give 27 MIL for some versions.'],
  ['Nightforce', 'ATACR F1', '5-25x56', 34, 'FFP', 'MIL', 0.1, 35, SRC.nfAtacr5],
  ['Nightforce', 'ATACR F1', '5-25x56', 34, 'FFP', 'MOA', 0.25, 120, SRC.nfAtacr5],
  ['Nightforce', 'NX8 F1', '2.5-20x50', 30, 'FFP', 'MIL', 0.1, 32, SRC.nfNx8],
  ['Nightforce', 'NX8 F1', '2.5-20x50', 30, 'FFP', 'MOA', 0.25, 110, SRC.nfNx8],
  ['Nightforce', 'NX8 F1', '1-8x24', 30, 'FFP', 'MIL', 0.2, 30, SRC.nfNx818, '0.2 MIL per click.'],
  ['Leupold', 'Mark 5HD', '5-25x56', 35, 'FFP', 'MIL', 0.1, 35, SRC.leuM5, 'One TMR version lists a 30 MIL dial limit.'],
  ['Leupold', 'Mark 5HD', '5-25x56', 35, 'FFP', 'MOA', 0.25, 120, SRC.leuM5],
  ['Leupold', 'Mark 5HD', '3.6-18x44', 35, 'FFP', 'MIL', 0.1, 29, SRC.leuM5s],
  ['Leupold', 'Mark 5HD', '3.6-18x44', 35, 'FFP', 'MOA', 0.25, 100, SRC.leuM5s],
  ['Vortex', 'Razor HD Gen III', '6-36x56', 34, 'FFP', 'MIL', 0.1, null, SRC.vxRazor3],
  ['Vortex', 'Razor HD Gen III', '6-36x56', 34, 'FFP', 'MOA', 0.25, null, SRC.vxRazor3],
  ['Vortex', 'Razor HD Gen III', '1-10x24', 34, 'FFP', 'MIL', 0.1, 30, SRC.vxRazor110],
  ['Vortex', 'Strike Eagle', '5-25x56', 34, 'FFP', 'MIL', 0.1, 31, SRC.vxSe525],
  ['Vortex', 'Strike Eagle', '5-25x56', 34, 'FFP', 'MOA', 0.25, 110, SRC.vxSe525],
  ['Vortex', 'Venom', '5-25x56', 34, 'FFP', 'MIL', 0.1, 25, SRC.vxVenom],
  ['Vortex', 'Venom', '5-25x56', 34, 'FFP', 'MOA', 0.25, 85, SRC.vxVenom],
  ['Vortex', 'Viper PST Gen II', '5-25x50', 30, 'FFP', 'MIL', 0.1, null, SRC.vxPst],
  ['Vortex', 'Diamondback Tactical', '6-24x50', 30, 'FFP', 'MIL', 0.1, 19, SRC.vxDbt, 'Travel from one retailer listing.'],
  ['Vortex', 'Strike Eagle', '1-8x24 (SFP)', 30, 'SFP', 'MOA', 0.5, 140, SRC.vxSe18, 'AR-BDC3 reticle, calibrated at 8x.'],
  ['Vortex', 'Strike Eagle', '1-8x24 FFP', 30, 'FFP', 'MOA', 0.25, 145, SRC.vxSe18f],
  ['Trijicon', 'Tenmile', '4.5-30x56', 34, 'FFP', 'MIL', 0.1, 29.1, SRC.tjTen],
  ['EOTech', 'Vudu', '1-10x28 FFP', 34, 'FFP', 'MIL', 0.1, 29, SRC.eoVudu],
  ['Zero Compromise', 'ZC527', '5-27x56', 36, 'FFP', 'MIL', 0.1, 35, SRC.zco],
  ['Athlon', 'Ares ETR UHD', '4.5-30x56', 34, 'FFP', 'MIL', 0.1, null, SRC.athlon],
  ['Arken', 'EP5', '5-25x56', 34, 'FFP', 'MIL', 0.1, 32, SRC.arken],
  ['Arken', 'EP5', '5-25x56', 34, 'FFP', 'MOA', 0.25, 110, SRC.arken],
  ['Primary Arms', 'PLx', '1-8x24 FFP', 34, 'FFP', 'MIL', 0.1, 29, SRC.paPlx],
  ['Primary Arms', 'PLxC (compact)', '1-8x24 FFP', 30, 'FFP', 'MIL', 0.1, 29.1, SRC.paPlxc],
];

export const SCOPES = RAW.map(([maker, model, mag, tubeMm, focalPlane, units, click, elev, source, note], i) => {
  const top = Number(String(mag).match(/-(\d+(?:\.\d+)?)x/)?.[1]);
  return {
    id: `s${i}`,
    maker,
    model,
    mag,
    tubeMm,
    focalPlane,
    units,
    click,
    elev,
    source,
    note: note || '',
    calibratedMag: focalPlane === 'SFP' && top ? top : '',
  };
});

export function scopeLabel(s) {
  return `${s.maker} ${s.model} ${s.mag} ${s.units}`;
}

const norm = (t) =>
  String(t)
    .toLowerCase()
    .replace(/sig\s*sauer/g, 'sig')
    .replace(/mrad|mil/g, 'mil')
    .replace(/[^a-z0-9.]+/g, ' ')
    .trim();

/** Every word of the query must appear (as the start of a word) in the entry. */
export function searchScopes(query, limit = 20) {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  return SCOPES.filter((s) => {
    const alias = `${s.maker === 'Zero Compromise' ? 'zco' : ''} ${/^1-/.test(s.mag) ? 'lpvo' : ''}`;
    const hay = ` ${norm(`${s.maker} ${s.model} ${s.mag.replace(/x/g, ' x ')} ${s.mag} ${s.units} ${s.focalPlane} ${s.tubeMm}mm ${alias}`)} `;
    return words.every((w) => hay.includes(` ${w}`) || hay.includes(w.replace(/x$/, '')));
  }).slice(0, limit);
}

/** The optic fields a library entry fills in. */
export function opticFrom(s) {
  return {
    name: `${s.maker} ${s.model} ${s.mag}`,
    turretUnits: s.units,
    clickValue: s.click,
    reticleUnits: s.units,
    focalPlane: s.focalPlane,
    calibratedMag: s.calibratedMag,
    maxElevation: s.elev ?? '',
    tubeMm: s.tubeMm,
  };
}

/** A web search for a scope's spec sheet, for scopes not in the library. */
export function specSearchUrl(name) {
  const q = `${String(name).trim()} riflescope specifications elevation travel click value`;
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}
