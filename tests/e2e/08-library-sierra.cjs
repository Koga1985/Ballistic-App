const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
const store = require('fs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '#gun/new');
  await page.fill('[name=name]', 'R');
  await page.fill('[name=twist]', '8');
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  await page.fill('[data-lib-search]', '6.5 creedmoor 140 match');
  await page.click('[data-action=lib-pick] >> nth=0');
  await page.click('button[type=submit]');
  await page.goto(BASE + '#shoot');
  for (const [r, h] of [
    [300, 1],
    [300, 1],
    [600, 0],
    [600, 1],
    [600, 1],
    [900, 0],
    [900, 1],
  ]) {
    await page.fill('[data-bind="shot.range"]', String(r));
    await page.click(`[data-action=shot-record][data-hit="${h}"]`);
  }
  await page.click('a[href^="#progress/"]');
  await page.waitForSelector('text=Cold-bore record');
  console.log((await page.textContent('main')).replace(/\s+/g, ' ').slice(0, 700));
  await page.screenshot({ path: out('f7-shots.png'), fullPage: true });
  console.log('errors', errors);
  await browser.close();
  finish(errors);
})();
