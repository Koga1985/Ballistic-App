import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve, trueMuzzleVelocity, millerStability, muzzleVelocityFps } from '../js/solver.js';
import { airProperties, densityAltitudeFt, stationFromSeaLevel, standardAt } from '../js/atmosphere.js';
import { YD, IN } from '../js/units.js';

const gun = { sightHeight: 1.5, zeroRange: 100, twist: 8, twistDir: 'R' };
const load = { weight: 140, diameter: 0.264, length: 1.37, dragModel: 'G7', bc: 0.326, muzzleVelocity: 2710 };
const std = { tempF: 59, pressureInHg: 29.92, humidity: 0 };
const yards = (...ys) => ys.map((y) => y * YD);

// Reference: py_ballisticcalc 2.1.0, same rifle and load, same air.
// [yards, height (in), velocity (fps)]
const REFERENCE = [
  [200, -3.77, 2433],
  [300, -13.41, 2301],
  [500, -53.21, 2050],
  [700, -126.29, 1814],
  [1000, -319.47, 1485],
];

test('drop and velocity match py_ballisticcalc', () => {
  const res = solve(gun, load, std, { spinDrift: false }, yards(...REFERENCE.map((r) => r[0])));
  REFERENCE.forEach(([yd, h, v], i) => {
    const row = res.rows[i];
    assert.ok(Math.abs(row.dropM / IN - h) < 0.15, `${yd} yd drop ${row.dropM / IN} vs ${h}`);
    assert.ok(Math.abs(row.velocityFps - v) < 3, `${yd} yd velocity ${row.velocityFps} vs ${v}`);
  });
});

test('10 mph crosswind drift and spin drift match py_ballisticcalc at 1000 yd', () => {
  const [noSpin] = solve(gun, load, std, { windMph: 10, windFromDeg: 270, spinDrift: false }, yards(1000)).rows;
  // Wind from 9 o'clock pushes right: reference 68.5 in.
  assert.ok(Math.abs(noSpin.windM / IN - 68.5) < 0.5, `${noSpin.windM / IN}`);
  const [spin] = solve(gun, load, std, { windMph: 10, windFromDeg: 270, spinDrift: true }, yards(1000)).rows;
  // Reference with spin drift: 76.07 in.
  assert.ok(Math.abs(spin.windM / IN - 76.07) < 0.8, `${spin.windM / IN}`);
});

test('bullet is on the line of sight at the zero range', () => {
  const [row] = solve(gun, load, std, {}, yards(100)).rows;
  assert.ok(Math.abs(row.dropM) < 0.001);
  assert.ok(Math.abs(row.elevRad) < 1e-5);
});

test('hold directions: dial up at long range; wind from the right drifts left, so correct right', () => {
  const [row] = solve(gun, load, std, { windMph: 10, windFromDeg: 90, spinDrift: false }, yards(600)).rows;
  assert.ok(row.elevRad > 0, 'long shot needs up');
  assert.ok(row.windM < 0, "wind from 3 o'clock pushes left");
  assert.ok(row.windRad > 0, 'so the correction is right');
});

test('thinner air means less drop', () => {
  const [sea] = solve(gun, load, std, {}, yards(800)).rows;
  const [high] = solve(gun, load, { tempF: 59, pressureInHg: 24.9, humidity: 0 }, {}, yards(800)).rows;
  assert.ok(high.elevRad < sea.elevRad);
});

test('uphill or downhill shot needs less elevation than level', () => {
  const [level] = solve(gun, load, std, {}, yards(600)).rows;
  const [up] = solve(gun, load, std, { lookAngleDeg: 20 }, yards(600)).rows;
  const [down] = solve(gun, load, std, { lookAngleDeg: -20 }, yards(600)).rows;
  assert.ok(up.elevRad < level.elevRad && down.elevRad < level.elevRad);
});

test('Coriolis: right drift in the northern hemisphere, high when shooting east', () => {
  const env = { ...std, latitude: 45 };
  const base = { spinDrift: false, coriolis: true };
  const [north] = solve(gun, load, env, { ...base, azimuthDeg: 0 }, yards(1000)).rows;
  const [east] = solve(gun, load, env, { ...base, azimuthDeg: 90 }, yards(1000)).rows;
  const [west] = solve(gun, load, env, { ...base, azimuthDeg: 270 }, yards(1000)).rows;
  assert.ok(north.windM > 0, 'deflects right');
  assert.ok(north.windM / IN < 10, 'and only by a few inches');
  assert.ok(east.dropM > west.dropM, 'east shoots higher than west');
});

