// Red dot holds: inches at the target on the Shoot tab (trigger and full
// view), the dot picture, range card and checkup; the DNT ZULUS HD as a
// digital scope.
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
  const go = async (h) => {
    await page.goto(BASE + '#' + h);
    await page.waitForTimeout(150);
  };
  const text = async (sel = '#app') => (await page.textContent(sel)).replace(/\s+/g, ' ');
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.click('[data-action=shooter-type][data-type="range"]');
  await page.waitForTimeout(150);
  const gunId = (await db()).guns[0].id;

  // ---- put an EOTech on the sample rifle
  await go(`gun/${gunId}`);
  await page.fill('[data-scope-search]', 'eotech exps3');
  await page.waitForTimeout(100);
  await page.click('[data-action=scope-pick] >> nth=0');
  expect(errors, (await page.inputValue('[name="optic.dotMoa"]')) === '1', 'dot size filled');
  expect(errors, (await page.inputValue('[name="optic.ringMoa"]')) === '68', 'ring size filled');
  const travelShown = await page.$eval('[name="optic.maxElevation"]', (el) => el.getClientRects().length > 0);
  expect(errors, !travelShown, 'elevation travel hidden for a red dot');
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);

  // ---- Shoot tab, trigger view: hold in inches, no dialing
  await go('shoot');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.shot.rangeM = 300 * 0.9144;
    s.shot.windMph = 10;
    s.shot.windFromDeg = 90;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await go('shoot');
  const tv = await page.$('[data-action=quick-view][data-on="1"]');
  if (tv) {
    await tv.click();
    await page.waitForTimeout(150);
  }
  const q = await text('#quick-sol');
  expect(errors, /Hold\s*[\d.]+ ↑/.test(q) && /in high/.test(q), `trigger view hold in inches: ${q}`);
  expect(errors, !/Dial/.test(q) && !/clicks/.test(q), 'no dialing in trigger view');
  expect(errors, /in at the target/.test(q), 'wind brackets in inches');
  await page.screenshot({ path: out('r27-trigger.png'), fullPage: true });

  // Full view: hold blocks, the dot picture, no turret warnings.
  await page.click('[data-action=quick-view][data-on="0"]');
  await page.waitForTimeout(150);
  const sol = await text('#solution');
  expect(errors, /Hold [\d.]+ in high/.test(sol), `full view hold: ${sol.slice(0, 200)}`);
  expect(errors, !/clicks/.test(sol.split('Save to DOPE')[0]), 'no clicks in full view');
  expect(errors, (await page.$$('#solution .rd-ring')).length === 1 && (await page.$$('#solution .rd-dot')).length === 1, 'dot and ring drawn');
  expect(errors, !(await page.$('#solution [data-action=hold-elev]')), 'no "hold elevation too" box for a red dot');
  await page.screenshot({ path: out('r27-full.png'), fullPage: true });

  // ---- range card: Hold in, no clicks column
  await go('card');
  const head = await page.$$eval('.card-table thead th', (els) => els.map((e) => e.textContent.trim()));
  expect(errors, head[1] === 'Hold in' && !head.includes('Clicks'), `card head ${head}`);
  const cell = await page.$eval('.card-table tbody tr:last-child td:nth-child(2)', (e) => e.textContent.trim());
  expect(errors, /^[↑↓][\d.]+$/.test(cell), `card hold cell ${cell}`);
  expect(errors, /inches at the target/.test(await text()), 'card explains inches');

  // ---- checkup leaves out turret tips
  await go('checkup');
  expect(errors, !/elevation travel/.test(await text()), 'no elevation travel tip for a red dot');

  // ---- DNT ZULUS HD: digital, no click value needed, holds in inches
  await go(`gun/${gunId}`);
  await page.fill('[data-scope-search]', 'zulus 5-20');
  await page.waitForTimeout(100);
  expect(errors, /Digital/.test(await text('#scope-results')), 'ZULUS listed as digital');
  await page.click('[data-action=scope-pick] >> nth=0');
  expect(errors, (await page.inputValue('[name="optic.kind"]')) === 'digital', 'optic type digital');
  expect(errors, (await page.inputValue('[name="optic.name"]')) === 'DNT Optics ZULUS HD V2 5-20x', 'ZULUS name');
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);
  const g = (await db()).guns.find((x) => x.id === gunId);
  expect(errors, g.optic.kind === 'digital', `saved digital: ${JSON.stringify(g.optic)}`);
  await go('shoot');
  const sol2 = await text('#solution');
  expect(errors, /Hold [\d.]+ in high/.test(sol2) && (await page.$$('#solution .rd-dot')).length === 0, 'digital: inches, reticle not a dot');
  await go('checkup');
  expect(errors, !/No click value/.test(await text()), 'no click value fix for a digital scope');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
