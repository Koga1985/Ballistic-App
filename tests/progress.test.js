import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progressStats, practiceAdvice, setMissDir } from '../js/store.js';

const YD = 0.9144;
let n = 0;
// One shot: date 'YYYY-MM-DD', range in yards, hit, and where a miss went.
const shot = (date, yd, hit, { v, h, cold = false, loadId = 'a', target } = {}) => ({
  id: `s${n++}`,
  at: `${date}T10:${String(n % 60).padStart(2, '0')}:00.000Z`,
  date,
  rangeM: yd * YD,
  hit,
  cold,
  loadId,
  ...(target ? { targetId: target, target } : {}),
  ...(v ? { missV: v } : {}),
  ...(h ? { missH: h } : {}),
});
// A string of first-round shots: each at a new target, so each counts.
const firsts = (date, yd, hits, misses, miss = {}) => [
  ...Array.from({ length: hits }, (_, i) => shot(date, yd, true, { target: `h${yd}${i}${date}` })),
  ...Array.from({ length: misses }, (_, i) => shot(date, yd, false, { target: `m${yd}${i}${date}`, ...miss })),
];

test('progress: sessions, distance bands, recent vs earlier days', () => {
  const gun = {
    shots: [
      ...firsts('2026-10-01', 300, 3, 2),
      ...firsts('2026-10-08', 300, 2, 3),
      ...firsts('2026-11-01', 300, 4, 1),
      ...firsts('2026-11-15', 300, 5, 0),
      ...firsts('2026-12-01', 520, 2, 3),
    ],
  };
  const p = progressStats(gun, { unit: 'yd' });
  assert.deepEqual(
    p.sessions.map((s) => s.date),
    ['2026-10-01', '2026-10-08', '2026-11-01', '2026-11-15', '2026-12-01'],
  );
  assert.equal(p.hasEarlier, true);
  assert.deepEqual(p.recentDays, ['2026-11-01', '2026-11-15', '2026-12-01']);
  const b300 = p.bands.find((b) => b.from === 300);
  assert.deepEqual(b300.all, { firsts: 20, firstHits: 14 });
  assert.deepEqual(b300.recent, { firsts: 10, firstHits: 9 });
  assert.deepEqual(b300.earlier, { firsts: 10, firstHits: 5 });
  assert.equal(p.bands.find((b) => b.from === 500).all.firsts, 5);
  // One load only.
  assert.equal(progressStats(gun, { loadId: 'other' }).firsts.shots, 0);
  // Metric bands.
  assert.equal(progressStats(gun, { unit: 'm' }).bands[0].from, 200); // 300 yd = 274 m
});

test('advice: too few shots asks for more, and nothing else', () => {
  const a = practiceAdvice(progressStats({ shots: firsts('2026-12-01', 300, 3, 2) }));
  assert.deepEqual(
    a.map((x) => x.key),
    ['record'],
  );
});

test('advice: misses mostly left/right point to wind', () => {
  const gun = {
    shots: [
      ...firsts('2026-12-01', 400, 6, 3, { h: 'left' }),
      ...firsts('2026-12-01', 400, 0, 2, { h: 'right' }),
      ...firsts('2026-12-01', 400, 0, 1, { v: 'high' }),
    ],
  };
  const keys = practiceAdvice(progressStats(gun)).map((x) => x.key);
  assert.equal(keys[0], 'wind');
});

test('advice: misses consistently high point to truing, with where', () => {
  const gun = { shots: [...firsts('2026-12-01', 600, 6, 4, { v: 'high' }), ...firsts('2026-12-01', 300, 5, 0)] };
  const a = practiceAdvice(progressStats(gun));
  assert.equal(a[0].key, 'elev');
  assert.match(a[0].title, /go high/);
  assert.match(a[0].text, /most at 600–699 yd/);
  assert.equal(a[0].href, '#dope');
});

test('advice: where hits drop off, the one-shot range, and the trend', () => {
  const gun = {
    shots: [
      ...firsts('2026-09-01', 200, 3, 2),
      ...firsts('2026-09-05', 600, 1, 4),
      ...firsts('2026-09-10', 200, 4, 1),
      ...firsts('2026-11-01', 200, 5, 0),
      ...firsts('2026-11-15', 200, 5, 0),
      ...firsts('2026-12-01', 500, 3, 2),
    ],
  };
  const p = progressStats(gun);
  const hunter = practiceAdvice(p, { shooterType: 'hunter' });
  const by = Object.fromEntries(hunter.map((x) => [x.key, x]));
  assert.match(by.distance.title, /600–699 yd/);
  assert.match(by.confident.title, /one-shot range: 299 yd/);
  // Recent days 11-01, 11-15, 12-01: 13/15 = 87%; before: 8/15 = 53%.
  assert.match(by.trend.title, /Up 33 points/);
  // PRS shooters don't get a "confident to" range.
  assert.ok(!practiceAdvice(p, { shooterType: 'prs' }).some((x) => x.key === 'confident'));
});

test('advice: asks to mark misses when few are marked', () => {
  const gun = { shots: firsts('2026-12-01', 300, 6, 5) };
  assert.ok(practiceAdvice(progressStats(gun)).some((x) => x.key === 'mark'));
});

test('miss direction toggles per axis', () => {
  const s = { hit: false };
  setMissDir(s, 'v', 'high');
  setMissDir(s, 'h', 'left');
  assert.deepEqual([s.missV, s.missH], ['high', 'left']);
  setMissDir(s, 'v', 'low');
  assert.equal(s.missV, 'low');
  setMissDir(s, 'v', 'low');
  assert.equal(s.missV, undefined);
});