test('truing MV recovers the velocity that produced a dope entry', () => {
  const real = { ...load, muzzleVelocity: 2650 };
  const [row] = solve(gun, real, std, { spinDrift: false }, yards(900)).rows;
  const mv = trueMuzzleVelocity(gun, load, std, { spinDrift: false }, 900 * YD, row.elevRad);
  assert.ok(Math.abs(mv - 2650) < 1, `${mv}`);
});

test('truing returns null when nothing sensible fits', () => {
  assert.equal(trueMuzzleVelocity(gun, load, std, {}, 900 * YD, 0.5), null);
});

test('muzzle velocity follows powder temperature', () => {
  const l = { ...load, mvTempF: 70, mvTempSensitivity: 1.2 };
  assert.equal(muzzleVelocityFps(l, 70), 2710);
  assert.equal(muzzleVelocityFps(l, 20), 2650);
  assert.equal(muzzleVelocityFps({ ...load }, 20), 2710);
});

test('Miller stability for a 140 gr 6.5 in a 1:8 barrel', () => {
  const sg = millerStability({ weight: 140, diameter: 0.264, length: 1.37, twist: 8, mvFps: 2710, tempF: 59, pressureInHg: 29.92 });
  assert.ok(sg > 1.5 && sg < 2, `${sg}`);
  assert.equal(millerStability({ weight: 140, diameter: 0.264, length: '', twist: 8 }), null);
});

test('missing data gives a clear error', () => {
  assert.throws(() => solve(gun, { ...load, bc: '' }, std, {}, [100]), /ballistic coefficient/);
  assert.throws(() => solve(gun, { ...load, muzzleVelocity: 0 }, std, {}, [100]), /muzzle velocity/);
});

test('density altitude: ~0 in standard air, ~5280 ft in standard air at 5280 ft, higher when hot', () => {
  assert.ok(Math.abs(airProperties(std).densityAltitudeFt) < 30);
  const p = stationFromSeaLevel(29.92, 5280);
  const denver = airProperties({ tempF: 40.2, pressureInHg: p, humidity: 0 }); // standard temp at 5280 ft
  assert.ok(Math.abs(denver.densityAltitudeFt - 5280) < 60, `${denver.densityAltitudeFt}`);
  const hot = airProperties({ tempF: 90, pressureInHg: p, humidity: 0 });
  assert.ok(hot.densityAltitudeFt > 8000 && hot.densityAltitudeFt < 8800, `${hot.densityAltitudeFt}`);
  assert.ok(Math.abs(densityAltitudeFt(1.225)) < 1);
});

test('humid air is less dense than dry air', () => {
  const dry = airProperties({ tempF: 85, pressureInHg: 29.92, humidity: 0 });
  const wet = airProperties({ tempF: 85, pressureInHg: 29.92, humidity: 100 });
  assert.ok(wet.density < dry.density);
});

test('wind brackets match separate solutions at those speeds', () => {
  const shot = { windMph: 10, windFromDeg: 90, windBracketsMph: [5, 10, 15] };
  const [row] = solve(gun, load, std, shot, yards(800)).rows;
  assert.deepEqual(
    row.windBrackets.map((b) => b.mph),
    [5, 10, 15],
  );
  assert.ok(Math.abs(row.windBrackets[1].windRad - row.windRad) < 1e-9, 'bracket at the entered speed equals the main answer');
  const [five] = solve(gun, load, std, { ...shot, windMph: 5 }, yards(800)).rows;
  assert.ok(Math.abs(row.windBrackets[0].windRad - five.windRad) < 1e-9);
  assert.ok(row.windBrackets[2].windRad > row.windBrackets[0].windRad, 'more wind from the right, more right hold');
});

test('standardAt gives conditions with that density altitude', () => {
  for (const alt of [0, 2500, 5000, 7500]) {
    const da = airProperties(standardAt(alt)).densityAltitudeFt;
    assert.ok(Math.abs(da - alt) < 40, `${alt} -> ${da}`);
  }
});

