import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BULLETS, FACTORY, searchLibrary, loadFieldsFrom } from '../js/bullets.js';
import { solve } from '../js/solver.js';

test('every bullet has sane published numbers', () => {
  for (const b of BULLETS) {
    assert.ok([0.224, 0.243, 0.264, 0.284, 0.308, 0.338].includes(b.diameter), `${b.name} diameter`);
    assert.ok(b.weight > 40 && b.weight < 300);
    assert.ok(b.g1 > 0.2 && b.g1 < 1, `${b.weight} ${b.name} G1`);
    if (b.g7 !== null) {
      assert.ok(b.g7 > 0.15 && b.g7 < 0.5);
      // A G7 BC is roughly half the G1 for these shapes.
      const ratio = b.g1 / b.g7;
      assert.ok(ratio > 1.85 && ratio < 2.15, `${b.maker} ${b.weight} ${b.name} G1/G7 ratio ${ratio}`);
    }
  }
});

test('factory loads point at library bullets and plausible velocities', () => {
  for (const f of FACTORY) {
    assert.ok(BULLETS.includes(f.bullet));
    assert.ok(f.muzzleVelocity > 2400 && f.muzzleVelocity < 3200);
  }
});

test('search matches every word, ignores "gr", and finds factory ammo', () => {
  const r = searchLibrary('6.5 147 gr');
  assert.ok(r.length >= 2);
  assert.ok(r.every((x) => (x.bullet || x).weight === 147));
  assert.ok(searchLibrary('308 175 gold').some((x) => x.kind === 'factory' && x.muzzleVelocity === 2600));
  assert.ok(searchLibrary('berger 30').every((x) => x.maker === 'Berger'));
  assert.deepEqual(searchLibrary('   '), []);
  assert.deepEqual(searchLibrary('nonexistent bullet'), []);
});

test('filled-in load is solvable, using G7 when published and G1 otherwise', () => {
  const gun = { sightHeight: 1.5, zeroRange: 100, twist: 8 };
  const f = loadFieldsFrom(searchLibrary('6.5 creedmoor 140 match')[0]);
  assert.equal(f.dragModel, 'G7');
  assert.equal(f.bc, 0.326);
  assert.equal(f.muzzleVelocity, 2710);
  const res = solve(gun, f, { tempF: 59, pressureInHg: 29.92, humidity: 0 }, {}, [914.4]);
  assert.ok(res.rows[0].elevRad > 0);
  const smk = loadFieldsFrom(searchLibrary('sierra 168')[0]);
  assert.equal(smk.dragModel, 'G1');
  assert.equal(smk.bc, 0.462);
});
