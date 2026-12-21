// Turret limits in speech, cold-bore offsets, ammo temperature.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';
import { solve } from '../js/solver.js';
import { spokenSolution } from '../js/voice.js';
import { YD } from '../js/units.js';

const gun = { sightHeight: 1.5, zeroRange: 100, twist: 8 };
const load = { weight: 143, diameter: 0.264, dragModel: 'G7', bc: 0.315, muzzleVelocity: 2700, mvTempF: 59, mvTempSensitivity: 1.5 };
const env = { tempF: 59, pressureInHg: 29.92, humidity: 50 };
const shot = { windMph: 0, windFromDeg: 90 };

test('ammo temperature drives muzzle velocity, the air still drives drag', () => {
  const plain = solve(gun, load, env, shot, [800 * YD]);
  const hotAmmo = solve(gun, load, { ...env, ammoTempF: 99 }, shot, [800 * YD]);
  assert.equal(Math.round(plain.muzzleVelocityFps), 2700);
  assert.equal(Math.round(hotAmmo.muzzleVelocityFps), 2760); // +40 °F × 1.5 fps/°F
  assert.equal(plain.air.densityAltitudeFt, hotAmmo.air.densityAltitudeFt);
  assert.ok(hotAmmo.rows[0].elevRad < plain.rows[0].elevRad, 'faster bullet needs less elevation');
  const nan = solve(gun, load, { ...env, ammoTempF: NaN }, shot, [800 * YD]);
  assert.equal(Math.round(nan.muzzleVelocityFps), 2700, 'blank ammo temp uses the air');
});

test('cold-bore offset: average of measured cold shots, counting a correction already applied', () => {
  const g = store.newGun();
  const day = (d) => new Date(`2026-11-${String(d).padStart(2, '0')}T09:00:00`);
  assert.equal(store.coldBoreOffset(g), null);
  const a = store.recordShot(g, { hit: true, rangeM: 300 }, day(1));
  assert.ok(a.cold);
  a.offUpRad = 0.0003;
  a.offRightRad = -0.0001;
  store.recordShot(g, { hit: true, rangeM: 300 }, day(1)); // warm shot, ignored
  assert.equal(store.coldBoreNow(g, day(2)), null, 'one shot is not enough');
  const b = store.recordShot(g, { hit: true, rangeM: 300 }, day(2));
  b.offUpRad = 0.0001;
  b.offRightRad = -0.0001;
  const off = store.coldBoreOffset(g);
  assert.equal(off.n, 2);
  assert.ok(Math.abs(off.upRad - 0.0002) < 1e-12);
  assert.ok(Math.abs(off.rightRad + 0.0001) < 1e-12);
  assert.ok(store.coldBoreNow(g, day(3)), 'applies to the first shot of a new day');
  assert.equal(store.coldBoreNow(g, day(2)), null, 'not after today’s first shot');
  g.coldBoreApply = false;
  assert.equal(store.coldBoreNow(g, day(3)), null, 'can be turned off');
  g.coldBoreApply = true;
  // A third shot fired with the 0.2 mil correction in, landing 0.1 mil high: the full shift was 0.3.
  const c = store.recordShot(g, { hit: true, rangeM: 300, coldUpRad: 0.0002, coldRightRad: -0.0001 }, day(3));
  c.offUpRad = 0.0001;
  c.offRightRad = 0;
  assert.ok(Math.abs(store.coldBoreOffset(g).upRad - 0.0002333333) < 1e-9);
});

test('spoken solution past the turret: dial the top, then hold the rest', () => {
  const t = spokenSolution({ range: 1400, rangeUnit: 'yd', units: 'MIL', elev: 29, elevClicks: 290, wind: 0, windClicks: 0, overHold: 2.4, overUnits: 'MIL' });
  assert.match(t, /Up 29 mils, top of the turret\. Then hold over 2\.4 more mils/);
  assert.doesNotMatch(t, /290 clicks/);
});

test('field-test marks survive a reload and backups', () => {
  const s = store.normalize({ guns: [], fieldTest: { compass: { status: 'fail', note: 'off by 10°' } } });
  assert.equal(s.fieldTest.compass.status, 'fail');
  assert.deepEqual(store.normalize(null).fieldTest, {});
});
