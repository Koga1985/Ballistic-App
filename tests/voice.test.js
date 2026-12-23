import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spokenSolution } from '../js/voice.js';

test('a red dot solution is spoken as inches at the target, not dialing', () => {
  const t = spokenSolution({
    range: 200,
    rangeUnit: 'yd',
    units: 'MOA',
    elev: 3.1,
    elevClicks: 6,
    wind: 1.2,
    windClicks: 2,
    windMph: 10,
    windClock: 3,
    lenHold: { up: 6.24, right: -2.04, unit: 'in' },
  });
  assert.equal(t, "200 yards. Wind 10 from 3 o'clock. Hold 6.2 inches high. Hold 2 inches left.");
  const m = spokenSolution({ range: 300, rangeUnit: 'm', units: 'MOA', elev: 0, wind: 0, lenHold: { up: -14.6, right: 0.2, unit: 'cm' } });
  assert.equal(m, '300 meters. Hold 15 centimeters low. No wind hold.');
});

test('a BDC is spoken as a hold and a mark, never clicks', () => {
  const t = spokenSolution({
    range: 400,
    rangeUnit: 'yd',
    units: 'MOA',
    elev: 7,
    elevClicks: 28,
    wind: 1,
    windClicks: 4,
    bdc: { up: 7.5, units: 'MOA', phrase: 'Put the target between the holdover mark 2 and the holdover mark 3, 50% of the way down.', wind: 1.2 },
  });
  assert.match(t, /^400 yards\. Hold 7\.5 M O A high\. Put the target between the holdover mark 2/);
  assert.match(t, /Hold right 1\.2 M O A\.$/);
  assert.doesNotMatch(t, /click/);
});
