const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('dialog', (d) => d.accept());
  const f = (n, v) => page.fill(`[name="${n}"]`, String(v));
  await page.goto(BASE + '#gun/new');
  await f('name', 'Tikka CTR');
  await f('twist', 8);
  await f('barrelLife', 3000);
  await f('roundsBeforeLog', 400);
  await f('shift_0_name', 'Suppressor');
  await f('shift_0_up', 1);
  await f('shift_0_right', -0.5);
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  await page.fill('[data-lib-search]', '6.5 creedmoor 143');
  await page.click('[data-action=lib-pick] >> nth=0');
  await f('vitalIn', 6);
  await f('minVelocity', 1800);
  await f('minEnergy', 1000);
  await page.click('button[type=submit]');
  // Shoot: setup + lead + reticle
  await page.goto(BASE + '#shoot');
  await page.fill('[data-bind="shot.range"]', '400');
  await page.fill('[data-bind="shot.wind"]', '10');
  const before = (await page.textContent('#solution .val')).trim();
  await page.selectOption('[data-action=select-shift]', { index: 1 });
  await page.waitForTimeout(200);
  console.log('elev before/after suppressor:', before, '/', (await page.textContent('#solution .val')).trim());
  await page.click('summary:has-text("Moving target")');
  await page.click('[data-action=target-speed][data-mph="3"]');
  await page.click('[data-action=target-dir][data-dir=R]');
  console.log('lead:', (await page.textContent('.lead')).replace(/\s+/g, ' ').trim());
  console.log('reticle:', await page.getAttribute('svg.reticle', 'aria-label'));
  await page.check('[data-action=hold-elev]');
  await page.waitForTimeout(200);
  console.log('reticle hold-all:', await page.getAttribute('svg.reticle', 'aria-label'));
  await page.fill('[data-bind="shot.range"]', '900');
  await page.waitForTimeout(200);
  console.log('warnings @900:', await page.$$eval('.warn', (w) => w.map((x) => x.textContent).slice(0, 3)));
  await page.fill('[data-bind="shot.range"]', '400');
  await page.screenshot({ path: out('d1-shoot.png'), fullPage: true });
  // Card hunting
  await page.goto(BASE + '#card');
  console.log('hunting:', (await page.textContent('.card:has(h2:text("Hunting"))')).replace(/\s+/g, ' ').trim());
  console.log('struck rows:', await page.$$eval('tr.beyond', (r) => r.length));
  await page.screenshot({ path: out('d2-card.png'), fullPage: true });
  // Log
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  await page.click('a[href^="#log/"]');
  await f('rounds', 60);
  await page.click('button:has-text("Add")');
  await page.selectOption('[name=type]', 'clean');
  await page.click('button:has-text("Add")');
  await f('rounds', 20);
  await page.click('button:has-text("Add")');
  console.log('log stats:', (await page.textContent('.stats')).replace(/\s+/g, ' ').trim());
  await page.screenshot({ path: out('d3-log.png'), fullPage: true });
  // Chrono
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  await page.click('a[href^="#chrono/"]');
  await page.setInputFiles('[data-action=chrono-file]', ROOT + '/tests/e2e/fixtures/xero.csv');
  await page.waitForTimeout(200);
  console.log('chrono preview:', (await page.textContent('#chrono-preview')).replace(/\s+/g, ' ').trim());
  await f('tempF', 40);
  await page.click('button:has-text("Save session")');
  await page.fill('[data-chrono-paste]', '2731\n2735\n2729\n2733');
  await f('tempF', 85);
  await page.click('button:has-text("Save session")');
  console.log('TS:', (await page.textContent('body')).match(/[\d.]+ fps per °F/)?.[0]);
  await page.click('[data-action=chrono-use-ts]');
  await page.click('[data-action=chrono-use] >> nth=0');
  await page.screenshot({ path: out('d4-chrono.png'), fullPage: true });
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const l = st.guns[0].loads[0];
  console.log(
    'load MV',
    l.muzzleVelocity,
    'mvTempF',
    l.mvTempF,
    'sens',
    l.mvTempSensitivity,
    'sessions',
    l.chrono.length,
    'log',
    st.guns[0].log.length,
    'shift',
    st.guns[0].zeroShifts,
  );
  // DOPE with setup
  await page.goto(BASE + '#shoot');
  await page.click('[data-action=dope-from-shot]');
  await page.click('button:has-text("Save entry")');
  const st2 = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  console.log('dope setup:', JSON.stringify(st2.guns[0].loads[0].dope[0].setup));
  console.log('ERRORS', errors);
  await browser.close();
  finish(errors);
})();
