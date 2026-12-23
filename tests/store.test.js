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
        current: {
          time: 't',
          temperature_2m: 50,
          relative_humidity_2m: 30,
          surface_pressure: 838.6,
          wind_speed_10m: 8,
          wind_direction_10m: 200,
          wind_gusts_10m: 15,
        },
      }),
    };
  };
  const w = await fetchConditions(40, -105, fake);
  assert.ok(Math.abs(w.pressureInHg - 24.76) < 0.01);
  assert.ok(Math.abs(w.elevationFt - 5249) < 1);
  assert.equal(w.windFromDeg, 200);
});

test('restore points: one a day automatically, holding the data before the change', () => {
  const mem = memStorage();
  const s = store.load(mem);
  s.guns.push({ ...store.newGun(), name: 'A' });
  const t0 = new Date('2026-12-01T10:00:00Z');
  store.save(s, mem, t0); // first rifle: nothing before it worth keeping
  assert.equal(store.snapshots(mem).length, 0);
  assert.equal(s.meta.lastChangeAt, t0.toISOString());
  s.guns[0].name = 'B';
  store.save(s, mem, new Date('2026-12-01T11:00:00Z'));
  assert.equal(store.snapshots(mem).length, 1);
  assert.equal(store.snapshots(mem)[0].guns[0].name, 'A');
  s.guns[0].name = 'C';
  store.save(s, mem, new Date('2026-12-01T12:00:00Z')); // same day: no new point
  assert.equal(store.snapshots(mem).length, 1);
  s.guns[0].name = 'D';
  store.save(s, mem, new Date('2026-12-02T13:00:00Z'));
  assert.equal(store.snapshots(mem).length, 2);
  assert.equal(store.snapshots(mem)[0].guns[0].name, 'C');
});

test('saving without changing rifle data does not count as a change', () => {
  const mem = memStorage();
  const s = store.load(mem);
  s.guns.push(store.newGun());
  store.save(s, mem);
  const at = s.meta.lastChangeAt;
  s.shot.rangeM = 900;
  store.save(s, mem, new Date(Date.now() + 1000));
  assert.equal(s.meta.lastChangeAt, at);
});

test('explicit restore point and restoring it', () => {
  const mem = memStorage();
  const s = store.load(mem);
  const g = store.newGun();
  g.loads.push({ ...store.newLoad(), dope: [{ id: 'd1', rangeM: 500 }] });
  s.guns.push(g);
  store.save(s, mem);
  store.snapshot(s, 'Before deleting', mem);
  s.guns = [];
  store.save(s, mem);
  const snap = store.snapshots(mem).find((x) => x.reason === 'Before deleting');
  const back = store.restoreSnapshot(s, snap.id, mem);
  assert.equal(back.guns[0].loads[0].dope[0].id, 'd1');
  assert.equal(store.countsText(back.guns), '1 rifle, 1 load, 1 DOPE entry');
});

test('restore points are capped', () => {
  const mem = memStorage();
  const s = store.load(mem);
  s.guns.push(store.newGun());
  for (let i = 0; i < 30; i++) {
    s.guns[0].name = `n${i}`;
    store.snapshot(s, 'x', mem);
  }
  assert.equal(store.snapshots(mem).length, 15);
});

test('backup reminder: only for unbacked changes with no backup this week', () => {
  const s = store.emptyState();
  assert.equal(store.shouldRemindBackup(s), false);
  s.guns.push(store.newGun());
  s.meta.lastChangeAt = '2026-12-10T00:00:00Z';
  assert.equal(store.shouldRemindBackup(s, new Date('2026-12-10T01:00:00Z')), true, 'never backed up');
  store.markBackedUp(s, new Date('2026-12-10T02:00:00Z'));
  assert.equal(store.hasUnbackedChanges(s), false);
  s.meta.lastChangeAt = '2026-12-11T00:00:00Z';
  assert.equal(store.hasUnbackedChanges(s), true);
  assert.equal(store.shouldRemindBackup(s, new Date('2026-12-12T00:00:00Z')), false, 'backed up two days ago');
  assert.equal(store.shouldRemindBackup(s, new Date('2026-12-20T00:00:00Z')), true, 'over a week');
});

