// Red dot optics (scope-only fields hidden, sight height helper without a
// tube), the rifle's own caliber buttons first, and 10mm carbine velocity.
const { chromium, devices } = require('playwright');
const { BASE, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const f = (n, v) => page.fill(`[name="${n}"]`, String(v));
  const toast = async () => (await page.textContent('#toast')).replace(/\s+/g, ' ');
  const visible = (sel) => page.$eval(sel, (el) => !!el.offsetParent || el.getClientRects().length > 0);

  // ---- a 10mm carbine with a red dot
  await page.goto(BASE + '#gun/new');
  await f('name', 'Ruger LC Carbine');
  await f('caliber', '10mm Auto');
  await f('barrelLength', 16.1);
  expect(errors, await visible('[name="optic.tubeMm"]'), 'tube shown for a scope');
  await page.fill('[data-scope-search]', 'trijicon mro');
  await page.waitForTimeout(100);
  await page.click('[data-action=scope-pick] >> nth=0');
  await page.waitForTimeout(100);
  expect(errors, (await page.inputValue('[name="optic.kind"]')) === 'dot', 'picking a red dot sets the optic type');
  expect(errors, (await page.inputValue('[name="optic.name"]')) === 'Trijicon MRO', 'red dot name');
  expect(errors, !(await visible('[name="optic.tubeMm"]')), 'tube hidden for a red dot');
  expect(errors, !(await visible('[name="optic.calibratedMag"]')), 'SFP power hidden for a red dot');
  expect(errors, /dot window/.test(await toast()), 'toast explains the dot sight height');

  // Sight height helper works without a tube size.
  await page.click('#sh-helper summary');
  await page.fill('[data-sh="top"]', '2.3');
  await page.fill('[data-sh="bolt"]', '0.7');
  await page.click('[data-action=sight-height]');
  await page.waitForTimeout(100);
  expect(errors, (await page.inputValue('[name="sightHeight"]')) === '2.65', `dot sight height ${await page.inputValue('[name="sightHeight"]')}`);
  expect(errors, /center of the dot/.test(await toast()), 'sight height toast');
  await page.screenshot({ path: out('r26-reddot-form.png'), fullPage: true });

  // Switching back to a scope shows the tube again.
  await page.selectOption('[name="optic.kind"]', 'scope');
  expect(errors, await visible('[name="optic.tubeMm"]'), 'tube shown again for a scope');
  await page.selectOption('[name="optic.kind"]', 'dot');
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const gun = st.guns.find((g) => g.name === 'Ruger LC Carbine');
  expect(errors, gun && gun.optic.kind === 'dot' && Number(gun.optic.clickValue) === 0.5, `saved optic ${JSON.stringify(gun?.optic)}`);

  // ---- the load library: this rifle's caliber first, the rest folded away
  await page.goto(BASE + `#load/${gun.id}/new`);
  await page.waitForTimeout(150);
  const first = await page.$$eval('.card > .chips button', (els) => els.map((e) => e.textContent.trim()));
  expect(errors, JSON.stringify(first) === JSON.stringify(['10mm']), `own caliber first: ${first}`);
  expect(errors, !(await page.$eval('.more-cals', (d) => d.open)), 'other calibers folded away');
  await page.click('.card > .chips button');
  await page.waitForTimeout(100);
  await page.click('[data-action=lib-pick] >> nth=0');
  await page.waitForTimeout(100);
  const t = await toast();
  expect(errors, /pistol barrel/.test(t) && /isn't adjusted/.test(t), `10mm: no carbine guess (${t})`);
  const mv = Number(await page.inputValue('[name="muzzleVelocity"]'));
  expect(errors, [1275, 1160, 1050].includes(mv), `box velocity kept: ${mv}`);
  await page.screenshot({ path: out('r26-10mm-load.png'), fullPage: true });

  // A rifle with no recognised caliber shows every caliber, open.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.guns.push({ ...s.guns[0], id: 'nocal', name: 'Mystery', caliber: '', loads: [], zeroShifts: [] });
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.goto(BASE + '#load/nocal/new');
  await page.waitForTimeout(150);
  expect(errors, await page.$eval('.more-cals', (d) => d.open), 'no caliber: all calibers shown');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