test('multi-point truing recovers MV and BC from DOPE', async () => {
  const { solve, fitMvBc } = await import('../js/solver.js');
  const gun = { sightHeight: 1.9, zeroRange: 100, twist: 8 };
  const truth = { weight: 140, diameter: 0.264, dragModel: 'G7', bc: 0.29, muzzleVelocity: 2660 };
  const env = { tempF: 59, pressureInHg: 29.92, humidity: 0 };
  const shot = { lookAngleDeg: 0, windMph: 0, spinDrift: false };
  const ranges = [300, 500, 700, 900].map((y) => y * 0.9144);
  const real = solve(gun, truth, env, shot, ranges).rows;
  const points = real.map((r) => ({ rangeM: r.rangeM, elevRad: r.elevRad, env, shot }));
  const guess = { ...truth, bc: 0.315, muzzleVelocity: 2710 };
  const fit = fitMvBc(gun, guess, points);
  assert.equal(fit.mode, 'both');
  assert.ok(Math.abs(fit.mv - 2660) < 8, `mv ${fit.mv}`);
  assert.ok(Math.abs(fit.bc - 0.29) < 0.006, `bc ${fit.bc}`);
  assert.ok(fit.rmsAfter < fit.rmsBefore / 20);
  assert.equal(fit.atLimit, false);
  // Close together: MV only.
  const near = fitMvBc(gun, guess, points.slice(0, 1));
  assert.equal(near.mode, 'mv');
  assert.equal(near.bc, 0.315);
});

test('speed-banded BC and aero jump', async () => {
  const { solve, bandsFor } = await import('../js/solver.js');
  const gun = { sightHeight: 1.5, zeroRange: 100, twist: 10, twistDir: 'R' };
  const env = { tempF: 59, pressureInHg: 29.92, humidity: 0 };
  const shot = { lookAngleDeg: 0, windMph: 0, spinDrift: false };
  const smk = { weight: 168, diameter: 0.308, length: 1.215, dragModel: 'G1', bc: 0.462, muzzleVelocity: 2650 };
  const bands = [
    { bc: 0.462, minFps: 2600 },
    { bc: 0.447, minFps: 2100 },
    { bc: 0.424, minFps: 1600 },
    { bc: 0.405, minFps: 0 },
  ];
  const at = [1000 * 0.9144];
  const single = solve(gun, smk, env, shot, at).rows[0];
  const banded = solve(gun, { ...smk, bcBands: bands }, env, shot, at).rows[0];
  assert.ok(banded.elevRad > single.elevRad, 'lower BCs at low speed: more drop');
  assert.ok(banded.velocityFps < single.velocityFps);
  // Truing the BC scales the bands.
  assert.ok(Math.abs(bandsFor({ bc: 0.4851, bcBands: bands })[1].bc - 0.447 * 1.05) < 1e-9);
  assert.equal(bandsFor({ bc: 0.46, bcBands: [bands[0]] }), null);

  // Aero jump: RH twist, wind from 9 o'clock lifts impact (dial less); from 3 drops it.
  const calm = solve(gun, smk, env, shot, at).rows[0];
  const fromLeft = solve(gun, smk, env, { ...shot, windMph: 10, windFromDeg: 270 }, at).rows[0];
  const fromRight = solve(gun, smk, env, { ...shot, windMph: 10, windFromDeg: 90 }, at).rows[0];
  assert.ok(fromLeft.jumpRad > 0 && fromRight.jumpRad < 0);
  const moa = (fromLeft.jumpRad * 180 * 60) / Math.PI;
  assert.ok(moa > 0.1 && moa < 0.6, `jump ${moa} MOA for 10 mph`);
  assert.ok(Math.abs(fromLeft.elevRad + fromLeft.jumpRad - (calm.elevRad + 0)) < 2e-4);
  const off = solve(gun, smk, env, { ...shot, windMph: 10, windFromDeg: 270, aeroJump: false }, at).rows[0];
  assert.equal(off.jumpRad, 0);
  const lh = solve({ ...gun, twistDir: 'L' }, smk, env, { ...shot, windMph: 10, windFromDeg: 270 }, at).rows[0];
  assert.ok(lh.jumpRad < 0);
});
