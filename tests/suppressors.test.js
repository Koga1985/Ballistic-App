import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPPRESSORS, searchSuppressors, suppressorByKey, suppressorFields, suppressorMismatch } from '../js/suppressors.js';
import { solve, trueMuzzleVelocity, fitMvBc } from '../js/solver.js';
import { cartridgeFor } from '../js/cartridges.js';
import { STANDARD } from '../js/atmosphere.js';
import { YD } from '../js/units.js';

test('every suppressor entry is complete, sourced and unique', () => {
  const keys = new Set();
  for (const c of SUPPRESSORS) {
    const label = `${c.maker} ${c.model}`;
    assert.ok(!keys.has(c.key), `duplicate ${label}`);
    keys.add(c.key);
    assert.ok([0.224, 0.308, 0.36, 0.458].includes(c.maxBore), `${label} bore ${c.maxBore}`);
    assert.match(c.lengthIn, /^\d+(\.\d+)?(–\d+(\.\d+)?)?$/, `${label} length`);
    for (const n of c.lengthIn.split('–').map(Number)) assert.ok(n > 3 && n < 12, `${label} length ${n}`);
    for (const n of c.weightOz.match(/\d+(\.\d+)?/g).map(Number)) assert.ok(n > 5 && n < 30, `${label} weight ${n}`);
    assert.ok(c.rating && c.mount, label);
    assert.match(c.source, /^https:\/\//, label);
  }
  assert.ok(SUPPRESSORS.length >= 20);
});

test('search finds cans by maker, model or caliber words', () => {
  assert.deepEqual(
    searchSuppressors('nomad').map((c) => c.model),
    ['Nomad-30', 'Nomad-Ti'],
  );
  assert.equal(searchSuppressors('ultra 9')[0].model, 'Ultra 9 (Gen2)');
  assert.equal(searchSuppressors('omega 36')[0].model, 'Omega 36M');
  assert.ok(searchSuppressors('5.56').every((c) => /5\.56/.test(c.rating)));
  assert.deepEqual(searchSuppressors(''), []);
  assert.deepEqual(searchSuppressors('no such can'), []);
});

test('caliber check: too-big bullets warn, smaller ones fit', () => {
  const can556 = suppressorFields(suppressorByKey('surefire-socom556-rc2'));
  const can30 = suppressorFields(suppressorByKey('dead-air-nomad-30'));
  const dia = (t) => cartridgeFor(t).diameter;
  assert.match(suppressorMismatch(can556, dia('308 Win')), /baffles/);
  assert.match(suppressorMismatch(can556, dia('6.5 Creedmoor')), /up to \.224/);
  assert.equal(suppressorMismatch(can556, dia('5.56 NATO')), null);
  assert.equal(suppressorMismatch(can30, dia('6.5 Creedmoor')), null);
  assert.equal(suppressorMismatch(can30, dia('300 BLK')), null);
  assert.equal(suppressorMismatch(can30, null), null); // unknown caliber: no warning
});

const gun = { sightHeight: 1.75, zeroRange: 100, twist: 8, twistDir: 'R' };
const load = { muzzleVelocity: 2700, bc: 0.3, dragModel: 'G7', weight: 140, diameter: 0.264, zeroRange: 100 };
const noWind = { windMph: 0, spinDrift: false, aeroJump: false };

test('a setup velocity change keeps the zero and shortens the drop', () => {
  const base = solve(gun, load, STANDARD, noWind, [100 * YD, 600 * YD]).rows;
  const fast = solve(gun, { ...load, mvChangeFps: 30 }, STANDARD, noWind, [100 * YD, 600 * YD]).rows;
  // Same bore angle (zeroed without the can): 100 yd barely moves, 600 needs less.
  assert.ok(Math.abs(fast[0].elevRad - base[0].elevRad) < 0.00005);
  assert.ok(fast[1].elevRad < base[1].elevRad - 0.00008, 'faster bullet, less elevation at 600');
  assert.ok(Math.abs(fast[0].velocityFps - base[0].velocityFps - 30) < 5);
});

test("truing from a can-on DOPE entry gives the load's own velocity", () => {
  // The "truth": 2700 fps load, +30 fps with the can on.
  const at = 700 * YD;
  const hit = solve(gun, { ...load, mvChangeFps: 30 }, STANDARD, noWind, [at]).rows[0].elevRad;
  const guess = { ...load, muzzleVelocity: 2600 };
  const withOffset = trueMuzzleVelocity(gun, { ...guess, mvChangeFps: 30 }, STANDARD, noWind, at, hit);
  const ignored = trueMuzzleVelocity(gun, guess, STANDARD, noWind, at, hit);
  assert.ok(Math.abs(withOffset - 2700) < 3, `own MV ${withOffset}`);
  assert.ok(ignored > 2720, 'ignoring the can would put its velocity into the load');

  const pts = [400, 800].map((yd) => ({
    rangeM: yd * YD,
    elevRad: solve(gun, { ...load, mvChangeFps: 30 }, STANDARD, noWind, [yd * YD]).rows[0].elevRad,
    env: STANDARD,
    shot: noWind,
    mvChangeFps: 30,
  }));
  const fit = fitMvBc(gun, guess, pts);
  assert.ok(Math.abs(fit.mv - 2700) < 5, `fit MV ${fit.mv}`);
});

test('Gemtech ONE and AB A10 Warthog are in the library', () => {
  const one = suppressorByKey('gemtech-one');
  const hog = suppressorByKey('ab-suppressor-a10-warthog-5-56');
  assert.equal(one.maxBore, 0.308);
  assert.equal(hog.maxBore, 0.224);
  assert.equal(searchSuppressors('warthog')[0], hog);
  assert.match(suppressorMismatch(suppressorFields(hog), 0.308), /baffles/);
});
