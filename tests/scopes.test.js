import test from 'node:test';
import assert from 'node:assert/strict';
import { bdcPhrase, bdcPoints, parseMarks, reticleSvg } from '../js/reticle.js';
import { SCOPES, searchScopes, opticFrom, specSearchUrl, scopeLabel } from '../js/scopes.js';

test('every scope entry is complete and sensible', () => {
  for (const s of SCOPES) {
    const label = scopeLabel(s);
    assert.ok(['MIL', 'MOA'].includes(s.units), label);
    assert.ok(['FFP', 'SFP'].includes(s.focalPlane), label);
    assert.ok(['scope', 'dot', 'digital'].includes(s.kind), label);
    if (s.kind === 'dot') assert.ok(s.tubeMm === null && s.mag === '1x', label);
    else if (s.kind === 'digital') assert.ok(s.tubeMm === null && s.click === '' && s.elev === null, `${label}: no unpublished numbers`);
    else assert.ok([25.4, 30, 34, 35, 36].includes(s.tubeMm), label);
    if (s.kind === 'digital') continue;
    if (s.units === 'MIL') assert.ok([0.05, 0.1, 0.2].includes(s.click), label);
    else assert.ok([0.125, 0.25, 0.5, ...(s.kind === 'dot' ? [1] : [])].includes(s.click), label);
    if (s.elev !== null) {
      assert.ok(s.elev > 10 && s.elev < (s.units === 'MIL' ? 50 : 170), `${label} elevation ${s.elev}`);
    }
    if (s.focalPlane === 'SFP') assert.ok(s.calibratedMag > 1, `${label} needs a calibrated power`);
    assert.match(s.source, /^https:\/\//, label);
  }
});

test('MIL and MOA versions of one scope agree on travel', () => {
  for (const mil of SCOPES.filter((s) => s.units === 'MIL' && s.elev)) {
    const moa = SCOPES.find((s) => s.units === 'MOA' && s.maker === mil.maker && s.model === mil.model && s.mag === mil.mag && s.elev);
    if (!moa) continue;
    const ratio = moa.elev / (mil.elev * 3.438);
    assert.ok(ratio > 0.9 && ratio < 1.1, `${mil.model} ${mil.mag}: ${mil.elev} MIL vs ${moa.elev} MOA`);
  }
});

test('search finds the Sig Tango-DMR and fills the optic', () => {
  const r = searchScopes('sig sauer tango dmr 3-18');
  assert.equal(r.length, 2);
  const mil = r.find((s) => s.units === 'MIL');
  assert.deepEqual(opticFrom(mil), {
    name: 'Sig Sauer Tango-DMR 3-18x44',
    turretUnits: 'MIL',
    clickValue: 0.1,
    reticleUnits: 'MIL',
    focalPlane: 'FFP',
    calibratedMag: '',
    maxElevation: 45,
    tubeMm: 34,
    kind: 'scope',
    dotMoa: '',
    ringMoa: '',
    reticle: 'MRAD Milling 2.0',
    reticleStyle: 'hash',
    bdcDot: '',
    bdcRing: '',
    bdcArc: '',
    bdcMarks: '',
  });
  assert.equal(searchScopes('dmr moa')[0].click, 0.25);
  assert.ok(searchScopes('zco').length >= 1);
  assert.ok(searchScopes('lpvo').every((s) => s.mag.startsWith('1-')));
  assert.deepEqual(searchScopes('no such scope xyz'), []);
});

test('unknown elevation travel is left blank, not guessed', () => {
  const razor = searchScopes('razor 6-36 mil')[0];
  assert.equal(razor.elev, null);
  assert.equal(opticFrom(razor).maxElevation, '');
});

test('spec lookup link is a web search for the name', () => {
  const u = new URL(specSearchUrl('Sig Sauer Tango-DMR 3-18x44'));
  assert.equal(u.hostname, 'www.google.com');
  assert.match(u.searchParams.get('q'), /^Sig Sauer Tango-DMR 3-18x44 riflescope specifications/);
});

test('red dots are in the library, with MOA holds and no tube or magnification', () => {
  const dots = searchScopes('red dot');
  assert.ok(dots.length >= 15 && dots.every((s) => s.kind === 'dot'));
  for (const q of ['aimpoint', 'eotech exps3', 'holosun 510c', 'trijicon mro', 'romeo5', 'sparc'])
    assert.ok(
      searchScopes(q).some((s) => s.kind === 'dot'),
      q,
    );
  const mro = opticFrom(searchScopes('trijicon mro')[0]);
  assert.equal(mro.name, 'Trijicon MRO');
  assert.equal(mro.clickValue, 0.5);
  assert.equal(mro.maxElevation, 70);
  assert.equal(mro.tubeMm, '');
  assert.equal(mro.kind, 'dot');
  assert.equal(opticFrom(searchScopes('compm5')[0]).reticleUnits, 'MOA');
  assert.ok(!searchScopes('lpvo').some((s) => s.kind === 'dot'));
});

test('red dots carry their dot and ring size; the DNT ZULUS HD is a digital scope', () => {
  const eo = searchScopes('eotech exps3')[0];
  assert.equal(opticFrom(eo).dotMoa, 1);
  assert.equal(opticFrom(eo).ringMoa, 68);
  const mro = searchScopes('trijicon mro')[0];
  assert.equal(opticFrom(mro).dotMoa, 2);
  assert.equal(opticFrom(mro).ringMoa, '');
  const z = searchScopes('zulus');
  assert.deepEqual(
    z.map((s) => `${s.model} ${s.mag}`),
    ['ZULUS HD V2 3-12x', 'ZULUS HD V2 5-20x', 'ZULUS HD V2 LRF 3-12x'],
  );
  assert.ok(searchScopes('dnt night vision').length === 3);
  const o = opticFrom(z[0]);
  assert.equal(o.kind, 'digital');
  assert.equal(o.name, 'DNT Optics ZULUS HD V2 3-12x');
  assert.equal(o.clickValue, '');
  assert.equal(o.maxElevation, '');
});

test('scopes carry the reticles they are sold with, and their style', () => {
  const msr = searchScopes('tango msr')[0];
  assert.deepEqual(msr.reticles, [{ name: 'MSR BDC6', style: 'bdc' }]);
  const o = opticFrom(msr);
  assert.equal(o.reticleStyle, 'bdc');
  assert.equal(o.bdcDot, 1);
  assert.equal(o.bdcRing, 10.85);
  assert.equal(o.bdcMarks, '', "Sig's holdover marks are not published online: left for the manual");
  assert.equal(opticFrom(searchScopes('strike eagle 5-25 mil')[0]).reticle, 'EBR-7C MRAD');
  assert.equal(opticFrom(searchScopes('strike eagle 5-25 mil')[0]).reticleStyle, 'tree');
  assert.equal(opticFrom(searchScopes('vx-freedom')[0]).reticleStyle, 'duplex');
  // The FireDot TMR is a MIL reticle in a MOA-turret scope.
  const m4 = opticFrom(searchScopes('mark 4hd')[0]);
  assert.equal(m4.turretUnits, 'MOA');
  assert.equal(m4.reticleUnits, 'MIL');
  // A scope with no confirmed list gets a plain style to change.
  assert.equal(opticFrom(searchScopes('kahles')[0]).reticle, '');
  for (const s of SCOPES) for (const r of s.reticles) assert.ok(['hash', 'tree', 'bdc', 'duplex'].includes(r.style), r.name);
});

test('BDC holds name the mark to use', () => {
  const jm1 = { dot: 0.5, marks: '2.4, 5.6, 9.5, 14.6' };
  assert.deepEqual(parseMarks('14.6 2.4,5.6; 9.5 x'), [2.4, 5.6, 9.5, 14.6]);
  assert.equal(bdcPoints(jm1).length, 5);
  assert.equal(bdcPhrase(jm1, 0.1), 'Center on the target.');
  assert.equal(bdcPhrase(jm1, 5.5), 'Put the target on the holdover mark 2.');
  assert.equal(bdcPhrase(jm1, 7.55), 'Put the target between the holdover mark 2 and the holdover mark 3, 50% of the way down.');
  assert.match(bdcPhrase(jm1, 18), /Past the holdover mark 4/);
  assert.equal(bdcPhrase({ dot: 1, ring: 10.85, arc: 'lower' }, 5.4), 'Put the target on the bottom of the horseshoe.');
  assert.equal(bdcPhrase({}, 3), '');
  // Every style draws.
  for (const style of ['hash', 'tree', 'bdc', 'duplex']) assert.match(reticleSvg({ units: 'MOA', elev: 4, wind: 1, style, bdc: jm1 }), /^<svg/);
  assert.ok((reticleSvg({ units: 'MIL', elev: 2, wind: 0, style: 'tree' }).match(/rt-dot/g) || []).length > 6, 'tree has wind dots');
});

test('BDC card marks are short, and saved scopes get their reticle', async () => {
  const { bdcShort } = await import('../js/reticle.js');
  const { autoFillReticles, libraryReticlesFor } = await import('../js/scopes.js');
  const jm1 = { dot: 0.5, marks: '2.4, 5.6, 9.5, 14.6' };
  assert.deepEqual(
    [0, 2.4, 4, 7.5, 16].map((v) => bdcShort(jm1, v)),
    ['center', '#1', '#1–2', '#2–3', '#4+'],
  );
  assert.equal(bdcShort({ dot: 1, ring: 10.85, marks: '9' }, 7), 'shoe–#1');
  assert.equal(bdcShort({}, 4), '');
  // One reticle in the library: filled in. Several: left for the shooter.
  const msr = { name: 'Sig Sauer Tango-MSR 1-6x24', turretUnits: 'MOA', kind: 'scope', reticle: '' };
  const dmr = { name: 'Sig Sauer Tango-DMR 3-18x44', turretUnits: 'MIL', kind: 'scope', reticle: '' };
  const kept = { name: 'Vortex Venom 5-25x56', turretUnits: 'MIL', kind: 'scope', reticle: '' };
  const mine = { name: 'Sig Sauer Tango-MSR 1-6x24', turretUnits: 'MOA', kind: 'scope', reticle: 'My own' };
  const st = { guns: [{ optic: msr, altScopes: [{ optic: kept }] }, { optic: dmr, altScopes: [] }, { optic: mine }] };
  assert.equal(autoFillReticles(st).length, 2);
  assert.equal(msr.reticle, 'MSR BDC6');
  assert.equal(msr.reticleStyle, 'bdc');
  assert.equal(msr.reticleAuto, true);
  assert.equal(kept.reticle, 'EBR-7C MRAD', 'a kept scope is filled in too');
  assert.equal(dmr.reticle, '', 'two reticles: not guessed');
  assert.equal(libraryReticlesFor(dmr).length, 2);
  assert.equal(mine.reticle, 'My own', 'a reticle you typed is kept');
});

test('a BDC hold can be typed as a number or a mark', async () => {
  const { bdcParseHold } = await import('../js/reticle.js');
  const b = { dot: 1, ring: 10.85, marks: '9, 13.5, 18.5' };
  assert.equal(bdcParseHold(b, '6.9'), 6.9);
  assert.equal(bdcParseHold(b, '-1'), -1);
  assert.equal(bdcParseHold(b, 'center'), 0);
  assert.equal(bdcParseHold(b, 'dot'), 0.5);
  assert.equal(bdcParseHold(b, 'Shoe'), 5.425);
  assert.equal(bdcParseHold(b, '#2'), 13.5);
  assert.equal(bdcParseHold(b, 'mark 3'), 18.5);
  assert.ok(Number.isNaN(bdcParseHold(b, '#7')));
  assert.ok(Number.isNaN(bdcParseHold(b, 'banana')));
  assert.ok(Number.isNaN(bdcParseHold(b, '')));
});

test('Sig Tango-MSR 1-10x28 is in the library', () => {
  const e = searchScopes('tango msr 1-10')[0];
  const o = opticFrom(e);
  assert.equal(o.name, 'Sig Sauer Tango-MSR 1-10x28');
  assert.equal(o.tubeMm, 34);
  assert.equal(o.focalPlane, 'SFP');
  assert.equal(o.calibratedMag, 10);
  assert.equal(o.turretUnits, 'MOA');
  assert.equal(o.clickValue, 0.5);
  assert.equal(o.maxElevation, 100);
  assert.equal(o.reticle, 'MSR BDC10');
  assert.equal(o.reticleStyle, 'bdc');
  assert.equal(o.bdcMarks, '', 'not published online: from the manual');
  // The 1-6 is still found on its own.
  assert.equal(opticFrom(searchScopes('tango msr 1-6')[0]).reticle, 'MSR BDC6');
});
