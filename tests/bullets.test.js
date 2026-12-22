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
    // Flat-base FMJ practice ammo (350 Legend 124 gr) is as low as 0.13.
    assert.ok(f.bullet.kind === 'bullet' && f.bullet.g1 > 0.12, `${f.line} G1`);
    if (f.subsonic) assert.ok(f.muzzleVelocity > 900 && f.muzzleVelocity < 1125);
    else assert.ok(f.muzzleVelocity > 1800 && f.muzzleVelocity < 3300, `${f.line} ${f.muzzleVelocity}`);
    if (f.cartridge === '300 Blackout') assert.equal(f.bullet.diameter, 0.308);
    if (f.cartridge === '350 Legend') assert.equal(f.bullet.diameter, 0.357);
  }
});

test("the user's own factory loads are in the library", () => {
  const find = (q) => searchLibrary(q).find((x) => x.kind === 'factory');
  const cases = [
    ['sellier 308 168', 2628, 0.458],
    ['whitetail 6.5 129', 2820, 0.445],
    ['precision hunter 6.5 143', 2700, 0.625],
    ['super suppressed 350 legend', 1060, 0.325],
    ['browning 350 legend 124', 2500, 0.13],
    ['sierra 300 blackout 115', 2290, 0.267],
    ['magtech 300 blackout subsonic 200', 1050, 0.56],
    ['marksman hunter 308 165', 2700, 0.363],
    ['winchester m193', 3180, 0.246],
  ];
  for (const [q, mv, g1] of cases) {
    const f = find(q);
    assert.ok(f, q);
    assert.equal(f.muzzleVelocity, mv, q);
    assert.equal(f.bullet.g1, g1, q);
  }
  assert.ok(find('350 legend subsonic').subsonic);
  assert.ok(find('a2116-34'), 'found by the number on the box');
});

test('search matches every word, ignores "gr", and finds factory ammo', () => {
  const r = searchLibrary('6.5 147 gr');
  assert.ok(r.length >= 2);
  assert.ok(r.every((x) => (x.bullet || x).weight === 147));
  assert.ok(searchLibrary('308 175 gold').some((x) => x.kind === 'factory' && x.muzzleVelocity === 2600));
  assert.ok(searchLibrary('berger 30').every((x) => (x.bullet || x).maker === 'Berger'));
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

test('every requested cartridge has factory loads, found by the names people use', () => {
  const want = {
    308: '308 Win',
    '7.62x51': '308 Win',
    5.56: '5.56 NATO',
    556: '5.56 NATO',
    223: '223 Rem',
    '300 blk': '300 Blackout',
    '300blk': '300 Blackout',
    '6mm arc': '6mm ARC',
    '6.5 creedmoor': '6.5 Creedmoor',
    '6.5 cm': '6.5 Creedmoor',
    creedmoore: '6.5 Creedmoor',
  };
  for (const [q, cart] of Object.entries(want)) {
    const r = searchLibrary(q).filter((x) => x.kind === 'factory');
    assert.ok(
      r.some((x) => x.cartridge === cart),
      `${q} -> ${cart}`,
    );
  }
  const subs = searchLibrary('300 blk subsonic');
  assert.ok(subs.length >= 2 && subs.every((x) => x.subsonic && x.muzzleVelocity <= 1050));
  assert.ok(searchLibrary('300 blk supersonic').every((x) => !x.subsonic));
  assert.ok(searchLibrary('5.56 62').some((x) => x.line.includes('XM855')));
  // Factory-only bullets are not offered as component bullets.
  assert.ok(!BULLETS.some((b) => b.name.includes('XM193')));
});

test('a subsonic 300 Blackout load solves and stays subsonic', () => {
  const gun = { sightHeight: 2.6, zeroRange: 50, twist: 7 };
  const f = loadFieldsFrom(searchLibrary('300 blk 220 otm')[0]);
  assert.equal(f.muzzleVelocity, 1000);
  const res = solve(gun, f, { tempF: 59, pressureInHg: 29.92, humidity: 0 }, {}, [91.44, 182.88]);
  assert.ok(res.rows[1].velocityFps < 950 && res.rows[1].velocityFps > 850);
  assert.ok(res.rows[1].elevRad > res.rows[0].elevRad);
});
