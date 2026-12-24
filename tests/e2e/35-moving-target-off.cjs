// A moving target's lead is shown plainly, turns off with one tap, and is
// never carried over to the next time the app opens.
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
  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  // The user's case: a 100 yd shot, holding everything.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.shot.rangeM = 91.44;
    s.shot.windMph = 0;
    s.shot.holdElev = true;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(300);
  expect(errors, !(await page.$('.mover-on')), 'no lead banner on a still target');
  await page.evaluate(() => document.querySelectorAll('details.mover').forEach((d) => (d.open = true)));
  await page.click('[data-action=target-speed][data-mph="8"]');
  await page.waitForTimeout(200);
  let t = await text();
  expect(errors, /Moving target on: 8 mph →, the hold includes lead\./.test(t), 'banner when lead is on');
  expect(errors, /Includes lead for the moving target/.test(t), 'picture says it includes lead');
  await page
    .locator('.mover-on')
    .first()
    .screenshot({ path: out('r35-banner.png') });
  // Quick view shows it too.
  await page.goto(BASE + '#quick');
  await page.waitForTimeout(200);
  expect(errors, !!(await page.$('.mover-on')), 'banner on the quick view');
  await page.click('.mover-on [data-action=target-speed][data-mph="0"]');
  await page.waitForTimeout(200);
  t = await text();
  expect(errors, !(await page.$('.mover-on')) && !/Includes lead/.test(t) && (await db()).shot.targetMph === 0, '"Target is still" turns lead off');
  // Back to the full view; on again, then reopen the app: off.
  await page.click('[data-action=quick-view][data-on="0"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelectorAll('details.mover').forEach((d) => (d.open = true)));
  await page.click('[data-action=target-speed][data-mph="15"]');
  await page.waitForTimeout(200);
  expect(errors, (await db()).shot.targetMph === 15, 'lead on before reopening');
  await page.reload();
  await page.waitForTimeout(300);
  expect(errors, !(await page.$('.mover-on')) && !/Includes lead/.test(await text()), 'reopened app: no lead');
  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
