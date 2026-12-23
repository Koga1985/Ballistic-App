// Follow me: the position, rings and range move with the GPS, small moves
// are ignored, and the watch stops when you leave the map. Offline maps
// show their size in Settings, with a warning when storage isn't protected.
const { chromium, devices } = require('playwright');
const { BASE, ROOT, expect, finish } = require('./helpers.cjs');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], geolocation: { latitude: 44.5, longitude: -110.5 }, permissions: ['geolocation'] });
  const png = fs.readFileSync(ROOT + '/tests/e2e/fixtures/tile.png');
  await ctx.route(/tile\.(openstreetmap|opentopomap)\.org|basemap\.nationalmap\.gov/, (r) =>
    r.fulfill({ status: 200, contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } }),
  );
  let elevCalls = 0;
  await ctx.route(/api\.open-meteo\.com\/v1\/elevation/, (r) => {
    elevCalls++;
    const n = new URL(r.request().url()).searchParams.get('latitude').split(',').length;
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ elevation: Array(n).fill(1500) }),
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const out = async () => (await page.textContent('#map-out')).replace(/\s+/g, ' ');
  const rangeYd = async () => Number(((await out()).match(/(\d+) yd/) || [])[1]);

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  // A target 0.01° north (about 1216 yd).
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.map = { ...s.map, target: { lat: 44.51, lon: -110.5 }, me: null };
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(200);
  await page.goto(BASE + '#map');
  await page.waitForTimeout(400);
  await page.check('[data-action=map-follow]');
  await page.waitForTimeout(600);
  let st = await db();
  expect(errors, st.map.me && Math.abs(st.map.me.lat - 44.5) < 1e-6, 'first fix sets my position');
  expect(errors, /Following: GPS within about \d+ m/.test(await page.textContent('#follow-status')), 'status shows GPS accuracy');
  const r0 = await rangeYd();
  expect(errors, r0 > 1200 && r0 < 1230, `range at start ${r0}`);
  const calls0 = elevCalls;

  // Walk 300 yd north: the range shrinks and the rings move.
  await ctx.setGeolocation({ latitude: 44.5 + 0.00247, longitude: -110.5 });
  await page.waitForTimeout(700);
  const r1 = await rangeYd();
  expect(errors, Math.abs(r0 - r1 - 300) < 5, `range after walking 300 yd: ${r1}`);
  const ringAt = await page.$$eval('.ring-label', (l) => l.length);
  expect(errors, ringAt > 0, 'rings still drawn');

  // A 2 m GPS wobble is ignored.
  await ctx.setGeolocation({ latitude: 44.5 + 0.00247 + 0.000018, longitude: -110.5 });
  await page.waitForTimeout(500);
  expect(errors, (await rangeYd()) === r1, 'small wobble ignored');

  // Walking 10 m at a time reuses the height looked up within 30 m.
  const before = elevCalls;
  await ctx.setGeolocation({ latitude: 44.5 + 0.00247 + 0.00009, longitude: -110.5 });
  await page.waitForTimeout(500);
  expect(errors, elevCalls === before, `no new terrain lookup for a 10 m move (${elevCalls - before})`);
  expect(errors, elevCalls - calls0 <= 1, 'one terrain lookup for the 300 yd walk');

  // Leaving the map stops following; coming back shows it off.
  await page.goto(BASE + '#guns');
  await page.waitForTimeout(200);
  const saved = (await db()).map.me.lat;
  await ctx.setGeolocation({ latitude: 44.6, longitude: -110.5 });
  await page.waitForTimeout(500);
  expect(errors, (await db()).map.me.lat === saved, 'GPS not followed off the map');
  await page.goto(BASE + '#map');
  await page.waitForTimeout(300);
  expect(errors, !(await page.isChecked('[data-action=map-follow]')), 'Follow me off after leaving');

  // Settings shows offline maps' size, and the warning when unprotected.
  await page.goto(BASE + '#settings');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.map.saved = [
      {
        id: 'a1',
        name: 'North unit',
        layer: 'sat',
        bounds: [
          [44.4, -110.6],
          [44.5, -110.5],
        ],
        zMin: 12,
        zMax: 16,
        tiles: 900,
        bytes: 31457280,
        at: '2026-12-01',
      },
    ];
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(500);
  const backup = (await page.textContent('#backup')).replace(/\s+/g, ' ');
  expect(errors, /Offline maps: 1 area, about 30\.0 MB, kept separately/.test(backup), 'offline maps size in Settings');
  expect(errors, /In all, the app uses [\d.]+ MB of the [\d.]+ MB Chrome allows/.test(backup), "the phone's own storage figure");
  const prot = await page.evaluate(() => navigator.storage.persisted());
  expect(errors, prot || /may clear saved maps/.test(backup), `unprotected warning (persisted ${prot})`);
  await page.goto(BASE + '#map');
  await page.waitForTimeout(300);
  await page.evaluate(() => (document.querySelector('.offline-maps').open = true));
  expect(errors, /North unit.*900 tiles, about 30 MB/.test((await page.textContent('.offline-maps')).replace(/\s+/g, ' ')), 'measured size on the area');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
