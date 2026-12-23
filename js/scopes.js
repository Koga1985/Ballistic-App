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
  sigMsr10: 'https://www.opticsplanet.com/sig-sauer-tango-1-10x28-rifle-scope-34mm-tube-second-focal-plane.html',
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
  vxSe16: 'https://vortexoptics.com/vortex-strike-eagle-1-6x24-ar-bdc3.html',
  vxRazor16: 'https://vortexoptics.com/razor-hd-gen-2-e-1-6x24-riflescope.html',
  leuM4: 'https://www.leupold.com/mark-4hd-1-4-5x24-m1c3-sfp-hpr-1-riflescope',
  leuM5x: 'https://www.leupold.com/mark-5hd-7-35x56-m1c3-ffp-pr2-moa-riflescope',
  leuVxf: 'https://www.leupold.com/vx-freedom-3-9x40-cds-duplex-riflescope',
  dntZhd312: 'https://us.dntoptics.com/products/zhd312-v2-zulus-hd-v2-3-12x-digital-night-vision-scope',
  dntZhd520: 'https://us.dntoptics.com/products/zhd520-v2-zulus-hd-v2-5-20x-digital-night-vision-scope',
  dntZhd312r: 'https://us.dntoptics.com/products/zhd312r-v2-zulus-hd-v2-3-12x-digital-night-vision-scope-with-laser-rangefinder-and-ballistic-calculator',
  nfNx832: 'https://www.nightforceoptics.com/riflescopes/nx8/nx8-4-32x50-f1',
  nfNx832f2: 'https://www.nightforceoptics.com/riflescopes/nx8/nx8-4-32x50-f2',
  nfNxs: 'https://www.nightforceoptics.com/content/files/downloads/0120_NF_NXS_Family_Sales_Sheet.pdf',
  nfShv: 'https://www.nightforceoptics.com/content/files/downloads/0323_NF_SHV_MILXT-Sales-Sheet_July_FINAL.pdf',
  nfAtacr4: 'https://www.nightforceoptics.com/riflescopes/atacr/atacr-4-20x50-f1',
  paSlx16: 'https://www.primaryarms.com/core/media/media.nl?id=18070975&c=3901023&h=2Y0pitb4ctHY3XVUPd9YfJqCmdAZJo6XvQjyq5iUocsljmn-',
  paSlx318: 'https://www.primaryarms.com/primary-arms-slx-3-18x50-ffp-gen-2-rifle-scope-acss-apollo-308-6-5-grendel',
  burXtr: 'https://www.burrisoptics.com/riflescopes/xtr-iii-55-30x56mm',
  kahles: 'https://www.kahles.at/en-us/products/riflescopes/k525i',
  sbPm2: 'https://www.eurooptic.com/schmidt-bender-5-25x56-pm-ii-riflescope',
  // red dots
  aimM5: 'https://www.aimpoint.us/product/aimpoint-compm5/',
  eoExps3: 'https://www.eotechinc.com/products/eotech-hws-exps3',
  eoXps2: 'https://www.eotechinc.com/products/eotech-hws-xps2',
  eo512: 'https://eotechinc.com/eotech-hws-512',
  hs510c: 'https://www.holosun.com/products/hs510c',
  hsClassic: 'https://www.us.holosun.com/uploads/20210604/32b808d527d075b70403296bb36bb9de.pdf',
  hsAems: 'https://www.holosun.com/products/aems-evo-dual',
  tjMro: 'https://www.trijicon.com/uploads/product-uploads/product-downloads/PML4066-1_Rev(2)_MRO_Spec_Sheet_WEB.pdf',
  tjRmr: 'https://www.trijicon.com/uploads/product-uploads/product-downloads/PML4014-2_Rev(9)_RMR_Spec_Sheet_FINAL-web.pdf',
  tjSro: 'https://www.trijicon.com/products/details/sro1-c-2500001',
  sigR5: 'https://www.sigsauer.com/media/sigsauer/resources/OPERATORS_MANUAL_ROMEO5_GEN_II_7405035-01_REV00_WEB_FILE.pdf',
  sigR4t: 'https://www.sigsauer.com/media/sigsauer/resources/7402901-01_R00.pdf',
  sigR8t: 'https://www.sigsauer.com/media/sigsauer/resources/7401163_R03.pdf',
  vxSf2: 'https://vortexoptics.com/strikefire-ii-red-dot-red-green.html',
  vxSparcAr: 'https://vortexoptics.com/vortex-2019-sparc-ar-red-dot.html',
  vxSparc2: 'https://vortexoptics.com/vortex-sparc-2-red-dot.html',
};

