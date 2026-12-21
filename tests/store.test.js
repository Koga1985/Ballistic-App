import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';
import { relativeWindDeg, degToClock, fetchConditions } from '../js/weather.js';

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('save and load round trip, with DOPE kept per gun and load', () => {
  const s = store.emptyState();
  const gun = store.newGun();
  const a = { ...store.newLoad(), weight: 140, name: 'ELD-M' };
  const b = { ...store.newLoad(), weight: 147, name: 'ELD-M' };
  a.dope.push({ id: 'x', rangeM: 548.64, elev: 3.9, units: 'MIL' });
  gun.loads.push(a, b);
  s.guns.push(gun);
  const mem = memStorage();
  store.save(s, mem);
  const back = store.load(mem);
  assert.equal(back.guns[0].loads[0].dope.length, 1);
  assert.equal(back.guns[0].loads[1].dope.length, 0);
  assert.equal(store.loadLabel(back.guns[0].loads[1]), '147 gr ELD-M');
});

test('corrupt storage falls back to an empty state', () => {
  const mem = memStorage();
  mem.setItem('ballistic-app/v1', '{not json');
  assert.deepEqual(store.load(mem).guns, []);
});

test('import refuses files that are not backups, and fills in missing fields', () => {
  assert.throws(() => store.importJson('{"hello":1}'), /not a Ballistic App backup/);
  const s = store.importJson(JSON.stringify({ guns: [{ name: 'Old', loads: [{ weight: 175 }] }] }));
  assert.equal(s.guns[0].optic.turretUnits, 'MIL');
  assert.ok(s.guns[0].id && s.guns[0].loads[0].id);
  assert.deepEqual(s.guns[0].loads[0].dope, []);
});

test('dopeNear finds the closest entry within tolerance', () => {
  const l = { dope: [{ rangeM: 500 }, { rangeM: 504 }, { rangeM: 600 }] };
  assert.equal(store.dopeNear(l, 503).rangeM, 504);
  assert.equal(store.dopeNear(l, 550), null);
});

test('CSV escapes commas and quotes', () => {
  const gun = { ...store.newGun(), name: 'My "Rifle"' };
  const load = { ...store.newLoad(), weight: 140, name: 'A, B', dope: [{ rangeM: 91.44, elev: 0, units: 'MIL', notes: 'ok' }] };
  const csv = store.dopeCsv(gun, load, 'yd');
  assert.match(csv, /"My ""Rifle""","140 gr A, B",100,0/);
});

test('wind relative to the shot direction', () => {
  assert.equal(relativeWindDeg(270, 0), 270); // west wind, shooting north: from the left (9 o'clock)
  assert.equal(relativeWindDeg(90, 0), 90);
  assert.equal(relativeWindDeg(0, 90), 270);
  assert.equal(degToClock(0), 12);
  assert.equal(degToClock(90), 3);
  assert.equal(degToClock(350), 12);
});

test('weather parsing converts hPa to station inHg', async () => {
  const fake = async (url) => {
    assert.match(url, /latitude=40\.0000/);
    return {
      ok: true,
      json: async () => ({
        elevation: 1600,
        current: { time: 't', temperature_2m: 50, relative_humidity_2m: 30, surface_pressure: 838.6, wind_speed_10m: 8, wind_direction_10m: 200, wind_gusts_10m: 15 },
      }),
    };
  };
  const w = await fetchConditions(40, -105, fake);
  assert.ok(Math.abs(w.pressureInHg - 24.76) < 0.01);
  assert.ok(Math.abs(w.elevationFt - 5249) < 1);
  assert.equal(w.windFromDeg, 200);
});
