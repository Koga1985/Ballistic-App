import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, load, save, snapshot, snapshots, restoreSnapshot, storageUsed, oldShots, removeOldShots } from '../js/store.js';

/** localStorage with a size limit (in characters), like a phone's. */
function limitedStorage(limit) {
  const m = new Map();
  const used = () => [...m.values()].reduce((n, v) => n + v.length, 0);
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      const before = m.get(k);
      m.set(k, String(v));
      if (used() > limit) {
        if (before === undefined) m.delete(k);
        else m.set(k, before);
        const e = new Error('The quota has been exceeded.');
        e.name = 'QuotaExceededError';
        throw e;
      }
    },
    removeItem: (k) => m.delete(k),
    used,
  };
}

const shotsList = (n, date = '2026-12-01') =>
  Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    at: `${date}T10:00:00.000Z`,
    date,
    rangeM: 300,
    hit: i % 2 === 0,
    loadId: 'l',
    target: 'Plate with a fairly long name',
  }));
const rifle = (shots = []) => ({ id: 'g', name: 'Rifle', loads: [{ id: 'l', name: 'L', bc: 0.3, muzzleVelocity: 2700, weight: 140, dope: [] }], shots });

test('restore points leave out recorded shots; restoring keeps the shots you have now', () => {
  const st = limitedStorage(10_000_000);
  const s = load(st);
  s.guns = [rifle(shotsList(50))];
  save(s, st);
  snapshot(s, 'test', st);
  assert.equal(snapshots(st)[0].guns[0].shots, undefined);
  assert.equal(snapshots(st)[0].guns[0].loads.length, 1);
  s.guns[0].loads[0].muzzleVelocity = 2600;
  s.guns[0].shots.push(...shotsList(3, '2026-12-02'));
  const back = restoreSnapshot(s, snapshots(st).at(-1).id, st);
  assert.equal(back.guns[0].loads[0].muzzleVelocity, 2700, 'rolled back');
  assert.equal(back.guns[0].shots.length, 53, 'shots kept');
});

test('restore points made before this change lose their shots on the next write', () => {
  const st = limitedStorage(10_000_000);
  st.setItem('ballistic-app/snapshots', JSON.stringify([{ id: 'old', at: '2026-11-01T00:00:00Z', reason: 'old', guns: [rifle(shotsList(20))] }]));
  const s = load(st);
  s.guns = [rifle()];
  snapshot(s, 'new', st);
  assert.ok(snapshots(st).every((x) => x.guns.every((g) => g.shots === undefined)));
});

test('a full phone drops restore points before it fails to save', () => {
  const st = limitedStorage(60_000);
  const s = load(st);
  s.guns = [rifle()];
  assert.equal(save(s, st), 'ok');
  // Fill restore points with big ones (as older versions kept them).
  const big = [{ ...rifle(), notes: 'x'.repeat(5500) }];
  st.setItem(
    'ballistic-app/snapshots',
    JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, at: '2026-11-01T00:00:00Z', reason: 'r', guns: big }))),
  );
  s.guns[0].shots = shotsList(80);
  const r = save(s, st);
  assert.equal(r, 'trimmed');
  assert.ok(snapshots(st).length < 10, 'fewer restore points');
  assert.equal(load(st).guns[0].shots.length, 80, 'the change is saved');
});

test('when even that is not enough, save says so instead of throwing', () => {
  const st = limitedStorage(20_000);
  const s = load(st);
  s.guns = [rifle(shotsList(400))];
  assert.equal(save(s, st), 'failed');
  assert.doesNotThrow(() => save(s, st));
  // What was there before is untouched.
  assert.deepEqual(load(st).guns, emptyState().guns);
});

test('storage used and old shots', () => {
  const st = limitedStorage(10_000_000);
  const s = load(st);
  s.guns = [rifle([...shotsList(5, '2025-06-01'), ...shotsList(3, '2026-12-01')])];
  save(s, st);
  const u = storageUsed(st);
  assert.ok(u.data > 0 && u.total === u.data + u.restore && u.share > 0 && u.share < 0.01);
  const now = new Date('2026-12-22T12:00:00Z');
  assert.equal(oldShots(s, now), 5);
  removeOldShots(s, now);
  assert.equal(s.guns[0].shots.length, 3);
});