// [maker, model, magnification, tube mm, focal plane, turret units, click, total elevation, source, note]
const RAW = [
  ['Sig Sauer', 'Tango-DMR', '3-18x44', 34, 'FFP', 'MIL', 0.1, 45, SRC.sigDmr],
  ['Sig Sauer', 'Tango-DMR', '3-18x44', 34, 'FFP', 'MOA', 0.25, 152, SRC.sigDmr],
  ['Sig Sauer', 'Tango4', '6-24x50', 30, 'FFP', 'MIL', 0.1, 17, SRC.sigT4],
  ['Sig Sauer', 'Tango-MSR', '1-6x24', 30, 'SFP', 'MOA', 0.5, null, SRC.sigMsr, 'BDC reticle, calibrated at 6x. Sig lists over 80 MOA of travel.'],
  [
    'Sig Sauer',
    'Tango-MSR',
    '1-10x28',
    34,
    'SFP',
    'MOA',
    0.5,
    100,
    SRC.sigMsr10,
    'MSR BDC10 reticle, calibrated at 10x. 100 MOA of travel (retailer listings). One retailer lists a first focal plane version: check yours.',
  ],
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
  ['Vortex', 'Strike Eagle', '1-6x24', 30, 'SFP', 'MOA', 0.5, 140, SRC.vxSe16, 'AR-BDC3 reticle, calibrated at 6x.'],
  ['Vortex', 'Razor HD Gen II-E', '1-6x24', 30, 'SFP', 'MOA', 0.5, 150, SRC.vxRazor16, 'Reticle calibrated at 6x.'],
  ['Leupold', 'Mark 4HD', '1-4.5x24', 30, 'SFP', 'MOA', 0.25, 165, SRC.leuM4, 'Reticle calibrated at 4.5x.'],
  ['Leupold', 'Mark 5HD', '7-35x56', 35, 'FFP', 'MOA', 0.25, null, SRC.leuM5x, "Leupold's page gives 100 MOA and 35 MIL, which disagree."],
  ['Leupold', 'VX-Freedom', '3-9x40', 25.4, 'SFP', 'MOA', 0.25, 60, SRC.leuVxf, 'Duplex reticle: holds are only exact at the power the manual names.'],
  ['Nightforce', 'NX8 F1', '4-32x50', 30, 'FFP', 'MIL', 0.1, 26, SRC.nfNx832],
  ['Nightforce', 'NX8 F1', '4-32x50', 30, 'FFP', 'MOA', 0.25, 90, SRC.nfNx832],
  ['Nightforce', 'NX8 F2', '4-32x50', 30, 'SFP', 'MIL', 0.1, 26, SRC.nfNx832f2, "Check the manual for the reticle's calibrated power."],
  ['Nightforce', 'NX8 F2', '4-32x50', 30, 'SFP', 'MOA', 0.25, 90, SRC.nfNx832f2, "Check the manual for the reticle's calibrated power."],
  ['Nightforce', 'NXS', '5.5-22x56', 30, 'SFP', 'MOA', 0.25, 100, SRC.nfNxs, "Check the manual for the reticle's calibrated power."],
  ['Nightforce', 'SHV', '4-14x56', 30, 'SFP', 'MOA', 0.25, null, SRC.nfShv, 'Nightforce lists 90 or 100 MOA of elevation in different places.'],
  ['Nightforce', 'ATACR F1', '4-20x50', 34, 'FFP', 'MIL', 0.1, 38, SRC.nfAtacr4],
  ['Nightforce', 'ATACR F1', '4-20x50', 34, 'FFP', 'MOA', 0.25, 130, SRC.nfAtacr4],
  ['Primary Arms', 'SLx', '1-6x24 SFP', 30, 'SFP', 'MIL', 0.1, null, SRC.paSlx16, 'Over 120 MOA of travel per the manual. Reticle calibrated at 6x.'],
  ['Primary Arms', 'SLx Gen II', '3-18x50 FFP', 30, 'FFP', 'MIL', 0.1, 29.1, SRC.paSlx318, 'Listed as 100 MOA of elevation.'],
  ['Burris', 'XTR III', '5.5-30x56', 34, 'FFP', 'MIL', 0.1, 26, SRC.burXtr, 'Discontinued.'],
  ['Burris', 'XTR III', '5.5-30x56', 34, 'FFP', 'MOA', 0.25, 90, SRC.burXtr, 'Discontinued.'],
  ['Kahles', 'K525i', '5-25x56', 34, 'FFP', 'MIL', 0.1, 29, SRC.kahles, 'One retailer lists 32 MIL.'],
  ['Schmidt & Bender', 'PM II', '5-25x56', 34, 'FFP', 'MIL', 0.1, 26, SRC.sbPm2],
];

