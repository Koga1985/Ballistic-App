import test from 'node:test';
import assert from 'node:assert/strict';
import { cartridgeFor, diameterMismatch, estimateMv, mvUnconfirmed, defaultCardRange, sameCartridge } from '../js/cartridges.js';
import { FACTORY, factoryFor, loadFieldsFrom } from '../js/bullets.js';
import { zeroCrossings } from '../js/hunting.js';

test('rifle caliber text maps to a cartridge', () => {
  const cases = {
    '6.5 Creedmoor': '6.5 Creedmoor',
    '6.5CM': '6.5 Creedmoor',
    '.308 Win': '308 Win',
    '7.62x51': '308 Win',
    '5.56 NATO': '5.56 NATO',
    '223 Wylde': '5.56 NATO',
    '300 BLK': '300 Blackout',
    '300 AAC Blackout': '300 Blackout',
    '350 Legend': '350 Legend',
    '6mm ARC': '6mm ARC',
    '300 Win Mag': '300 Win Mag',
    '6.5 PRC': '6.5 PRC',
    '22 LR': '22 LR',
    '.22 Long Rifle': '22 LR',
    '17 HMR': '17 HMR',
    '10mm Auto': '10mm Auto',
    '22 ARC': '22 ARC',
    '338 ARC': '338 ARC',
    '7.62x39': '7.62x39',
    '6.8 SPC': '6.8 SPC',
    '6.8mm Rem SPC': '6.8 SPC',
    '400 Legend': '400 Legend',
    '458 SOCOM': '458 SOCOM',
    '8.6 BLK': '8.6 Blackout',
    '8.6 Blackout': '8.6 Blackout',
    '224 Valkyrie': '224 Valkyrie',
    '6.5 Grendel': '6.5 Grendel',
    '22 Creedmoor': '22 Creedmoor',
    '243 Win': '243 Win',
    '270 Win': '270 Win',
    '30-06 Springfield': '30-06',
    '450 Bushmaster': '450 Bushmaster',
  };
  for (const [text, name] of Object.entries(cases)) assert.equal(cartridgeFor(text)?.name, name, text);
  assert.equal(cartridgeFor('my rifle'), null);
  assert.equal(cartridgeFor(''), null);
  assert.ok(sameCartridge(cartridgeFor('5.56'), '223 Rem'));
});

test("every factory cartridge in the library is recognised, with the library's bullet diameter", () => {
  for (const name of new Set(FACTORY.map((f) => f.cartridge))) {
    if (name === '223 Rem') continue; // listed under 5.56 NATO
    const list = factoryFor(name);
    assert.ok(list.length, `${name} has factory loads`);
    const c = cartridgeFor(name);
    for (const f of list) assert.ok(Math.abs(f.bullet.diameter - c.diameter) < 0.004, `${f.line} diameter ${f.bullet.diameter} vs ${c.diameter}`);
  }
});

test('a bullet that does not fit the rifle is flagged', () => {
  assert.deepEqual(diameterMismatch({ caliber: '350 Legend' }, { diameter: 0.308 }), { cartridge: '350 Legend', want: 0.357, have: 0.308 });
  assert.equal(diameterMismatch({ caliber: '308 Win' }, { diameter: 0.308 }), null);
  assert.equal(diameterMismatch({ caliber: '300 BLK' }, { diameter: '0.308' }), null);
  assert.equal(diameterMismatch({ caliber: 'wildcat' }, { diameter: 0.308 }), null, 'unknown caliber: no warning');
  assert.equal(diameterMismatch({ caliber: '308' }, { diameter: '' }), null, 'no diameter: no warning');
});

test('box velocity is estimated for the barrel length', () => {
  const m193 = estimateMv({ boxMv: 3180, boxBarrelIn: 24, gunBarrelIn: 16, caliber: '5.56 NATO' });
  assert.equal(m193.mv, 3180 - 8 * 30);
  assert.equal(estimateMv({ boxMv: 2700, boxBarrelIn: 24, gunBarrelIn: 26, caliber: '308' }).mv, 2750, 'longer barrel: faster');
  assert.equal(estimateMv({ boxMv: 1050, boxBarrelIn: 16, gunBarrelIn: 9, caliber: '300 BLK', subsonic: true }), null, 'subsonic: unchanged');
  assert.equal(estimateMv({ boxMv: 2290, boxBarrelIn: 0, gunBarrelIn: 16, caliber: '300 BLK' }), null, 'unknown test barrel');
  assert.equal(estimateMv({ boxMv: 2700, boxBarrelIn: 24, gunBarrelIn: 24.2, caliber: '308' }), null, 'same length');
  assert.equal(estimateMv({ boxMv: 2700, boxBarrelIn: 24, gunBarrelIn: '', caliber: '308' }), null, 'no barrel length');
  assert.ok(estimateMv({ boxMv: 2700, boxBarrelIn: 24, gunBarrelIn: 20, caliber: 'wildcat' }).guessed);
});

