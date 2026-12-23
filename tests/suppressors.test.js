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
    assert.ok([0.224, 0.308, 0.36, 0.452, 0.458].includes(c.maxBore), `${label} bore ${c.maxBore}`);
    assert.match(c.lengthIn, /^\d+(\.\d+)?(–\d+(\.\d+)?)?$/, `${label} length`);
    for (const n of c.lengthIn.split('–').map(Number)) assert.ok(n > 3 && n < 12, `${label} length ${n}`);
    for (const n of c.weightOz.match(/\d+(\.\d+)?/g).map(Number)) assert.ok(n >= 2 && n < 30, `${label} weight ${n}`);
    assert.ok(c.rating && c.mount, label);
    assert.match(c.source, /^https:\/\//, label);
  }
  assert.ok(SUPPRESSORS.length >= 20);
});

test('search finds cans by maker, model or caliber words', () => {
  assert.deepEqual(
    searchSuppressors('nomad').map((c) => c.model),
    ['Nomad-30', 'Nomad-Ti', 'Nomad-L', 'Nomad LTi XC'],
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

test('progress: setup filter keeps first-round shots worked out on every shot', async () => {
  const { progressStats, shotSetups } = await import('../js/store.js');
  const at = (h) => `2026-12-01T${String(h).padStart(2, '0')}:00:00.000Z`;
  const gun = {
    loads: [{ id: 'l1' }],
    shots: [
      { id: 'a', at: at(8), date: '2026-12-01', cold: true, rangeM: 300, loadId: 'l1', hit: true, setup: 'Can on' },
      { id: 'b', at: at(9), date: '2026-12-01', rangeM: 300, loadId: 'l1', hit: false, setup: '' },
      { id: 'c', at: at(10), date: '2026-12-01', rangeM: 300, loadId: 'l1', hit: true, setup: 'Can on' },
    ],
  };
  assert.deepEqual(shotSetups(gun).sort(), ['', 'Can on']);
  const all = progressStats(gun);
  const can = progressStats(gun, { setup: 'Can on' });
  const bare = progressStats(gun, { setup: '' });
  assert.equal(all.firsts.shots, 1);
  assert.equal(can.firsts.shots, 1, 'the cold shot stays first-round inside the filter');
  assert.equal(bare.firsts.shots, 0, 'the follow-up with the can off is not first-round');
  const n = (p) => p.sessions.reduce((t, x) => t + x.shots, 0);
  assert.equal(n(can), 2);
  assert.equal(n(bare), 1);
});

test('hunting limits follow a setup velocity change', async () => {
  const { ethicalRange, pointBlank } = await import('../js/hunting.js');
  const hl = { ...load, minVelocity: 1800, minEnergy: 0 };
  const base = ethicalRange(gun, hl, STANDARD).yd;
  const fast = ethicalRange(gun, { ...hl, mvChangeFps: 50 }, STANDARD).yd;
  assert.ok(fast > base, `ethical range ${base} → ${fast}`);
  const pb0 = pointBlank(gun, load, STANDARD, 6).current.far;
  const pb1 = pointBlank(gun, { ...load, mvChangeFps: 50 }, STANDARD, 6).current.far;
  assert.ok(pb1 >= pb0, `point blank ${pb0} → ${pb1}`);
});

test('dopeNear: only DOPE from the setup picked now, unless asked', async () => {
  const { dopeNear, dopeSetup } = await import('../js/store.js');
  const gun = { zeroShifts: [{ id: 's1', name: 'Can on' }], activeShift: null, altScopes: [] };
  const l = {
    dope: [
      { id: 'a', rangeM: 500, elev: '4.0', setup: { name: 'Can on', upIn: 0.8 } },
      { id: 'b', rangeM: 600, elev: '5.1', setup: null },
    ],
  };
  assert.equal(dopeNear(l, 500, 2, gun), null, 'can-on DOPE hidden when shooting as zeroed');
  assert.equal(dopeNear(l, 500, 2, gun, { anySetup: true }).id, 'a');
  assert.equal(dopeNear(l, 600, 2, gun).id, 'b');
  gun.activeShift = 's1';
  assert.equal(dopeNear(l, 500, 2, gun).id, 'a');
  assert.equal(dopeNear(l, 600, 2, gun), null);
  assert.equal(dopeNear(l, 600, 2).id, 'b', 'without a rifle, no filtering');
  assert.equal(dopeSetup(l.dope[0]), 'Can on');
  assert.equal(dopeSetup(l.dope[1]), '');
});

test('the bigger library covers rimfire and big-bore cans, with the right bore checks', () => {
  assert.ok(SUPPRESSORS.length >= 35);
  const byKey = (q) => searchSuppressors(q)[0];
  assert.equal(byKey('sparrow').maxBore, 0.224);
  assert.equal(byKey('mustang22').maxBore, 0.224);
  assert.equal(byKey('primal').maxBore, 0.458);
  // A 22 LR can is not for a 308; a 458 can takes 458 SOCOM and 8.6 BLK.
  assert.ok(suppressorMismatch({ ...byKey('sparrow'), name: 'Sparrow 22' }, 0.308));
  assert.equal(suppressorMismatch({ ...byKey('primal'), name: 'Primal' }, 0.458), null);
  assert.equal(suppressorMismatch({ ...byKey('primal'), name: 'Primal' }, 0.338), null);
  assert.equal(suppressorMismatch({ ...byKey('obsidian45'), name: 'Obsidian45' }, 0.452), null);
  assert.ok(suppressorMismatch({ ...byKey('obsidian45'), name: 'Obsidian45' }, 0.458));
});