test("merge adds missing rifles, loads and DOPE, and keeps the phone's versions", () => {
  const phone = store.emptyState();
  const g = { ...store.newGun(), id: 'g1', name: 'Phone name' };
  g.loads.push({ ...store.newLoad(), id: 'l1', dope: [{ id: 'd1', rangeM: 100 }] });
  phone.guns.push(g);
  const backup = structuredClone(phone);
  backup.guns[0].name = 'Old name';
  backup.guns[0].loads[0].dope.push({ id: 'd2', rangeM: 200 });
  backup.guns[0].loads.push({ ...store.newLoad(), id: 'l2', dope: [{ id: 'd3' }] });
  backup.guns.push({ ...store.newGun(), id: 'g2', loads: [] });
  const { state, added } = store.mergeInto(phone, backup);
  assert.deepEqual(added, { rifles: 1, loads: 1, dope: 2, log: 0, chrono: 0, targets: 0, shots: 0, hunts: 0 });
  assert.equal(state.guns[0].name, 'Phone name');
  assert.deepEqual(
    state.guns[0].loads[0].dope.map((d) => d.id),
    ['d1', 'd2'],
  );
  assert.equal(phone.guns.length, 1, 'the original is untouched');
  assert.deepEqual(store.mergeInto(state, backup).added, { rifles: 0, loads: 0, dope: 0, log: 0, chrono: 0, targets: 0, shots: 0, hunts: 0 });
});

test('a backup round-trips through export and import', () => {
  const s = store.emptyState();
  s.guns.push({ ...store.newGun(), name: 'R', loads: [{ ...store.newLoad(), dope: [{ id: 'x', rangeM: 1 }] }] });
  const back = store.importJson(store.exportJson(s));
  assert.equal(back.guns[0].loads[0].dope[0].id, 'x');
  assert.equal(back.app, undefined);
  assert.throws(() => store.importJson('not json'), /not a Ballistic App backup/);
  assert.match(store.backupFileName(new Date(2026, 0, 5, 9, 7)), /^ballistic-app-backup-2026-01-05-0907\.json$/);
});

test('CSV of every rifle and load', () => {
  const a = { ...store.newGun(), name: 'A', loads: [{ ...store.newLoad(), weight: 140, dope: [{ rangeM: 91.44, elev: 0, units: 'MIL' }] }] };
  const b = { ...store.newGun(), name: 'B', loads: [{ ...store.newLoad(), weight: 175, dope: [{ rangeM: 182.88, elev: 1, units: 'MOA' }] }] };
  const lines = store.dopeCsv(null, null, 'yd', [a, b]).split('\n');
  assert.equal(lines.length, 3);
  assert.match(lines[2], /^B,175 gr,200,1,/);
});

test('rifle log: round count and rounds since cleaning', () => {
  const g = { ...store.newGun(), roundsBeforeLog: 200 };
  assert.equal(store.roundsSinceClean(g), null);
  g.log.push({ id: 'a', date: '2026-01-01', type: 'rounds', rounds: 50 });
  g.log.push({ id: 'b', date: '2026-01-05', type: 'clean' });
  g.log.push({ id: 'c', date: '2026-01-10', type: 'rounds', rounds: 40 });
  g.log.push({ id: 'd', date: '2026-01-12', type: 'cold', rounds: 1 });
  assert.equal(store.roundCount(g), 291);
  assert.equal(store.roundsSinceClean(g), 41);
});

test('merge brings in log entries and chrono sessions missing on the phone', () => {
  const phone = store.emptyState();
  const g = { ...store.newGun(), id: 'g', log: [{ id: 'l1' }] };
  g.loads.push({ ...store.newLoad(), id: 'L', chrono: [{ id: 'c1' }] });
  phone.guns.push(g);
  const backup = structuredClone(phone);
  backup.guns[0].log.push({ id: 'l2' });
  backup.guns[0].loads[0].chrono.push({ id: 'c2' });
  const { state, added } = store.mergeInto(phone, backup);
  assert.equal(added.log, 1);
  assert.equal(added.chrono, 1);
  assert.deepEqual(
    state.guns[0].log.map((x) => x.id),
    ['l1', 'l2'],
  );
});