// Red dots and holographic sights: 1x, no magnification, so the dot and any
// rings read true. [maker, model, reticle, turret units, click, total
// elevation travel | null, source, note]
const RAW_DOTS = [
  ['Aimpoint', 'CompM5', '2 MOA dot', 'MIL', 0.1, null, SRC.aimM5, 'One click is 10 mm at 100 m (0.1 MIL).'],
  ['EOTech', 'EXPS3', '68 MOA ring, 1 MOA dot', 'MOA', 0.5, null, SRC.eoExps3],
  ['EOTech', 'XPS2', '68 MOA ring, 1 MOA dot', 'MOA', 0.5, null, SRC.eoXps2],
  ['EOTech', '512', '68 MOA ring, 1 MOA dot', 'MOA', 0.5, null, SRC.eo512],
  ['Holosun', 'HS510C', '2 MOA dot, 65 MOA circle', 'MOA', 0.5, 100, SRC.hs510c],
  ['Holosun', 'HS503R', '', 'MOA', 0.5, 100, SRC.hsClassic],
  ['Holosun', 'HS403B', '', 'MOA', 0.5, 100, SRC.hsClassic],
  ['Holosun', 'AEMS', '', 'MOA', 0.5, 100, SRC.hsAems],
  ['Trijicon', 'MRO', '2 MOA dot', 'MOA', 0.5, 70, SRC.tjMro],
  ['Trijicon', 'RMR', '', 'MOA', 1, 150, SRC.tjRmr],
  ['Trijicon', 'SRO', '', 'MOA', 1, null, SRC.tjSro, 'Trijicon lists 120 or 150 MOA of travel in different places.'],
  ['Sig Sauer', 'Romeo5 Gen II', '', 'MOA', 0.5, 100, SRC.sigR5, 'The first Romeo5 lists at least 80 MOA.'],
  ['Sig Sauer', 'Romeo4T', '', 'MOA', 0.5, 100, SRC.sigR4t],
  ['Sig Sauer', 'Romeo8T', '', 'MOA', 0.5, 140, SRC.sigR8t],
  ['Vortex', 'StrikeFire II', '4 MOA dot', 'MOA', 0.5, 100, SRC.vxSf2],
  ['Vortex', 'SPARC AR', '', 'MOA', 1, 90, SRC.vxSparcAr],
  ['Vortex', 'SPARC II', '', 'MOA', 1, 90, SRC.vxSparc2],
];

// Digital day/night scopes: no turrets (zeroed by moving the reticle in the
// menu), so the app shows holds as a length at the target. DNT doesn't
// publish the size of a zeroing step, so no click value is given.
// [maker, model, mag, source, note]
const RAW_DIGITAL = [
  ['DNT Optics', 'ZULUS HD V2', '3-12x', SRC.dntZhd312, 'Digital day/night scope with an 850 nm infrared illuminator. Zeroed in its menu, no turrets.'],
  ['DNT Optics', 'ZULUS HD V2', '5-20x', SRC.dntZhd520, 'Digital day/night scope with an 850 nm infrared illuminator. Zeroed in its menu, no turrets.'],
  [
    'DNT Optics',
    'ZULUS HD V2 LRF',
    '3-12x',
    SRC.dntZhd312r,
    'Digital day/night scope with a built-in laser rangefinder (5–1100 yd). Zeroed in its menu, no turrets.',
  ],
];

