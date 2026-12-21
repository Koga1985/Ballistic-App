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

test('wind zones: uniform zones match plain wind; far wind matters less than near wind', async () => {
  const { zonesForRange } = await import('../js/solver.js');
  const r = 914.4;
  const plain = solve(gun, load, std, { windMph: 10, windFromDeg: 90, spinDrift: false }, [r]).rows[0];
  const same = solve(
    gun,
    load,
    std,
    {
      windZones: zonesForRange(
        [
          { mph: 10, fromDeg: 90 },
          { mph: 10, fromDeg: 90 },
          { mph: 10, fromDeg: 90 },
        ],
        r,
      ),
      spinDrift: false,
    },
    [r],
  ).rows[0];
  assert.ok(Math.abs(plain.windRad - same.windRad) < 1e-9);
  const nearOnly = solve(gun, load, std, { windZones: zonesForRange([{ mph: 10, fromDeg: 90 }, { mph: 0 }, { mph: 0 }], r), spinDrift: false }, [r]).rows[0];
  const farOnly = solve(gun, load, std, { windZones: zonesForRange([{ mph: 0 }, { mph: 0 }, { mph: 10, fromDeg: 90 }], r), spinDrift: false }, [r]).rows[0];
  assert.ok(nearOnly.windRad > 0 && farOnly.windRad > 0, "wind from 3 o'clock: hold right");
  assert.ok(Math.abs(nearOnly.windRad) > Math.abs(farOnly.windRad), 'near wind moves the bullet more');
  const sum = nearOnly.windRad + farOnly.windRad;
  const mid = solve(gun, load, std, { windZones: zonesForRange([{ mph: 0 }, { mph: 10, fromDeg: 90 }, { mph: 0 }], r), spinDrift: false }, [r]).rows[0];
  assert.ok(Math.abs(sum + mid.windRad - plain.windRad) < Math.abs(plain.windRad) * 0.02, 'zones add up to the full wind');
  assert.equal(zonesForRange([], r), null);
});

test('load development finds the flat stretch, best SD and smallest group', async () => {
  const { analyze, groupMoa, chartSvg } = await import('../js/loaddev.js');
  const v = [2600, 2632, 2661, 2668, 2672, 2701, 2733];
  const test = {
    rows: v.map((avg, i) => ({
      id: `r${i}`,
      value: Number((40 + i * 0.3).toFixed(1)),
      avg,
      n: 5,
      sd: [12, 10, 8, 5, 7, 11, 13][i],
      groupIn: [1.2, 1, 0.9, 0.5, 0.8, 1.1, 1.3][i],
    })),
  };
  const a = analyze(test);
  assert.equal(a.flat.start, 'r2');
  assert.equal(a.flat.middle, 'r3');
  assert.equal(a.flat.spread, 11);
  assert.equal(a.bestSd, 'r3');
  assert.equal(a.bestGroup, 'r3');
  // A straight ladder has no node.
  const straight = { rows: [0, 1, 2, 3, 4].map((i) => ({ id: `s${i}`, value: i, avg: 2600 + 30 * i })) };
  assert.equal(analyze(straight).flat, null);
  assert.ok(Math.abs(groupMoa(1.047, 100) - 1) < 0.001);
  assert.match(chartSvg(test), /ld-flat/);
});

test('share a rifle: round trip, no private extras, fits a QR code', async () => {
  const { encodeGun, decodeGun, sharedGun, shareUrl, gunFileJson, QR_COMFORTABLE } = await import('../js/share.js');
  const store = await import('../js/store.js');
  const g = { ...store.newGun(), name: 'Tikka CTR', caliber: '6.5 Creedmoor', twist: 8 };
  g.log.push({ id: 'x', type: 'rounds', rounds: 100 });
  g.loads.push({
    ...store.newLoad(),
    name: 'Hornady Match',
    weight: 140,
    bc: 0.326,
    muzzleVelocity: 2710,
    dope: Array.from({ length: 12 }, (_, i) => ({
      id: `d${i}`,
      rangeM: 100 * (i + 1),
      elev: i * 0.8,
      units: 'MIL',
      date: '2026-12-01',
      conditions: { tempF: 50, pressureInHg: 25.1, humidity: 30, densityAltitudeFt: 4200 },
    })),
    chrono: [{ id: 'c', avg: 2700, velocities: [2700, 2701] }],
  });
  const code = await encodeGun(g, { includeDope: true });
  assert.match(code, /^[A-Za-z0-9_-]+$/, 'URL-safe');
  const url = shareUrl('https://example.github.io/Ballistic-App/', code);
  assert.ok(url.length < QR_COMFORTABLE, `link is ${url.length} chars`);
  const back = await decodeGun(code);
  assert.equal(back.name, 'Tikka CTR');
  assert.equal(back.loads[0].dope.length, 12);
  assert.equal(back.log, undefined);
  assert.equal(back.loads[0].chrono, undefined);
  const noDope = await decodeGun(await encodeGun(g));
  assert.equal(noDope.loads[0].dope.length, 0);
  // It goes back into the app's shape.
  const n = store.normalize({ guns: [back] });
  assert.equal(n.guns[0].loads[0].muzzleVelocity, 2710);
  assert.deepEqual(n.guns[0].log, []);
  await assert.rejects(decodeGun('not-a-real-code'), /damaged/);
  assert.equal(JSON.parse(gunFileJson(g)).guns.length, 1);
  assert.equal(sharedGun(g).loads[0].dope.length, 0);
});

test('map ranging: distance, bearing, slant range and angle', async () => {
  const { distanceBearing, slant, compassPoint, fetchElevations } = await import('../js/geo.js');
  // 0.01 deg of latitude at 45 N is 1111.5 m on WGS84.
  const n = distanceBearing({ lat: 44.995, lon: -110 }, { lat: 45.005, lon: -110 });
  assert.ok(Math.abs(n.distanceM - 1111.5) < 0.5, `${n.distanceM}`);
  assert.ok(Math.abs(n.bearingDeg) < 1e-6);
  // 0.01 deg of longitude at 45 N is 788.47 m on WGS84 (parallel radius 4,517,590 m), due east.
  const e = distanceBearing({ lat: 45, lon: -110.005 }, { lat: 45, lon: -109.995 });
  assert.ok(Math.abs(e.distanceM - 788.47) < 0.05, `${e.distanceM}`);
  assert.ok(Math.abs(e.bearingDeg - 90) < 1e-3);
  assert.ok(Math.abs(distanceBearing({ lat: 45, lon: -110 }, { lat: 44.99, lon: -110.01 }).bearingDeg - 215.3) < 0.5);
  assert.equal(compassPoint(247), 'WSW');
  assert.equal(compassPoint(359), 'N');
  const s = slant(500, 1000, 1051, 1);
  assert.ok(Math.abs(s.angleDeg - 5.71) < 0.01);
  assert.ok(Math.abs(s.rangeM - 502.49) < 0.01);
  assert.equal(slant(500, NaN, 3).angleDeg, null);
  const fake = async (url) => {
    assert.match(url, /latitude=45\.00000%2C45\.01000&longitude=-110\.00000%2C-110\.00000/);
    return { ok: true, json: async () => ({ elevation: [1000, 1051] }) };
  };
  assert.deepEqual(
    await fetchElevations(
      [
        { lat: 45, lon: -110 },
        { lat: 45.01, lon: -110 },
      ],
      fake,
    ),
    [1000, 1051],
  );
});
