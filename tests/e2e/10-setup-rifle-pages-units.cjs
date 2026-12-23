const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => {
    window.__wake = 0;
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        request: async () => {
          window.__wake++;
          return { addEventListener() {}, release: async () => {} };
        },
      },
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => {
    errors.push('unexpected dialog: ' + d.message());
    d.accept();
  });
  const f = (n, v) => page.fill(`[name="${n}"]`, String(v));
  const txt = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  const shot = (n) => page.screenshot({ path: out(`r9-${n}.png`), fullPage: true });

  await page.goto(BASE);
  console.log('welcome:', (await txt('main')).slice(0, 120));
  await shot('welcome');
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  console.log('sample shoot:', (await txt('#solution')).slice(0, 140));
  console.log('wake lock requests:', await page.evaluate(() => window.__wake));
  expect(errors, (await page.evaluate(() => window.__wake)) >= 1, 'screen kept on for the Shoot tab');
  console.log(
    'more open?',
    await page.evaluate(() => document.querySelector('details.more').open),
    'cond open?',
    await page.evaluate(() => document.querySelector('details[data-remember=conditions]').open),
  );
  await page.click('details.more > summary');
  await page.waitForTimeout(100);
  await page.reload();
  console.log('more remembered open:', await page.evaluate(() => document.querySelector('details.more').open));
  expect(errors, await page.evaluate(() => document.querySelector('details.more').open), 'More tools stays open after a reload');
  await shot('shoot-full');

  await page.goto(BASE + '#guns');
  console.log('rifles list:', await txt('main'));
  await shot('rifles');
  await page.click('.rifle-link');
  await page.waitForTimeout(150);
  console.log('rifle page:', (await txt('main')).slice(0, 400));
  await shot('rifle');
  await page.goto(BASE + '#guns');
  await page.click('[data-action=sample-remove]');
  await page.waitForTimeout(200);
  console.log('after remove:', (await txt('main')).slice(0, 60), '| toast:', await txt('#toast'));
  await page.click('#toast [data-undo]');
  await page.waitForTimeout(200);
  await page.goto(BASE + '#guns');
  console.log('after undo:', (await txt('main')).slice(0, 80));
  expect(errors, (await txt('main')).includes('Sample 6.5 Creedmoor'), 'Undo puts the sample rifle back');
  await page.click('[data-action=sample-remove]');
  await page.waitForTimeout(100);

  // real setup
  await page.goto(BASE);
  await page.click('text=Set up my rifle');
  await f('name', 'Tikka T3x');
  await f('caliber', '6.5 Creedmoor');
  await f('twist', 8);
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  await page.fill('[data-lib-search]', '6.5 creedmoor 147 eld match');
  await page.click('[data-action=lib-pick] >> nth=0');
  await page.click('form[data-form=load] button[type=submit]');
  await page.waitForTimeout(200);
  console.log('hash after load:', await page.evaluate(() => location.hash));
  expect(errors, (await page.evaluate(() => location.hash)) === '#setup', 'first load goes to the setup checklist');
  console.log('setup:', (await txt('main')).slice(0, 500));
  await page.click('[data-action=setup-zero-ok]');
  await shot('setup');
  await page.click('[data-action=setup-done]:not([data-skip])');
  await page.waitForTimeout(200);
  console.log('trigger view default:', await page.evaluate(() => !!document.getElementById('quick-sol')));
  expect(errors, await page.evaluate(() => !!document.getElementById('quick-sol')), 'Trigger view is the default after setup');

  // metric units
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.settings.rangeUnit = 'm';
    s.settings.tempUnit = 'C';
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
    location.reload();
  });
  await page.waitForTimeout(400);
  const gid = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].id);
  await page.goto(BASE + '#gun/' + gid);
  await page.reload();
  const labels = await page.$$eval('form label', (ls) => ls.map((l) => l.childNodes[0].textContent.trim()).filter((t) => /\(/.test(t)));
  console.log('metric gun labels:', labels.join(' | '));
  console.log('zero shown:', await page.inputValue('[name=zeroRange]'), 'sight:', await page.inputValue('[name=sightHeight]'));
  await f('zeroRange', 100);
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(100);
  console.log('zero stored yd:', await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].zeroRange));
  expect(
    errors,
    Math.abs((await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].zeroRange)) - 109.36) < 0.01,
    '100 m zero is stored as 109.36 yd',
  );
  console.log('rifle page metric:', (await txt('main')).slice(0, 200));
  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