// Reticles each model is sold with, from the maker or retailer listings of
// that model. style: 'hash' (plain MIL/MOA marks), 'tree' (Christmas tree:
// hold rows and wind dots), 'bdc' (holdover marks for a load), 'duplex'.
// A BDC's numbers are only those published: center dot and horseshoe
// sizes, and holdover marks in reticle units below center. Key:
// "maker|model|mag|units". A model not listed here has no confirmed list:
// type the reticle and pick its style.
const RETICLES = {
  'Sig Sauer|Tango-DMR|3-18x44|MIL': [
    ['MRAD Milling 2.0', 'hash'],
    ['MRAD DEV-L 2.0', 'tree'],
  ],
  'Sig Sauer|Tango-DMR|3-18x44|MOA': [
    ['MOA Milling 2.0', 'hash'],
    ['MOA DEV-L 2.0', 'tree'],
  ],
  'Sig Sauer|Tango4|6-24x50|MIL': [
    ['MRAD Milling', 'hash'],
    ['MRAD DEV-L', 'tree'],
  ],
  // Sig gives the dot and semicircle; the holdover marks are in the manual.
  'Sig Sauer|Tango-MSR|1-6x24|MOA': [['MSR BDC6', 'bdc', { dot: 1, ring: 10.85, arc: 'lower' }]],
  // Its sizes and marks aren't published online: enter them from the manual.
  'Sig Sauer|Tango-MSR|1-10x28|MOA': [['MSR BDC10', 'bdc']],
  'Nightforce|ATACR F1|7-35x56|MIL': [
    ['MIL-XT', 'tree'],
    ['MIL-C', 'hash'],
  ],
  'Nightforce|ATACR F1|5-25x56|MIL': [
    ['MIL-XT', 'tree'],
    ['MIL-C', 'hash'],
    ['MIL-R', 'hash'],
  ],
  'Nightforce|ATACR F1|5-25x56|MOA': [['MOAR', 'hash']],
  'Nightforce|ATACR F1|4-20x50|MIL': [
    ['MIL-XT', 'tree'],
    ['MIL-C', 'hash'],
  ],
  'Nightforce|ATACR F1|4-20x50|MOA': [['MOAR', 'hash']],
  'Nightforce|NX8 F1|2.5-20x50|MIL': [
    ['MIL-C', 'hash'],
    ['MIL-XT', 'tree'],
  ],
  'Nightforce|NX8 F1|2.5-20x50|MOA': [['MOAR', 'hash']],
  'Nightforce|NX8 F1|1-8x24|MIL': [
    ['FC-DMx', 'hash'],
    ['FC-Mil', 'hash'],
  ],
  'Nightforce|NXS|5.5-22x56|MOA': [['MOAR', 'hash']],
  'Nightforce|SHV|4-14x56|MOA': [['MOAR', 'hash']],
  'Leupold|Mark 5HD|5-25x56|MIL': [
    ['PR2-MIL', 'tree'],
    ['TMR', 'hash'],
    ['Tremor 3', 'tree'],
    ['H59', 'tree'],
    ['CCH', 'hash'],
  ],
  'Leupold|Mark 5HD|5-25x56|MOA': [
    ['PR2-MOA', 'tree'],
    ['PR1-MOA', 'hash'],
  ],
  'Leupold|Mark 5HD|3.6-18x44|MIL': [
    ['PR2-MIL', 'tree'],
    ['Tremor 3', 'tree'],
    ['TMR', 'hash'],
  ],
  'Leupold|Mark 5HD|3.6-18x44|MOA': [
    ['PR2-MOA', 'tree'],
    ['PR1-MOA', 'hash'],
  ],
  'Leupold|Mark 5HD|7-35x56|MOA': [['PR2-MOA', 'tree']],
  'Leupold|Mark 4HD|1-4.5x24|MOA': [
    ['FireDot TMR', 'hash', { units: 'MIL' }],
    ['HPR-1', 'hash'],
  ],
  'Leupold|VX-Freedom|3-9x40|MOA': [['Duplex', 'duplex']],
  'Vortex|Razor HD Gen III|6-36x56|MIL': [['EBR-7D MRAD', 'tree']],
  'Vortex|Razor HD Gen III|6-36x56|MOA': [['EBR-7D MOA', 'tree']],
  'Vortex|Razor HD Gen III|1-10x24|MIL': [['EBR-9 MRAD', 'tree']],
  'Vortex|Strike Eagle|5-25x56|MIL': [['EBR-7C MRAD', 'tree']],
  'Vortex|Strike Eagle|5-25x56|MOA': [['EBR-7C MOA', 'tree']],
  'Vortex|Venom|5-25x56|MIL': [['EBR-7C MRAD', 'tree']],
  'Vortex|Venom|5-25x56|MOA': [['EBR-7C MOA', 'tree']],
  'Vortex|Viper PST Gen II|5-25x50|MIL': [['EBR-7C MRAD', 'tree']],
  'Vortex|Diamondback Tactical|6-24x50|MIL': [['EBR-2C MRAD', 'tree']],
  // A retailer gives the AR-BDC3's 1 MOA dot and 18 MOA horseshoe.
  'Vortex|Strike Eagle|1-8x24 (SFP)|MOA': [['AR-BDC3', 'bdc', { dot: 1, ring: 18 }]],
  'Vortex|Strike Eagle|1-6x24|MOA': [['AR-BDC3', 'bdc', { dot: 1, ring: 18 }]],
  'Vortex|Strike Eagle|1-8x24 FFP|MOA': [['EBR-8 MOA', 'tree']],
  // Vortex's JM-1 manual: 0.5 MOA dot, holdover marks at 2.4, 5.6, 9.5 and 14.6 MOA.
  'Vortex|Razor HD Gen II-E|1-6x24|MOA': [['JM-1 BDC', 'bdc', { dot: 0.5, marks: '2.4, 5.6, 9.5, 14.6' }]],
  'Trijicon|Tenmile|4.5-30x56|MIL': [['MRAD Precision Tree', 'tree']],
  'Zero Compromise|ZC527|5-27x56|MIL': [
    ['MPCT3', 'tree'],
    ['MPCT2', 'tree'],
    ['MPCT1', 'hash'],
  ],
  'Primary Arms|PLx|1-8x24 FFP|MIL': [['ACSS Griffin MIL M8', 'tree']],
  'Primary Arms|PLxC (compact)|1-8x24 FFP|MIL': [['ACSS Griffin MIL M8', 'tree']],
};

