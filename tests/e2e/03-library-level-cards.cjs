const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  // Fake tilt sensor: phone tipped 7° uphill.
  await ctx.addInitScript(() => {
    window.DeviceOrientationEvent = window.DeviceOrientationEvent || function () {};
    const add = window.addEventListener.bind(window);
    window.addEventListener = (type, fn, opt) => {
      add(type, fn, opt);
      if (type === 'deviceorientation') {
        let n = 0;
        const t = setInterval(() => {
          fn({ alpha: 10, beta: 7 + (n % 2 ? 0.4 : -0.4), gamma: 0 });
          if (++n > 20) clearInterval(t);
        }, 50);
      }
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE + '#gun/new');
  await page.fill('[name=name]', 'Tikka CTR');
  await page.fill('[name=twist]', '8');
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  await page.fill('[data-lib-search]', '6.5 creedmoor 140');
  const items = await page.$$eval('.lib-list li', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
  console.log('LIB results:', items);
  await page.screenshot({ path: out('c1-library.png') });
  await page.click('[data-action=lib-pick] >> nth=0');
  for (const n of ['name', 'bullet', 'weight', 'diameter', 'dragModel', 'bc', 'muzzleVelocity']) console.log(' ', n, '=', await page.inputValue(`[name=${n}]`));
  await page.click('button[type=submit]');
  await page.goto(BASE + '#shoot');
  await page.fill('[data-bind="shot.range"]', '700');
  await page.fill('[data-bind="shot.wind"]', '10');
  await page.click('[data-action=level]');
  await page.waitForTimeout(1800);
  console.log('angle:', await page.inputValue('[data-bind="shot.look"]'), '| toast:', await page.textContent('#toast'));
  console.log('brackets:', (await page.textContent('.brackets')).replace(/\s+/g, ' '));
  await page.screenshot({ path: out('c2-shoot.png'), fullPage: true });
  await page.goto(BASE + '#card');
  console.log('card head:', await page.$$eval('.card-table th', (t) => t.map((x) => x.textContent)));
  await page.goto(BASE + '#minicard');
  await page.waitForSelector('.minicard');
  console.log(
    'minicard count',
    await page.$$eval('.minicard', (x) => x.length),
    'head',
    await page.$$eval('.minicard >> nth=0 >> th', (t) => t.map((x) => x.textContent)),
  );
  await page.screenshot({ path: out('c3-minicard.png'), fullPage: true });
  await page.selectOption('[data-minicard=layout]', 'da');
  await page.selectOption('[data-minicard=size]', 'wrist');
  await page.waitForTimeout(200);
  console.log(
    'DA head',
    await page.$$eval('.minicard >> nth=0 >> th', (t) => t.map((x) => x.textContent)),
    'row1',
    await page.$$eval('.minicard >> nth=0 >> tbody tr >> nth=0 >> td', (t) => t.map((x) => x.textContent)),
  );
  const box = await page.$eval('.minicard', (e) => {
    const r = e.getBoundingClientRect();
    return [r.width / 96, r.height / 96];
  });
  console.log('card inches', box);
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 816, height: 1056 });
  await page.screenshot({ path: out('c4-print.png') });
  await page.pdf({ path: out('c4-print.pdf'), format: 'Letter' });
  console.log('ERRORS', errors);
  await browser.close();
  finish(errors);
})();
