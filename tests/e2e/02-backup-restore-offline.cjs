const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    geolocation: { latitude: 39.74, longitude: -104.99 },
    permissions: ['geolocation'],
    acceptDownloads: true,
  });
  // Pretend to be Android's share sheet.
  await ctx.addInitScript(() => {
    window.__shared = [];
    navigator.canShare = (d) => !!d?.files;
    navigator.share = async (d) => {
      window.__shared.push(d.files[0].name);
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('dialog', (d) => d.accept());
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
  await page.goto(BASE + '#gun/new');
  const f = (n, v) => page.fill(`[name="${n}"]`, String(v));
  await f('name', 'Tikka');
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-form="load"]');
  await f('weight', 140);
  await f('bc', 0.326);
  await f('muzzleVelocity', 2710);
  await f('diameter', 0.264);
  await page.click('button[type=submit]');
  await page.goto(BASE + '#dope');
  await f('range', 600);
  await f('elev', 3.9);
  await page.click('button:has-text("Save entry")');
  await f('range', 800);
  await f('elev', 5.7);
  await page.click('button:has-text("Save entry")');
  await page.click('#tabs a[data-tab=shoot]');
  console.log('banner on shoot:', await page.isVisible('.banner'));
  await page.screenshot({ path: out('b1-banner.png') });
  await page.click('.banner [data-action=share-backup]');
  await page.waitForTimeout(200);
  console.log('shared:', await page.evaluate(() => window.__shared), 'banner after:', await page.isVisible('.banner'));
  // Save file download
  await page.click('#tabs a[data-tab=settings]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=export]')]);
  const file = out(dl.suggestedFilename());
  await dl.saveAs(file);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  console.log('download:', dl.suggestedFilename(), 'dope in file:', backup.guns[0].loads[0].dope.length);
  // Delete a DOPE entry -> restore point -> restore
  await page.click('#tabs a[data-tab=dope]');
  await page.click('[data-action=delete-dope] >> nth=0');
  await page.waitForTimeout(300);
  console.log('dope after delete:', await page.$$eval('.dope-entry', (x) => x.length));
  await page.click('#tabs a[data-tab=settings]');
  await page.waitForSelector('#backup');
  console.log('restore points:', await page.$$eval('.snap-list li', (x) => x.map((l) => l.innerText.replace(/\s+/g, ' '))));
  await page.click('[data-action=restore-snapshot] >> nth=0');
  await page.waitForTimeout(300);
  await page.click('#tabs a[data-tab=dope]');
  await page.waitForSelector('[data-form=dope]');
  console.log('dope after restore:', await page.$$eval('.dope-entry', (x) => x.length));
  expect(errors, (await page.$$eval('.dope-entry', (x) => x.length)) === 2, 'restore point brings back the deleted DOPE entry');
  // Delete the whole load, then merge the backup file back in
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  await page.click('.load-links a[href^="#load/"] >> nth=0');
  await page.click('[data-action=delete-load]');
  await page.goto(BASE + '#settings');
  await page.setInputFiles('input[data-action=import]', file);
  await page.waitForSelector('.import-box');
  console.log('import box:', (await page.textContent('.import-box p')).trim());
  await page.screenshot({ path: out('b2-settings.png'), fullPage: true });
  await page.click('[data-action=import-merge]');
  console.log('toast:', await page.textContent('#toast'));
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  console.log('after merge loads/dope:', st.guns[0].loads.length, st.guns[0].loads[0]?.dope.length);
  expect(errors, st.guns[0].loads.length >= 1 && st.guns[0].loads[0]?.dope.length === 2, 'merging the backup restores the load and its DOPE');
  // Offline
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto(BASE + '#shoot');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('#solution, #quick-sol');
  console.log('offline opens in trigger view:', !!(await page.$('#quick-sol')));
  if (await page.$('#quick-sol')) await page.click('[data-action=quick-view][data-on="0"]');
  await page.waitForSelector('#solution');
  console.log('offline reload ok, badge visible:', await page.isVisible('#offline'), 'solution:', (await page.textContent('#solution .val')).trim());
  expect(errors, await page.isVisible('#offline'), 'Offline badge shows with no signal');
  expect(errors, /U \d/.test(await page.textContent('#solution .val')), 'a solution is shown offline');
  await page.click('[data-action=weather]');
  await page.waitForTimeout(500);
  console.log('offline weather toast:', await page.textContent('#toast'), '| lat:', await page.inputValue('[data-bind="cond.latitude"]'));
  await page.screenshot({ path: out('b3-offline.png') });
  await page.goto(BASE + '#card');
  console.log('card offline rows:', await page.$$eval('.card-table tbody tr', (r) => r.length));
  expect(errors, (await page.$$eval('.card-table tbody tr', (r) => r.length)) > 5, 'range card works offline');
  console.log('ERRORS', errors);
  await browser.close();
  finish(errors);
})();
