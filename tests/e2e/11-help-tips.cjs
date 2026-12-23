const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => {
    errors.push('unexpected dialog: ' + d.message());
    d.accept();
  });
  const txt = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.click('[data-key=stationPressure]');
  console.log('tip:', (await txt('#tip-sheet')).slice(0, 90), '| open', await page.evaluate(() => document.getElementById('tip-sheet').open));
  await page.screenshot({ path: out('r9-tip.png') });
  await page.click('#tip-sheet .btn[data-close]');
  console.log('closed:', !(await page.evaluate(() => document.getElementById('tip-sheet').open)));
  // tip inside a form must not submit it
  const gid = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].id);
  await page.goto(BASE + '#gun/' + gid);
  await page.click('[data-key=focalPlane]');
  console.log('still on form:', await page.evaluate(() => location.hash), await txt('#tip-sheet h2'));
  await page.keyboard.press('Escape');
  await page.goto(BASE + '#help');
  console.log('help:', (await txt('main')).slice(0, 200));
  await page.screenshot({ path: out('r9-help.png'), fullPage: true });
  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
