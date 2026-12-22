// Privacy page (what leaves the phone) and Share this app (QR code + link).
const { chromium, devices } = require('playwright');
const { BASE, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  const text = async () => (await page.textContent('#app')).replace(/\s+/g, ' ');

  // The safety note links to Privacy before anything is set up.
  await page.goto(BASE);
  await page.waitForTimeout(150);
  await page.click('.welcome a[href="#privacy"]');
  await page.waitForTimeout(150);
  let t = await text();
  expect(errors, /No account, no tracking, no ads/.test(t), 'privacy page from the safety note');
  expect(errors, /Get weather here.*GPS position to Open-Meteo/.test(t), 'weather: GPS to Open-Meteo');
  expect(errors, /Map.*OpenStreetMap.*OpenTopoMap/.test(t), 'map tiles');
  expect(errors, /Talk.*sends what you say to Google/.test(t), 'Talk: speech to Google');
  expect(errors, /part after #/.test(t), 'shared rifle links');
  await page.screenshot({ path: out('r18-privacy.png'), fullPage: true });

  // Settings lists both.
  await page.goto(BASE + '#settings');
  await page.waitForTimeout(150);
  expect(errors, !!(await page.$('a[href="#privacy"]')) && !!(await page.$('a[href="#shareapp"]')), 'Settings links');
  await page.click('a[href="#shareapp"]');
  await page.waitForSelector('#app-qr svg', { timeout: 5000 });
  t = await text();
  const url = BASE.replace(/#.*$/, '');
  expect(errors, t.includes(url), `shows the app address ${url}`);
  expect(errors, /Android:.*Add to Home screen/.test(t) && /iPhone:.*Add to Home Screen/.test(t), 'install steps');
  const qrCells = await page.$$eval('#app-qr svg path, #app-qr svg rect', (n) => n.length);
  expect(errors, qrCells > 0, 'QR code drawn');
  await page.click('[data-action=app-link-copy]');
  await page.waitForTimeout(150);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(errors, clip === url, `copied ${clip}`);
  // Opened from a page with a # in the address, the link still has none.
  await page.goto(BASE + '#shareapp');
  await page.waitForSelector('#app-qr svg');
  await page.click('[data-action=app-link-copy]');
  await page.waitForTimeout(100);
  expect(errors, !(await page.evaluate(() => navigator.clipboard.readText())).includes('#'), 'no # in the shared link');
  await page.screenshot({ path: out('r18-share-app.png'), fullPage: true });

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
