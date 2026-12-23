const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => {
    window.__opened = [];
    window.open = (u) => {
      window.__opened.push(u);
      return null;
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => {
    errors.push('dialog ' + d.message());
    d.accept();
  });
  const txt = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  await page.goto(BASE + '#gun/new');
  await page.fill('[name=name]', 'AR-10');
  await page.fill('[data-scope-search]', 'tango dmr');
  console.log('results:', await txt('#scope-results'));
  await page.click('[data-action=scope-pick] >> nth=0');
  const v = async (n) => page.inputValue(`[name="${n}"]`);
  console.log(
    'filled:',
    await v('optic.name'),
    '|',
    await v('optic.turretUnits'),
    await v('optic.clickValue'),
    await v('optic.reticleUnits'),
    await v('optic.focalPlane'),
    'elev',
    await v('optic.maxElevation'),
    'tube',
    await v('optic.tubeMm'),
  );
  console.log('toast:', await txt('#toast'));
  // sight height helper: 2.0 in top-of-tube to top-of-bolt, 0.70 bolt -> 2.0 - 0.669 + 0.35 = 1.68
  await page.click('#sh-helper summary');
  await page.fill('[data-sh=top]', '2.0');
  await page.click('[data-action=sight-height]');
  console.log('sight height:', await v('sightHeight'), '|', await txt('#toast'));
  expect(errors, (await v('sightHeight')) === '1.68', 'sight height helper: 2.0 in, 0.70 in bolt, 34 mm tube = 1.68 in');
  await page.screenshot({ path: out('r10-gunform.png'), fullPage: true });
  // lookup link
  await page.fill('[name="optic.name"]', 'Burris XTR III 5.5-30x56');
  await page.click('[data-action=scope-lookup]');
  console.log('opened:', await page.evaluate(() => window.__opened));
  expect(errors, (await page.evaluate(() => window.__opened[0] || '')).includes('Burris%20XTR%20III'), 'Look up specs opens a search for the typed scope');
  await page.fill('[data-scope-search]', 'burris xtr');
  console.log('not found:', await txt('#scope-results'));
  await page.fill('[name="optic.name"]', 'Sig Sauer Tango-DMR 3-18x44');
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(200);
  const g = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0]);
  console.log('saved optic:', JSON.stringify(g.optic), 'sh', g.sightHeight);
  expect(errors, g.optic.clickValue === 0.1 && g.optic.maxElevation === 45 && g.optic.focalPlane === 'FFP', 'library values are saved with the rifle');
  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
