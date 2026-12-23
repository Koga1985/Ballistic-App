const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], geolocation: { latitude: 39.74, longitude: -104.99 }, permissions: ['geolocation'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text()));
  page.on('dialog', (d) => {
    console.log('DIALOG:', d.message());
    d.accept();
  });
  await page.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({
      json: {
        elevation: 1609,
        current: {
          time: 'now',
          temperature_2m: 45,
          relative_humidity_2m: 30,
          surface_pressure: 836.2,
          wind_speed_10m: 9,
          wind_direction_10m: 250,
          wind_gusts_10m: 16,
        },
      },
    }),
  );
  await page.goto(BASE);
  await page.screenshot({ path: out('shot0-empty.png') });
  await page.click('a[href="#gun/new"] >> nth=0');
  const f = async (n, v) => page.fill(`[name="${n}"]`, String(v));
  await f('name', 'Tikka T3x CTR');
  await f('caliber', '6.5 Creedmoor');
  await f('barrelLength', 24);
  await f('twist', 8);
  await f('optic.name', 'Vortex Razor HD Gen III 6-36x56');
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-form="load"]');
  await f('name', 'Hornady ELD-M');
  await f('bullet', '140 gr ELD-M');
  await f('weight', 140);
  await f('diameter', 0.264);
  await f('bc', 0.326);
  await f('muzzleVelocity', 2710);
  await page.click('button[type=submit]');
  // second load
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  await page.click('a.btn:has-text("Add load")');
  await f('name', 'Hornady ELD-M');
  await f('weight', 147);
  await f('diameter', 0.264);
  await f('bc', 0.351);
  await f('muzzleVelocity', 2650);
  await page.click('button[type=submit]');
  await page.screenshot({ path: out('shot1-rifles.png'), fullPage: true });
  await page.click('#tabs a[data-tab=shoot]');
  await page.click('[data-action=weather]');
  await page.waitForTimeout(500);
  await page.fill('[data-bind="shot.azimuth"]', '0');
  await page.click('[data-action="use-weather-wind"]').catch((e) => console.log('no use-wind', e.message));
  await page.fill('[data-bind="shot.range"]', '800');
  await page.waitForTimeout(200);
  console.log('SOLUTION:', (await page.textContent('#solution')).replace(/\s+/g, ' ').slice(0, 400));
  console.log('AIR:', await page.textContent('#air'));
  await page.screenshot({ path: out('shot2-shoot.png'), fullPage: true });
  await page.click('[data-action=dope-from-shot]');
  await page.waitForSelector('[data-form="dope"]');
  console.log('prefill elev', await page.inputValue('[name=elev]'), 'wind', await page.inputValue('[name=wind]'));
  await page.fill('[name=elev]', '5.6');
  await page.fill('[name=notes]', 'confirmed 3 hits');
  await page.click('button:has-text("Save entry")');
  await page.click('[data-action="true-mv"]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: out('shot3-dope.png'), fullPage: true });
  // check selected load switching keeps dope separate
  const opts = await page.$$eval('#profile option', (os) => os.map((o) => o.textContent));
  console.log('OPTIONS', opts);
  await page.selectOption('#profile', { index: 1 });
  await page.waitForTimeout(200);
  console.log('147 dope text:', (await page.textContent('#app')).includes('Nothing saved yet'));
  await page.click('#tabs a[data-tab=card]');
  await page.selectOption('#profile', { index: 0 });
  await page.waitForTimeout(200);
  console.log('CARD rows', await page.$$eval('.card-table tbody tr', (r) => r.length));
  await page.screenshot({ path: out('shot4-card.png'), fullPage: true });
  await page.click('#tabs a[data-tab=settings]');
  await page.check('[data-setting=night]');
  await page.click('#tabs a[data-tab=shoot]');
  await page.screenshot({ path: out('shot5-night.png') });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  console.log(
    'MV now',
    stored.guns[0].loads[0].muzzleVelocity,
    'dope',
    stored.guns[0].loads.map((l) => l.dope.length),
  );
  console.log('ERRORS', errors);
  await browser.close();
  finish(errors);
})();
