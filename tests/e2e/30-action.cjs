// Bolt gun or AR: the action field, the AR sight height check, and the
// sight height helper measuring at the barrel on an AR.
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
  const text = async (sel = '#app') => (await page.textContent(sel)).replace(/\s+/g, ' ');
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));

  await page.goto(BASE + '#gun/new');
  await page.waitForTimeout(150);
  await f('name', 'AR-15 16in');
  await f('caliber', '5.56');
  await f('barrelLength', 16);
  await page.selectOption('[name="action"]', 'ar');
  await page.waitForTimeout(100);
  expect(errors, /2\.5–2\.8 in/.test(await text('#toast')), 'AR with 1.5 in sight height gets a hint');
  await page.click('#sh-helper summary');
  expect(
    errors,
    /Top of tube to top of barrel/.test(await text('#sh-helper')) && /Barrel diameter there/.test(await text('#sh-helper')),
    'helper measures at the barrel',
  );
  expect(errors, !/top of bolt/.test(await page.$eval('#sh-helper', (d) => d.innerText)), 'bolt wording hidden');
  await page.screenshot({ path: out('r30-ar-form.png'), fullPage: true });
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(200);
  let st = await db();
  const ar = st.guns.find((g) => g.name === 'AR-15 16in');
  expect(errors, ar && ar.action === 'ar', `saved action ${ar && ar.action}`);

  await page.goto(BASE + '#checkup');
  await page.waitForTimeout(150);
  expect(errors, /on an AR\. With the scope on a riser mount it is usually 2\.5–2\.8 in/.test(await text()), 'checkup flags the AR sight height');

  await page.goto(BASE + '#guns');
  await page.waitForTimeout(150);
  expect(errors, /AR-style · 5\.56/.test(await text()), 'rifle list shows AR-style');

  // A bolt gun keeps the bolt wording.
  await page.goto(BASE + `#gun/${ar.id}`);
  await page.waitForTimeout(150);
  await page.selectOption('[name="action"]', 'bolt');
  await page.click('#sh-helper summary');
  const helper = await page.$eval('#sh-helper', (d) => d.innerText);
  expect(errors, /Top of tube to top of bolt/.test(helper) && !/top of barrel/.test(helper), 'bolt gun: helper measures at the bolt');
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(150);
  await page.goto(BASE + '#checkup');
  await page.waitForTimeout(150);
  const ck = await text();
  expect(errors, !/on an AR/.test(ck) && /a bolt gun is usually 1\.5–2\.2 in/.test(ck), 'bolt gun checkup wording');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