/** Every reticle the library knows, by name: { style, bdc, units }. */
export const RETICLE_INFO = Object.fromEntries(
  Object.values(RETICLES)
    .flat()
    .map(([name, style, x = {}]) => [
      name.toLowerCase(),
      { name, style, bdc: style === 'bdc' ? { dot: x.dot ?? '', ring: x.ring ?? '', arc: x.arc || '', marks: x.marks || '' } : null, units: x.units || '' },
    ]),
);

export function reticleInfo(name) {
  return (
    RETICLE_INFO[
      String(name || '')
        .trim()
        .toLowerCase()
    ] || null
  );
}

export const SCOPES = [
  ...RAW.map(([maker, model, mag, tubeMm, focalPlane, units, click, elev, source, note]) => {
    const top = Number(String(mag).match(/-(\d+(?:\.\d+)?)x/)?.[1]);
    return {
      kind: 'scope',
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
  }),
  ...RAW_DOTS.map(([maker, model, reticle, units, click, elev, source, note]) => ({
    kind: 'dot',
    maker,
    model,
    mag: '1x',
    tubeMm: null,
    focalPlane: 'FFP',
    units,
    click,
    elev,
    source,
    note: [reticle, note].filter(Boolean).join('. '),
    calibratedMag: '',
    dotMoa: Number(String(reticle).match(/(\d+(?:\.\d+)?) MOA dot/)?.[1]) || '',
    ringMoa: Number(String(reticle).match(/(\d+(?:\.\d+)?) MOA (?:ring|circle)/)?.[1]) || '',
  })),
  ...RAW_DIGITAL.map(([maker, model, mag, source, note]) => ({
    kind: 'digital',
    maker,
    model,
    mag,
    tubeMm: null,
    focalPlane: 'FFP',
    units: 'MOA',
    click: '',
    elev: null,
    source,
    note: `${note} DNT doesn't publish the zeroing step size, so turret units here only set the units your DOPE is saved in.`,
    calibratedMag: '',
  })),
].map((s, i) => ({ id: `s${i}`, ...s, reticles: (RETICLES[`${s.maker}|${s.model}|${s.mag}|${s.units}`] || []).map(([name, style]) => ({ name, style })) }));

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
export function searchScopes(query, limit = 30) {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return [];
  return SCOPES.filter((s) => {
    const alias = `${s.maker === 'Zero Compromise' ? 'zco' : ''} ${s.maker === 'Schmidt & Bender' ? 's&b sb' : ''} ${/^1-/.test(s.mag) ? 'lpvo' : ''} ${
      s.kind === 'dot'
        ? 'red dot reddot reflex holographic'
        : s.kind === 'digital'
          ? 'digital night vision nightvision nv day/night infrared ir'
          : `scope ${s.focalPlane} ${s.tubeMm}mm`
    }`;
    const hay = ` ${norm(`${s.maker} ${s.model} ${s.mag.replace(/x/g, ' x ')} ${s.mag} ${s.units} ${alias}`)} `;
    return words.every((w) => hay.includes(` ${w}`) || hay.includes(w.replace(/x$/, '')));
  }).slice(0, limit);
}

/** The optic fields a library entry fills in. */
export function opticFrom(s) {
  return {
    name: s.kind === 'dot' ? `${s.maker} ${s.model}` : `${s.maker} ${s.model} ${s.mag}`,
    dotMoa: s.dotMoa ?? '',
    ringMoa: s.ringMoa ?? '',
    turretUnits: s.units,
    clickValue: s.click,
    // A dot's size and rings are in MOA whatever the turret moves in.
    reticleUnits: s.kind === 'dot' || s.kind === 'digital' ? 'MOA' : s.units,
    focalPlane: s.focalPlane,
    calibratedMag: s.calibratedMag,
    maxElevation: s.elev ?? '',
    tubeMm: s.tubeMm ?? '',
    kind: s.kind,
    ...(s.kind === 'scope' ? reticleFields(s.reticles?.[0]?.name) : {}),
  };
}

/** The optic fields for a reticle the library knows (or a plain one). */
export function reticleFields(name) {
  const info = reticleInfo(name);
  return {
    reticle: info ? info.name : '',
    reticleStyle: info ? info.style : 'hash',
    bdcDot: info?.bdc?.dot ?? '',
    bdcRing: info?.bdc?.ring ?? '',
    bdcArc: info?.bdc?.arc ?? '',
    bdcMarks: info?.bdc?.marks ?? '',
    ...(info?.units ? { reticleUnits: info.units } : {}),
  };
}

/** A web search for a scope's spec sheet, for scopes not in the library. */
export function specSearchUrl(name) {
  const q = `${String(name).trim()} riflescope specifications elevation travel click value`;
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}

/** The reticles the library lists for a saved scope, matched by its name (and turret units). */
export function libraryReticlesFor(optic) {
  if (!optic?.name || optic.kind === 'dot' || optic.kind === 'digital') return [];
  const n = String(optic.name).trim().toLowerCase();
  const hits = SCOPES.filter((s) => s.kind === 'scope' && `${s.maker} ${s.model} ${s.mag}`.toLowerCase() === n);
  const same = hits.filter((s) => s.units === optic.turretUnits);
  const seen = new Set();
  return (same.length ? same : hits).flatMap((s) => s.reticles).filter((r) => !seen.has(r.name) && seen.add(r.name));
}

/**
 * Fill in the reticle of saved scopes (on the rifle and kept aside) that
 * the library sells with only one reticle. Returns the optics filled in.
 */
export function autoFillReticles(state) {
  const filled = [];
  for (const g of state?.guns || []) {
    for (const o of [g.optic, ...(g.altScopes || []).map((x) => x.optic)]) {
      if (!o || o.reticle) continue;
      const list = libraryReticlesFor(o);
      if (list.length !== 1) continue;
      Object.assign(o, reticleFields(list[0].name), { reticleAuto: true });
      filled.push(o);
    }
  }
  return filled;
}
