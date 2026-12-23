const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    geolocation: { latitude: 44.5, longitude: -110.5 },
    permissions: ['geolocation'],
    timezoneId: 'America/Denver',
  });
  await ctx.route(/api\.open-meteo\.com\/v1\/forecast/, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        elevation: 1500,
        current: { temperature_2m: 10, relative_humidity_2m: 50, surface_pressure: 845, wind_speed_10m: 8, wind_direction_10m: 270, wind_gusts_10m: 12 },
      }),
    }),
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const f = (n, v) => page.fill(`[name="${n}"]`, String(v));
  const txt = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  await page.goto(BASE + '#gun/new');
  await f('name', 'Tikka CTR');
  await f('twist', 8);
  await f('optic.name', 'Match scope');
  await f('sightHeight', 1.9);
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  await page.fill('[data-lib-search]', '6.5 creedmoor 140 match');
  await page.click('[data-action=lib-pick] >> nth=0');
  await page.click('button[type=submit]');

  // 5. sun
  await page.goto(BASE + '#shoot');
  console.log('sun before GPS:', await txt('#sun'));
  await page.click('[data-action=weather]');
  await page.waitForTimeout(800);
  console.log('sun after GPS:', await txt('#sun'));

  // 6. Kestrel
  await page.setInputFiles('[data-action=kestrel]', ROOT + '/tests/kestrel-sample.csv');
  await page.waitForTimeout(300);
  console.log(
    'kestrel temp/press/hum:',
    await page.inputValue('[data-bind="cond.temp"]'),
    await page.inputValue('[data-bind="cond.pressure"]'),
    await page.inputValue('[data-bind="cond.humidity"]'),
  );
  console.log(
    'kestrel source:',
    await txt('#wx'),
    '|',
    (await page.$$eval('.hint', (h) => h.map((x) => x.textContent))).find((t) => t.includes('Kestrel, reading')),
  );

  // 1. hit probability
  if (!(await page.evaluate(() => document.querySelector('details.more').open))) {
    await page.click('details.more > summary');
    await page.waitForTimeout(100);
  }
  await page.fill('[data-bind="shot.range"]', '600');
  await page.fill('[data-bind="shot.wind"]', '10');
  await page.click('#wez summary h2');
  await page.waitForTimeout(300);
  console.log('WEZ 12x18 @600:', await txt('#wez-out'));
  console.log(
    'DBG',
    await page.evaluate(() => [
      document.querySelector('details.more').open,
      document.getElementById('wez').open,
      !!document.querySelector('[data-wez=rangePm]'),
      location.hash,
    ]),
  );
  await page.fill('[data-wez=rangePm]', '30');
  await page.waitForTimeout(200);
  console.log('WEZ range ±30:', (await txt('#wez-out')).slice(0, 200));
  await page.fill('[data-wez=rangePm]', '5');

  // 2. stage card
  await page.fill('[data-bind="shot.range"]', '400');
  await page.$eval('#targets details', (d) => (d.open = true));
  await page.fill('[data-target-stage]', 'Stage 3');
  await page.fill('[data-target-name]', 'Plate');
  await page.click('[data-action=target-save]');
  await page.fill('[data-bind="shot.range"]', '725');
  await page.fill('[data-bind="shot.look"]', '-4');
  await page.$eval('#targets details', (d) => (d.open = true));
  await page.fill('[data-target-stage]', 'Stage 3');
  await page.fill('[data-target-name]', 'Ram');
  await page.click('[data-action=target-save]');
  await page.click('a[href="#stagecard"]');
  await page.waitForSelector('.minicard');
  console.log('stage card:', await txt('.minicard'));
  await page.screenshot({ path: out('f7-stagecard.png'), fullPage: true });
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: out('stagecard.pdf'), width: '8.5in', height: '11in' });
  await page.emulateMedia({ media: 'screen' });

  // 3. range-session log
  await page.goto(BASE + '#shoot');
  console.log('shotlog:', await txt('#shotlog'));
  await page.click('[data-action=shot-record][data-hit="1"]');
  await page.click('[data-action=shot-record][data-hit="0"]');
  await page.click('[data-action=shot-record][data-hit="1"]');
  console.log('shotlog after 3:', await txt('#shotlog'));
  await page.click('[data-action=shot-undo]');
  await page.click('a[href^="#progress/"]');
  await page.waitForSelector('.stats');
  console.log('hit rates:', (await txt('main')).slice(0, 600));

  // 4. ammo: set count, add a lot, log the shots
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  await page.click('a[href^="#ammo/"]');
  await page.waitForSelector('[data-form=ammo-lot]');
  await f('lot', 'H2231');
  await f('count', 60);
  await page.click('[data-form=ammo-lot] button[type=submit]');
  await page.waitForTimeout(200);
  await f('lowWarn', 59);
  await page.click('[data-form=ammo-count] button[type=submit]');
  await page.waitForTimeout(200);
  console.log('ammo:', (await txt('main')).slice(0, 300));
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  const gunHref = await page.getAttribute('a[href^="#log/"]', 'href');
  await page.goto(BASE + gunHref.replace('#log/', '#shots/'));
  await page.click('[data-action=shots-log]');
  await page.waitForTimeout(200);
  await page.goto(BASE + '#guns');
  console.log('rifle card after logging:', await txt('.card'));
  await page.goto(BASE + gunHref);
  console.log('log:', (await txt('.log-list')).slice(0, 200));
  await page.goto(BASE + '#shoot');
  console.log('low ammo on shoot tab:', (await page.$$eval('.warn-text', (w) => w.map((x) => x.textContent.trim()))).join(' | '));

  // 7. scopes: save DOPE, add another scope, switch
  await page.goto(BASE + '#shoot');
  const sol400 = async () => {
    await page.fill('[data-bind="shot.range"]', '400');
    await page.fill('[data-bind="shot.look"]', '0');
    await page.waitForTimeout(150);
    return (await txt('#solution .sol')).slice(0, 60);
  };
  console.log('match scope @400:', await sol400());
  await page.goto(BASE + gunHref.replace('#log/', '#gun/'));
  await page.click('[data-action=scope-add]');
  await page.waitForTimeout(200);
  await f('optic.name', 'Hunting 3-15');
  await page.selectOption('[name="optic.turretUnits"]', 'MOA');
  await f('optic.clickValue', 0.25);
  await f('sightHeight', 1.6);
  await f('zeroRange', 200);
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(200);
  console.log('rifle card:', await txt('.card p.muted'));
  await page.goto(BASE + '#shoot');
  console.log('hunting scope @400:', await sol400());
  await page.selectOption('[data-action=select-scope]', { index: 1 });
  await page.waitForTimeout(200);
  console.log('switched back @400:', await sol400());
  await page.screenshot({ path: out('f7-shoot.png'), fullPage: true });
  console.log('errors:', errors);
  await browser.close();
  finish(errors);
})();
