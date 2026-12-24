// Settings that silently change every hold are checked when the app opens:
// the angle goes back to level, wind from an earlier session asks to be
// checked, old weather says so next to the hold, and the quick view shows
// the warnings that change the hold.
const { chromium, devices } = require('playwright');
const { BASE, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  const text = async () => (await page.textContent('#app')).replace(/\s+/g, ' ');
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const setState = (fn) =>
    page.evaluate(
      `(() => { const s = JSON.parse(localStorage.getItem('ballistic-app/v1')); (${fn})(s); localStorage.setItem('ballistic-app/v1', JSON.stringify(s)); })()`,
    );
  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);

  // A fresh session with no wind and fresh weather: no banners.
  expect(errors, !(await page.$('.check-on')), 'no banners at first');

  // Set wind and an angle in this session: no "check it" yet; the angle shows.
  await page.fill('[data-bind="shot.wind"]', '10');
  await page.dispatchEvent('[data-bind="shot.wind"]', 'change');
  await page.fill('[data-bind="shot.look"]', '-25');
  await page.dispatchEvent('[data-bind="shot.look"]', 'change');
  await page.waitForTimeout(200);
  let t = await text();
  expect(errors, !/check it/.test(t), 'wind set now: no check banner');
  expect(errors, /Shot angle 25° down/.test(t), 'angle shown with the hold');
  const st = await db();
  expect(errors, st.shot.windAt && st.shot.windMph > 0, 'wind time saved');

  // Next day: wind dated yesterday, weather 6 hours old; reopen the app.
  await setState(
    `(s) => { s.shot.windAt = new Date(Date.now() - 26 * 3600e3).toISOString(); s.conditions.source = 'weather'; s.conditions.fetchedAt = new Date(Date.now() - 6 * 3600e3).toISOString(); }`,
  );
  await page.reload();
  await page.waitForTimeout(300);
  t = await text();
  expect(errors, (await db()).shot.lookAngleDeg === 0 && !/Shot angle/.test(t), 'angle back to level on opening');
  expect(errors, /Wind 10 mph from 3 o'clock\s*, set 26 h ago: check it\./.test(t), `wind check banner: ${(t.match(/Wind 10.{0,60}/) || [''])[0]}`);
  expect(errors, /Weather from 6 h ago: temperature and pressure may have changed\./.test(t), 'old weather banner');
  await page
    .locator('.check-on')
    .first()
    .screenshot({ path: out('r36-wind.png') });

  // "Still right" keeps the wind and hides the banner.
  await page.click('[data-action=wind-ok]');
  await page.waitForTimeout(200);
  expect(errors, !/check it/.test(await text()) && (await db()).shot.windMph === 10, '"Still right" keeps the wind');

  // Reopen, then "Clear" zeroes it.
  await page.reload();
  await page.waitForTimeout(300);
  await page.click('[data-action=wind-clear]');
  await page.waitForTimeout(200);
  expect(errors, !/check it/.test(await text()) && (await db()).shot.windMph === 0, '"Clear" zeroes the wind');

  // Changing the wind also clears the banner.
  await setState(`(s) => { s.shot.windMph = 6; s.shot.windAt = new Date(Date.now() - 3 * 86400e3).toISOString(); }`);
  await page.reload();
  await page.waitForTimeout(300);
  expect(errors, /check it/.test(await text()), 'banner back with old wind');
  await page.fill('[data-bind="shot.wind"]', '8');
  await page.dispatchEvent('[data-bind="shot.wind"]', 'change');
  await page.waitForTimeout(200);
  expect(errors, !/check it/.test(await text()), 'a new wind clears it');

  // Quick view: angle, SFP power, wind by distance, Coriolis.
  await setState(
    `(s) => { const o = s.guns[0].optic; o.focalPlane = 'SFP'; o.calibratedMag = 10; o.magMax = 18; o.magMin = 3; o.powerNow = 6; s.shot.coriolis = true; s.shot.azimuthDeg = null; s.shot.targetId = ''; s.settings.quickView = true; }`,
  );
  await page.reload();
  await page.waitForTimeout(300);
  await setState(
    `(s) => { s.shot.lookAngleDeg = 15; s.shot.targetId = 'keep'; s.shot.windZonesOn = true; s.shot.windZones = [{ mph: 5, fromDeg: 90 }, { mph: 8, fromDeg: 90 }, { mph: 10, fromDeg: 90 }]; }`,
  );
  await page.reload();
  await page.waitForTimeout(300);
  const q = await text();
  expect(errors, /Shot angle 15° up/.test(q), 'quick view: angle (kept with a saved target picked)');
  expect(errors, /SFP at 6×: holds converted/.test(q), 'quick view: SFP power');
  expect(errors, /Wind by distance/.test(q), 'quick view: wind by distance');
  expect(errors, /Coriolis needs your location and direction/.test(q), 'quick view: Coriolis');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
