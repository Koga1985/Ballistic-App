const { chromium, devices } = require('playwright');
const { BASE, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => {
    window.__copied = null;
    navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (t) => {
          window.__copied = t;
        },
      },
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const txt = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  // Change saved data, then reload so the app reads it (a hash change alone would save the app's old copy over it).
  const setDb = async (fn) => {
    await page.evaluate((src) => {
      const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
      new Function('s', src)(s);
      localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
    }, fn);
    await page.reload();
    await page.waitForTimeout(150);
  };
  const view = async (on) => {
    const b = await page.$(`[data-action=quick-view][data-on="${on}"]`);
    if (b) {
      await b.click();
      await page.waitForTimeout(150);
    }
  };

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);

  // ---- 3. past the turret: 29 MIL of travel, a 1,400 yd shot
  await setDb("s.guns[0].optic.maxElevation = 6; s.guns[0].optic.turretUnits = 'MIL'; s.guns[0].optic.reticleUnits = 'MIL'; s.guns[0].optic.clickValue = 0.1;");
  await page.goto(BASE + '#shoot/1400');
  await page.reload();
  await page.waitForTimeout(200);
  await view(1);
  const quick = await txt('#app');
  console.log('quick:', quick.slice(0, 260));
  expect(
    errors,
    /U 6\.0/.test(quick) && /top of turret/.test(quick) && /hold over \d+\.\d MIL/.test(quick),
    'trigger view: dial 6.0, top of turret, then hold over',
  );
  await view(0);
  const full = await txt('#solution');
  console.log('full:', full.slice(0, 300));
  expect(errors, /U 6\.0/.test(full) && /then hold over/.test(full) && /past your scope's 6\.0 MIL of travel/.test(full), 'full view: split and warning');
  await page.screenshot({ path: out('r10-past-travel.png'), fullPage: true });
  await page.goto(BASE + '#card');
  await page.waitForTimeout(200);
  const lastRow = await page.evaluate(() => [...document.querySelectorAll('.card-table tbody tr')].map((r) => r.children[1].textContent.trim()));
  console.log('card elev column:', lastRow.join(' '));
  expect(
    errors,
    lastRow.some((x) => /^6\.0\+\d+\.\d$/.test(x)) && lastRow.some((x) => /^\d+\.\d$/.test(x)),
    'range card shows 6.0+x past the turret and plain values before',
  );

  // ---- 5. ammo temperature
  await setDb(
    "s.guns[0].optic.maxElevation = ''; const l = s.guns[0].loads[0]; l.mvTempF = 59; l.mvTempSensitivity = 1.5; s.conditions.tempF = 59; s.conditions.pressureInHg = 29.92;",
  );
  await page.goto(BASE + '#shoot/800');
  await page.reload();
  await page.waitForTimeout(200);
  await view(0);
  const before = await txt('#solution');
  await page.evaluate(() => {
    const d = document.querySelector('details[data-remember=conditions]');
    d.open = true;
  });
  await page.fill('[data-bind="cond.ammoTemp"]', '99');
  await page.dispatchEvent('[data-bind="cond.ammoTemp"]', 'change');
  await page.waitForTimeout(250);
  await page.reload();
  await page.waitForTimeout(200);
  const after = await txt('#solution');
  const mv = (t) => Number((t.match(/MV (\d[\d,]*) fps/) || [])[1]?.replace(',', ''));
  console.log('MV before/after:', mv(before), mv(after), '| summary:', await txt('#cond-sum'));
  expect(errors, mv(after) - mv(before) === 60, 'ammo 40 °F warmer than air at 1.5 fps/°F → +60 fps');
  expect(errors, /ammo 99/.test(await txt('#cond-sum')), 'conditions summary shows the ammo temperature');
  // older than 12 hours: ignored
  await setDb('s.conditions.ammoTempAt = new Date(Date.now() - 13 * 3600e3).toISOString();');
  await page.reload();
  await page.waitForTimeout(200);
  expect(errors, mv(await txt('#solution')) === mv(before), 'ammo temp older than 12 hours is ignored');

  // ---- 4. cold bore
  await page.goto(BASE + '#shoot/300');
  await page.reload();
  await page.waitForTimeout(200);
  await view(0);
  const coldShot = async (up, upDir, right, rightDir) => {
    await page.click('[data-action=shot-record][data-hit="1"]');
    await page.waitForTimeout(100);
    await page.fill('[data-cold=up]', up);
    await page.selectOption('[data-cold=updir]', upDir);
    await page.fill('[data-cold=right]', right);
    await page.selectOption('[data-cold=rightdir]', rightDir);
    await page.click('[data-action=cold-offset]');
    await page.waitForTimeout(100);
  };
  await coldShot('0.3', 'high', '0.1', 'left');
  console.log('toast 1:', await txt('#toast'));
  // pretend it was yesterday, then a second cold-bore shot today
  await setDb("for (const x of s.guns[0].shots) { x.date = '2026-01-01'; x.at = '2026-01-01T09:00:00Z'; }");
  await page.reload();
  await page.waitForTimeout(200);
  await coldShot('0.1', 'high', '0.1', 'left');
  console.log('toast 2:', await txt('#toast'));
  const plain = await txt('#solution');
  await setDb("for (const x of s.guns[0].shots) { x.date = '2026-01-0' + (x === s.guns[0].shots[0] ? '1' : '2'); x.at = x.date + 'T09:00:00Z'; }");
  await page.reload();
  await page.waitForTimeout(200);
  const corrected = await txt('#solution');
  console.log('corrected:', corrected.slice(0, 380));
  expect(
    errors,
    /Cold-bore correction applied/.test(corrected) && /0\.20 MIL high and 0\.10 MIL left/.test(corrected),
    'first shot of the day gets the cold-bore correction (avg 0.2 high, 0.1 left)',
  );
  const el = (t) => Number((t.match(/Elevation [UD] (\d+\.\d)/) || [])[1]);
  console.log('elev plain/corrected:', el(plain), el(corrected));
  expect(errors, Math.abs(el(plain) - el(corrected) - 0.2) < 0.051, 'dial is 0.2 MIL less for a cold bore that lands 0.2 high');
  await page.goto(BASE + `#shots/${(await db()).guns[0].id}`);
  await page.waitForTimeout(200);
  console.log('hit rates:', (await txt('#app')).match(/Cold-bore record.{0,200}/)?.[0]);
  await page.uncheck('[data-action=cold-apply]');
  await page.waitForTimeout(100);
  expect(errors, (await db()).guns[0].coldBoreApply === false, 'cold-bore correction can be turned off');
  await page.goto(BASE + '#shoot/300');
  await page.waitForTimeout(200);
  expect(errors, !/Cold-bore correction applied/.test(await txt('#solution')), 'turned off: no correction');

  // ---- 2. field test
  await page.goto(BASE + '#settings');
  await page.click('a[href="#fieldtest"]');
  await page.waitForTimeout(150);
  await page.click('[data-action=field-mark][data-key=weather][data-status=pass]');
  await page.click('[data-action=field-mark][data-key=compass][data-status=fail]');
  await page.fill('[data-field-note=compass]', 'Reads 12 degrees off my compass app');
  await page.dispatchEvent('[data-field-note=compass]', 'input');
  await page.waitForTimeout(100);
  await page.reload();
  await page.waitForTimeout(150);
  const ft = await txt('#app');
  console.log('field test:', ft.slice(0, 200));
  expect(errors, /2 of \d+ checked/.test(ft) && /1 with problems/.test(ft), 'field-test marks are counted and kept');
  await page.click('[data-action=field-report]');
  await page.waitForTimeout(150);
  const report = await page.evaluate(() => window.__copied);
  console.log(report);
  expect(
    errors,
    /OK   Weather at your spot/.test(report || '') && /FAIL Compass\n\s+Reads 12 degrees/.test(report || '') && /App v\d+/.test(report || ''),
    'report lists marks and notes',
  );
  await page.screenshot({ path: out('r10-fieldtest.png'), fullPage: true });

  // ---- 6. map stylesheet loads with the map only
  await page.goto(BASE + '#shoot');
  expect(errors, !(await page.$('link[href*="leaflet.css"]')), 'no map stylesheet at startup');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
