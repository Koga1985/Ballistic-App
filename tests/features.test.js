import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChrono, stats, tempSensitivity, guessUnit } from '../js/chrono.js';
import { pointBlank, ethicalRange, leadRad } from '../js/hunting.js';
import { reticleSvg } from '../js/reticle.js';
import { solve, applyZeroShift } from '../js/solver.js';
import { YD, IN } from '../js/units.js';

const gun = { sightHeight: 1.5, zeroRange: 100, twist: 8 };
const load = { weight: 143, diameter: 0.264, dragModel: 'G7', bc: 0.315, muzzleVelocity: 2700 };
const std = { tempF: 59, pressureInHg: 29.92, humidity: 0 };

test('Garmin-style CSV: quoted thousands, summary rows skipped, unit from header', () => {
  const csv = [
    'Hornady 140,,,',
    'Shot #,Speed (FPS),Δ AVG (FPS),KE (FT-LB)',
    '1,"2,701.2",1.1,2268',
    '2,"2,695.0",-5.1,2258',
    '3,"2,704.1",4.0,2273',
    ',,,',
    'AVERAGE SPEED,"2,700.1",,',
    'STD DEV,3.8,,',
  ].join('\n');
  const r = parseChrono(csv);
  assert.deepEqual(r.velocities, [2701.2, 2695, 2704.1]);
  assert.equal(r.unit, 'fps');
});

test('LabRadar-style semicolon export in m/s', () => {
  const csv = ['Device ID;LBR-123', 'Shot ID;V0 (m/s);V25;V50', '1;823,4;815;806', '2;825,1;816;808'].join('\n');
  const r = parseChrono(csv);
  assert.deepEqual(r.velocities, [823.4, 825.1]);
  assert.equal(r.unit, 'm/s');
});

test('pasted list of numbers, unit guessed', () => {
  const r = parseChrono('2701\n2695\n 2704 \nnot a shot\n');
  assert.deepEqual(r.velocities, [2701, 2695, 2704]);
  assert.equal(r.unit, null);
  assert.equal(guessUnit(r.velocities), 'fps');
  assert.equal(guessUnit([820, 825]), 'm/s');
});

test('stats: average, SD (sample), ES', () => {
  const s = stats([2700, 2710, 2690, 2705, 2695]);
  assert.equal(s.n, 5);
  assert.equal(s.avg, 2700);
  assert.equal(s.es, 20);
  assert.ok(Math.abs(s.sd - 7.906) < 0.01);
  assert.equal(stats([]), null);
});

test('temperature sensitivity from sessions', () => {
  const t = tempSensitivity([
    { tempF: 30, avg: 2670, n: 10 },
    { tempF: 60, avg: 2700, n: 10 },
    { tempF: 90, avg: 2730, n: 10 },
  ]);
  assert.ok(Math.abs(t.fpsPerF - 1) < 1e-9);
  assert.equal(
    tempSensitivity([
      { tempF: 60, avg: 2700 },
      { tempF: 65, avg: 2705 },
    ]),
    null,
    'too close in temperature',
  );
});

test('point-blank range: peak at +r, holds within ±r, beats a 100 yd zero', () => {
  const pb = pointBlank(gun, load, std, 6);
  assert.ok(Math.abs(pb.best.peak.inches - 3) < 0.05, `peak ${pb.best.peak.inches}`);
  assert.ok(pb.best.far > 250 && pb.best.far < 320, `far ${pb.best.far}`);
  assert.ok(pb.best.zeroYd > 200 && pb.best.zeroYd < 300, `zero ${pb.best.zeroYd}`);
  assert.ok(pb.best.heightAt100 > 1.5 && pb.best.heightAt100 < 3.01, `at 100 ${pb.best.heightAt100}`);
  assert.ok(pb.current.far < pb.best.far);
  // Check the claim against the solver directly.
  const rows = solve(gun, { ...load, zeroRange: pb.best.zeroYd }, std, {}, [pb.best.far * YD, (pb.best.far + 5) * YD]).rows;
  assert.ok(rows[0].dropM / IN >= -3.05 && rows[1].dropM / IN < -3);
});

test('ethical range from minimum velocity or energy', () => {
  assert.equal(ethicalRange(gun, load, std), null, 'no minimums set');
  const byV = ethicalRange(gun, { ...load, minVelocity: 1800 }, std);
  const [at] = solve(gun, load, std, {}, [byV.yd * YD]).rows;
  const [past] = solve(gun, load, std, {}, [(byV.yd + 5) * YD]).rows;
  assert.ok(at.velocityFps >= 1800 && past.velocityFps < 1800);
  assert.equal(byV.limitedBy, 'velocity');
  const byE = ethicalRange(gun, { ...load, minEnergy: 1000 }, std);
  assert.equal(byE.limitedBy, 'energy');
});

test('lead: speed x time of flight over range', () => {
  // 10 mph (4.4704 m/s) for 1 s at 447.04 m -> 0.01 rad (10 MIL).
  assert.ok(Math.abs(leadRad(10, 1, 447.04) - Math.atan(0.01)) < 1e-12);
  assert.ok(leadRad(-10, 1, 447.04) < 0, 'moving left: aim left');
  assert.equal(leadRad(0, 1, 100), 0);
});