test('saving DOPE, truing or a chrono velocity asks for a backup straight away', () => {
  const s = store.emptyState();
  s.guns.push(store.newGun());
  const t0 = new Date('2026-12-01T10:00:00Z');
  store.markBackedUp(s, t0);
  s.meta.lastChangeAt = new Date('2026-12-02T10:00:00Z').toISOString();
  const soon = new Date('2026-12-03T10:00:00Z');
  assert.equal(store.shouldRemindBackup(s, soon), false, 'an ordinary change waits for the weekly reminder');
  store.markImportant(s, 'You trued 140 gr ELD-M', new Date('2026-12-02T11:00:00Z'));
  s.meta.lastChangeAt = s.meta.importantAt;
  assert.equal(store.shouldRemindBackup(s, soon), true);
  assert.ok(store.importantUnbacked(s));
  store.markBackedUp(s, new Date('2026-12-02T12:00:00Z'));
  assert.equal(store.shouldRemindBackup(s, soon), false, 'backed up: quiet again');
  assert.ok(!store.importantUnbacked(s));
});

test('old app-wide range card settings are dropped when loading', () => {
  const s = store.normalize({ settings: { card: { from: 100, to: 1000, step: 50 }, minicard: { size: 'wrist', from: 100, to: 800, step: 100, copies: 1 } } });
  assert.equal(s.settings.card, undefined);
  assert.deepEqual(s.settings.minicard, { size: 'wrist', layout: 'today', copies: 1 });
});

test('handload recipes survive a reload and get ids; loads can point at one', () => {
  const s = store.normalize({ recipes: [{ name: '140 ELD-M over H4350', cartridge: '6.5 Creedmoor', charge: 41.5, powder: 'H4350' }, null, 'junk'] });
  assert.equal(s.recipes.length, 1);
  assert.ok(s.recipes[0].id);
  assert.equal(s.recipes[0].status, 'testing');
  assert.equal(store.recipeLabel(s.recipes[0]), '140 ELD-M over H4350');
  assert.equal(
    store.recipeLabel({ ...store.newRecipe(), weight: 77, bullet: 'Sierra TMK', charge: 24, powder: 'Varget' }),
    '77 gr Sierra TMK over 24 gr Varget',
  );
  assert.deepEqual(store.normalize({}).recipes, []);
  assert.equal(store.newLoad().recipeId, '');
});

test('a rifle records its action: bolt gun or AR', () => {
  assert.equal(store.newGun().action, '');
  const s = store.normalize({
    guns: [
      { name: 'AR', action: 'ar', loads: [] },
      { name: 'old', loads: [] },
    ],
  });
  assert.equal(s.guns[0].action, 'ar');
  assert.equal(s.guns[1].action, '', 'rifles saved before the field existed are "not set"');
  assert.equal(store.ACTIONS.bolt, 'Bolt action');
  assert.equal(store.ACTIONS.ar, 'AR-style');
});

test('hunt log: kept, merged from a backup, and exported as GPX', () => {
  const s = store.normalize({ guns: [], hunts: [{ species: 'Mule deer', kill: { lat: 44.1, lon: -110.2 } }, 'junk'] });
  assert.equal(s.hunts.length, 1);
  assert.equal(s.hunts[0].outcome, 'kill');
  assert.ok(s.hunts[0].id);
  assert.deepEqual(s.map.saved, []);
  assert.equal(s.map.rings, true);
  const backup = store.normalize({
    guns: [],
    hunts: [{ id: 'h2', species: 'Elk', outcome: 'lost', kill: { lat: 1, lon: 2 }, shotFrom: { lat: 1.001, lon: 2 }, rangeM: 274.32, notes: 'blood <trail>' }],
  });
  const { state, added } = store.mergeInto(s, backup);
  assert.equal(added.hunts, 1);
  assert.equal(state.hunts.length, 2);
  const gpx = store.huntsGpx(state.hunts);
  assert.match(gpx, /<wpt lat="44.1" lon="-110.2"><name>Mule deer \(Kill\)<\/name>/);
  assert.match(gpx, /<name>Shot from: Elk \(Hit, not recovered\)<\/name>/);
  assert.match(gpx, /300 yd · blood &lt;trail&gt;/);
  assert.equal((gpx.match(/<wpt /g) || []).length, 3);
});
