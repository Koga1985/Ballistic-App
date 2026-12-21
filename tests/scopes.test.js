import test from 'node:test';
import assert from 'node:assert/strict';
import { SCOPES, searchScopes, opticFrom, specSearchUrl, scopeLabel } from '../js/scopes.js';

test('every scope entry is complete and sensible', () => {
  for (const s of SCOPES) {
    const label = scopeLabel(s);
    assert.ok(['MIL', 'MOA'].includes(s.units), label);
    assert.ok(['FFP', 'SFP'].includes(s.focalPlane), label);
    assert.ok([25.4, 30, 34, 35, 36].includes(s.tubeMm), label);
    if (s.units === 'MIL') assert.ok([0.05, 0.1, 0.2].includes(s.click), label);
    else assert.ok([0.125, 0.25, 0.5].includes(s.click), label);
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