test('zero shift: impact moving up 1 in at 100 yd takes ~0.28 MIL off every hold', () => {
  const rows = solve(gun, load, std, { windBracketsMph: [10] }, [100 * YD, 500 * YD]).rows;
  const shifted = applyZeroShift(rows, { upIn: 1, rightIn: -1 });
  const d = (rows[1].elevRad - shifted[1].elevRad) * 1000;
  assert.ok(Math.abs(d - 0.2778) < 0.001, `${d}`);
  assert.ok(shifted[1].windRad > rows[1].windRad, 'impact left -> hold more right');
  assert.ok(shifted[1].windBrackets[0].windRad > rows[1].windBrackets[0].windRad);
  assert.equal(applyZeroShift(rows, null), rows);
});

test('reticle puts the target below and left for an up-and-right hold', () => {
  const svg = reticleSvg({ units: 'MIL', elev: 2, wind: 1 });
  assert.match(svg, /below and 1\.0 MIL left/);
  const m = svg.match(/<circle cx="([\d.]+)" cy="([\d.]+)" r="9"/);
  assert.ok(Number(m[1]) < 150 && Number(m[2]) > 150);
  assert.match(reticleSvg({ units: 'MOA', elev: 0, wind: 0 }), /Hold center/);
});

test('BC truing recovers the BC behind a long-range DOPE entry', async () => {
  const { trueBallisticCoefficient, trueMuzzleVelocity } = await import('../js/solver.js');
  const gun = { sightHeight: 1.5, zeroRange: 100, twist: 8 };
  const real = { weight: 140, diameter: 0.264, dragModel: 'G7', bc: 0.3, muzzleVelocity: 2710 };
  const env = { tempF: 59, pressureInHg: 29.92, humidity: 0 };
  const shot = { windMph: 0, spinDrift: false };
  const elev = solve(gun, real, env, shot, [914.4]).rows[0].elevRad;
  const bc = trueBallisticCoefficient(gun, { ...real, bc: 0.326 }, env, shot, 914.4, elev);
  assert.ok(Math.abs(bc - 0.3) < 0.0005, `bc ${bc}`);
  // Outside +-35% there is no answer.
  assert.equal(trueBallisticCoefficient(gun, { ...real, bc: 0.6 }, env, shot, 914.4, elev), null);
  // MV truing still works through the shared code.
  const mv = trueMuzzleVelocity(gun, { ...real, muzzleVelocity: 2650 }, env, shot, 914.4, elev);
  assert.ok(Math.abs(mv - 2710) < 1, `mv ${mv}`);
});

test('tall-target tracking percent', async () => {
  const { trackingPercent } = await import('../js/solver.js');
  // 10 MIL at 100 yd is 36.0 in.
  assert.ok(Math.abs(trackingPercent('MIL', 10, 36, 100) - 100) < 0.01);
  assert.ok(Math.abs(trackingPercent('MIL', 10, 34.92, 100) - 97) < 0.01);
  // 30 MOA at 100 yd is 31.4 in.
  assert.ok(Math.abs(trackingPercent('MOA', 30, 31.416, 100) - 100) < 0.05);
  assert.equal(trackingPercent('MIL', 0, 36, 100), null);
});

test('saved targets: stages, order, merge and backup reminder', async () => {
  const store = await import('../js/store.js');
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s = store.load(storage);
  assert.deepEqual(s.targets, []);
  s.targets.push(
    { id: 'a', stage: 'Stage 1', name: 'A', rangeM: 300 },
    { id: 'x', stage: 'Ridge', name: 'X', rangeM: 500 },
    { id: 'b', stage: 'Stage 1', name: 'B', rangeM: 450 },
  );
  store.save(s, storage, new Date('2026-12-20T00:00:00Z'));
  assert.equal(s.meta.lastChangeAt, '2026-12-20T00:00:00.000Z', 'a new target counts as a change');
  assert.ok(store.hasUnbackedChanges(s));
  assert.deepEqual(store.targetStages(s), ['Stage 1', 'Ridge']);
  store.moveTarget(s, 'b', -1);
  assert.deepEqual(
    store.stageTargets(s, 'Stage 1').map((t) => t.id),
    ['b', 'a'],
  );
  store.moveTarget(s, 'b', -1); // already first: no change
  assert.deepEqual(
    s.targets.map((t) => t.id),
    ['b', 'x', 'a'],
  );
  const reloaded = store.normalize(JSON.parse(store.exportJson(s)));
  assert.equal(reloaded.targets.length, 3);
  assert.equal(reloaded.targets[0].lookAngleDeg, 0);
  const { added } = store.mergeInto(store.emptyState(), reloaded);
  assert.equal(added.targets, 3);
  assert.equal(store.normalize({ guns: [], targets: [{ rangeM: 0 }, null] }).targets.length, 0);
});
