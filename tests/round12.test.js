import test from 'node:test';
import assert from 'node:assert/strict';
import { learnedLoss, estimateMv } from '../js/cartridges.js';
import { solve, zeroedWith } from '../js/solver.js';
import { YD } from '../js/units.js';

const env = { tempF: 59, pressureInHg: 29.92, humidity: 50 };

test("learned barrel loss comes from this rifle's chronographed factory loads", () => {
  const gun = {
    barrelLength: 16,
    loads: [
      { id: 'a', name: 'A', mvSource: 'chrono', boxVelocity: 3165, boxBarrelIn: 24, muzzleVelocity: 2965 }, // 25 fps/in
      { id: 'b', name: 'B', mvSource: 'measured', boxVelocity: 2950, boxBarrelIn: 24, muzzleVelocity: 2710 }, // 30 fps/in
      { id: 'c', name: 'C', mvSource: 'estimate', boxVelocity: 3020, boxBarrelIn: 24, muzzleVelocity: 2780 }, // not measured
      { id: 'd', name: 'D', mvSource: 'chrono', boxVelocity: 2290, boxBarrelIn: '', muzzleVelocity: 2200 }, // no test barrel
      { id: 'e', name: 'E', mvSource: 'chrono', boxVelocity: 3000, boxBarrelIn: 24, muzzleVelocity: 3100 }, // faster: implausible
    ],
  };
  const L = learnedLoss(gun);
  assert.equal(L.n, 2);
  assert.equal(L.perInch, 27.5);
  assert.equal(estimateMv({ boxMv: 3020, boxBarrelIn: 24, gunBarrelIn: 16, caliber: '5.56', perInchOverride: L.perInch }).mv, 3020 - 8 * 28);
  assert.equal(learnedLoss({ barrelLength: '', loads: gun.loads }), null, 'needs the barrel length');
  assert.equal(learnedLoss({ barrelLength: 23, loads: gun.loads }), null, 'too close to the test barrel');
});

test('a load on another load’s zero uses that bore angle plus its measured impact', () => {
  const sup = { id: 'a', weight: 110, diameter: 0.308, dragModel: 'G1', bc: 0.29, muzzleVelocity: 2200, zeroRange: 100 };
  const sub = { id: 'b', weight: 200, diameter: 0.308, dragModel: 'G1', bc: 0.56, muzzleVelocity: 1050, zeroWith: 'a', zeroWithUpIn: 2 };
  const gun = { sightHeight: 2.6, zeroRange: 100, twist: 7, loads: [sup, sub] };
  const zw = zeroedWith(gun, sub, env);
  assert.equal(zw.zeroLoad, sup);
  assert.deepEqual(zw.shift, { upIn: 2, rightIn: 0 });
  assert.equal(zw.load.boreAngleRad, solve(gun, sup, env, { windMph: 0 }, [100 * YD]).boreAngle);
  // Subsonic on a supersonic zero hits well low at 100 yd: holds are up.
  const r100 = solve(gun, zw.load, env, { windMph: 0, spinDrift: false }, [100 * YD]).rows[0];
  const own = solve(gun, sub, env, { windMph: 0, spinDrift: false }, [100 * YD]).rows[0];
  assert.ok(r100.elevRad > 0.002, `on super zero ${r100.elevRad}`);
  assert.ok(Math.abs(own.elevRad) < 0.0002, 'its own 100 yd zero is ~0 at 100');
  assert.equal(zeroedWith(gun, sup, env), null, 'its own zero');
  assert.equal(zeroedWith(gun, { ...sub, zeroWith: 'missing' }, env), null, 'zero load deleted');
  assert.equal(zeroedWith(gun, { ...sub, zeroWith: 'b' }, env), null, 'not itself');
});