test('velocity counts as unconfirmed until chronographed, trued or marked measured', () => {
  assert.ok(mvUnconfirmed({ mvSource: 'box' }));
  assert.ok(mvUnconfirmed({ mvSource: 'estimate' }));
  for (const s of ['chrono', 'trued', 'manual', 'measured']) assert.ok(!mvUnconfirmed({ mvSource: s }), s);
  assert.ok(mvUnconfirmed({ chrono: [], truing: [] }), 'older load, nothing done');
  assert.ok(!mvUnconfirmed({ chrono: [{ avg: 2700 }], truing: [] }), 'older load with a chrono session');
  assert.ok(!mvUnconfirmed({ chrono: [], truing: [{ kind: 'mv' }] }), 'older load that was trued');
});

test('range card span suits the load', () => {
  assert.deepEqual(defaultCardRange(true, null), { from: 25, to: 300, step: 25 });
  assert.deepEqual(defaultCardRange(false, 380), { from: 25, to: 300, step: 25 });
  assert.deepEqual(defaultCardRange(false, 640), { from: 50, to: 600, step: 50 });
  assert.deepEqual(defaultCardRange(false, 1180), { from: 100, to: 1100, step: 100 });
  assert.deepEqual(defaultCardRange(false, null), { from: 100, to: 1500, step: 100 });
});

test('zero crossings: a 50 yd AR zero crosses again near 200 yd', () => {
  const env = { tempF: 59, pressureInHg: 29.92, humidity: 50 };
  const ar = { sightHeight: 2.6, zeroRange: 50, twist: 7 };
  const m193 = { weight: 55, diameter: 0.224, dragModel: 'G1', bc: 0.246, muzzleVelocity: 2940 };
  const c50 = zeroCrossings(ar, m193, env, 50);
  assert.ok(Math.abs(c50.near - 50) < 1, `near ${c50.near}`);
  assert.ok(c50.far > 180 && c50.far < 230, `far ${c50.far}`);
  // ...and zeroing at that far point gives the near one back.
  const back = zeroCrossings(ar, m193, env, Math.round(c50.far));
  assert.ok(Math.abs(back.near - 50) < 3, `back near ${back.near}`);
  assert.ok(c50.peak.inches > 1 && c50.peak.inches < 3);
});

test('library factory entries give a load with the box velocity and its test barrel', () => {
  const f = factoryFor('5.56 NATO').find((x) => /M193/.test(x.line));
  const fields = loadFieldsFrom(f);
  assert.equal(fields.diameter, 0.224);
  assert.ok(fields.muzzleVelocity > 3000);
});

test('rimfire and pistol cartridges: no barrel-length guess, and shorter range cards', () => {
  // 10mm box numbers are from a 5 in pistol barrel; a carbine gains by no set amount.
  assert.equal(estimateMv({ boxMv: 1275, boxBarrelIn: 5, gunBarrelIn: 16, caliber: '10mm Auto' }), null);
  assert.equal(estimateMv({ boxMv: 1235, boxBarrelIn: 18, gunBarrelIn: 22, caliber: '22 LR' }), null);
  // A centerfire rifle still gets its estimate.
  assert.ok(estimateMv({ boxMv: 2700, boxBarrelIn: 24, gunBarrelIn: 16, caliber: '308 Win' }).mv < 2700);
  assert.deepEqual(defaultCardRange(false, 60, '22 LR'), { from: 25, to: 200, step: 25 });
  assert.deepEqual(defaultCardRange(false, 150, '10mm Auto'), { from: 25, to: 200, step: 25 });
  assert.deepEqual(defaultCardRange(false, 250, '17 HMR'), { from: 25, to: 300, step: 25 });
  assert.deepEqual(defaultCardRange(true, null, '22 LR'), { from: 25, to: 200, step: 25 });
  assert.deepEqual(defaultCardRange(false, 1000, '308 Win'), defaultCardRange(false, 1000));
});
