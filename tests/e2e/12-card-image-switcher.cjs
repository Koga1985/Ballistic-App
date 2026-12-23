const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async (d) => {
      const f = d.files[0];
      const b = new Uint8Array(await f.arrayBuffer());
      window.__shared = { name: f.name, type: f.type, b64: btoa(Array.from(b, (x) => String.fromCharCode(x)).join('')) };
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.fill('[data-bind="shot.wind"]', '10');
  // second load so the switcher shows
  const gid = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].id);
  await page.goto(BASE + `#load/${gid}/new`);
  await page.fill('[data-lib-search]', '6.5 creedmoor 143 eld-x');
  await page.click('[data-action=lib-pick] >> nth=0');
  await page.click('form[data-form=load] button[type=submit]');
  await page.waitForTimeout(150);
  await page.goto(BASE + '#card');
  await page.fill('[data-bind="card.to"]', '1200');
  await page.waitForTimeout(200);
  await page.click('[data-action=card-image]');
  await page.waitForFunction(() => window.__shared, null, { timeout: 5000 });
  const sh = await page.evaluate(() => window.__shared);
  console.log('shared:', sh.name, sh.type, sh.b64.length);
  expect(errors, sh.type === 'image/png' && sh.b64.length > 10000, 'range card shared as a PNG');
  fs.writeFileSync(out('r9-cardimage.png'), Buffer.from(sh.b64, 'base64'));
  await page.goto(BASE + '#quick');
  await page.waitForTimeout(200);
  console.log('quick switcher options:', await page.$$eval('#quick-profile option', (o) => o.map((x) => x.textContent)));
  await page.selectOption('#quick-profile', { index: 1 });
  await page.waitForTimeout(150);
  console.log('after switch, still quick:', await page.evaluate(() => !!document.getElementById('quick-sol')), await page.inputValue('#quick-profile'));
  expect(errors, await page.evaluate(() => !!document.getElementById('quick-sol')), 'switching load stays in Trigger view');
  await page.screenshot({ path: out('r9-quick.png') });
  console.log(
    'manifest shortcuts:',
    (await (await page.request.get(BASE + 'manifest.webmanifest')).json()).shortcuts.map((s) => s.url),
  );
  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
