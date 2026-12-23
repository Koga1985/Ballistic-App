const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
const fs = require('fs');
async function stub(ctx) {
  const png = fs.readFileSync(ROOT + '/tests/e2e/fixtures/tile.png');
  await ctx.route(/tile\.(openstreetmap|opentopomap)\.org/, (r) =>
    r.fulfill({ status: 200, contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } }),
  );
  await ctx.route(/api\.open-meteo\.com\/v1\/elevation/, (r) => {
    const n = new URL(r.request().url()).searchParams.get('latitude').split(',').length;
    const el = n === 2 ? [1500, 1540] : [1500];
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ elevation: el }), headers: { 'access-control-allow-origin': '*' } });
  });
}
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    geolocation: { latitude: 44.5, longitude: -110.5 },
    permissions: ['geolocation', 'clipboard-read', 'clipboard-write'],
  });
  await stub(ctx);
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
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  await page.fill('[data-lib-search]', '6.5 creedmoor 140 match');
  await page.click('[data-action=lib-pick] >> nth=0');
  await page.click('button[type=submit]');

  // 2. wind zones
  await page.goto(BASE + '#shoot');
  await page.fill('[data-bind="shot.range"]', '800');
  await page.fill('[data-bind="shot.wind"]', '10');
  await page.click('[data-action=wind-clock][data-deg="90"]');
  const windVal = async () => (await page.textContent('#solution .big:nth-child(2) .val')).trim();
  console.log('uniform 10 mph @800:', await windVal());
  await page.check('[data-action=wind-zones]');
  await page.fill('[data-zone-mph="0"]', '0');
  await page.fill('[data-zone-mph="1"]', '0');
  await page.waitForTimeout(200);
  console.log(
    'only far third 10 mph:',
    await windVal(),
    '|',
    (await page.$$eval('.warn', (w) => w.map((x) => x.textContent))).find((t) => t.startsWith('Wind by')),
  );
  await page.fill('[data-zone-mph="0"]', '10');
  await page.fill('[data-zone-mph="1"]', '10');
  await page.fill('[data-zone-mph="2"]', '0');
  await page.waitForTimeout(200);
  console.log('near+mid 10, far 0:', await windVal());
  await page.uncheck('[data-action=wind-zones]');

  // 6. wind guide
  await page.click('summary:has-text("Judging the wind")');
  await page.click('[data-action=wind-guide][data-mph="10"]');
  console.log('guide 8-12 -> wind box:', await page.inputValue('[data-bind="shot.wind"]'));
  await page.click('summary:has-text("Judging the wind")');
  await page.fill('[data-flag-angle]', '28');
  console.log('flag 28°:', await txt('#flag-out'));
  await page.click('[data-action=flag-wind]');
  console.log('flag -> wind box:', await page.inputValue('[data-bind="shot.wind"]'));
  await page.fill('[data-bind="shot.wind"]', '10');

  // 1. spotting
  await page.fill('[data-bind="shot.range"]', '600');
  await page.waitForTimeout(150);
  console.log('solution @600 10mph:', await txt('#solution .sol'));
  if (!(await page.evaluate(() => document.querySelector('details.more').open))) {
    await page.click('details.more > summary');
    await page.waitForTimeout(100);
  }
  await page.click('#spot summary');
  await page.fill('[data-spot=up]', '0.3');
  await page.fill('[data-spot=side]', '0.4');
  await page.click('[data-action=spot-dir][data-val=left]');
  console.log('spot out:', await txt('#spot-out'));
  await page.screenshot({ path: out('f1-spot.png'), fullPage: true });
  await page.click('[data-action=spot-use-wind]');
  await page.waitForTimeout(150);
  console.log('after use wind: box', await page.inputValue('[data-bind="shot.wind"]'), 'solution wind', await windVal());
  if (!(await page.evaluate(() => document.querySelector('details.more').open))) {
    await page.click('details.more > summary');
    await page.waitForTimeout(100);
  }
  await page.click('#spot summary');
  await page.fill('[data-spot=up]', '0.2');
  await page.click('[data-action=spot-dir][data-val=low]');
  await page.click('[data-action=spot-dope]');
  await page.waitForSelector('form[data-form=dope]');
  console.log('dope prefill:', await page.inputValue('[name=range]'), await page.inputValue('[name=elev]'), await page.inputValue('[name=notes]'));
  await page.click('form[data-form=dope] button[type=submit]');
  await page.waitForTimeout(200);

  // 4. load dev
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  await page.click('a[href^="#dev/"]');
  await f('name', 'H4350 ladder');
  await page.selectOption('[name=loadId]', { index: 1 });
  await page.click('button:has-text("Start test")');
  await page.waitForSelector('form[data-form=dev-row]');
  const ladder = [
    [40.0, 2600, 1.2],
    [40.3, 2632, 1.0],
    [40.6, 2661, 0.9],
    [40.9, 2668, 0.5],
    [41.2, 2672, 0.8],
    [41.5, 2701, 1.1],
  ];
  for (const [ch, v, g] of ladder) {
    await f('value', ch);
    await page.fill('[data-dev-paste]', [v - 6, v + 4, v + 2, v - 3, v + 3].join('\n'));
    await f('groupIn', g);
    await page.click('button:has-text("Add step")');
    await page.waitForTimeout(100);
  }
  console.log('dev notes:', await txt('.ld-notes'));
  console.log('chart:', !!(await page.$('svg.ld-chart .ld-flat')));
  await page.screenshot({ path: out('f2-loaddev.png'), fullPage: true });

  // 5. share
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  await page.click('a[href^="#sharegun/"]');
  await page.waitForSelector('#share-qr svg');
  await page.check('[data-action=share-dope]');
  await page.waitForTimeout(400);
  await page.click('[data-action=share-copy]');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  console.log('share link length', link.length, 'qr svg:', !!(await page.$('#share-qr svg')));
  await page.screenshot({ path: out('f3-share.png'), fullPage: true });
  const ctx2 = await browser.newContext({ ...devices['Pixel 7'] });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => errors.push('friend pageerror ' + e.message));
  await p2.goto(link.replace(/^https?:\/\/[^/]+\//, BASE));
  await p2.waitForSelector('[data-action=share-add]');
  console.log('friend sees:', (await p2.textContent('#incoming')).replace(/\s+/g, ' ').trim().slice(0, 200));
  await p2.click('[data-action=share-add]');
  await p2.waitForTimeout(300);
  console.log('friend rifles:', await p2.$$eval('#app h2', (h) => h.map((x) => x.textContent)));
  await ctx2.close();

  // 3. map
  await page.goto(BASE + '#map');
  await page.waitForSelector('.leaflet-container');
  await page.click('[data-action=map-gps]');
  await page.waitForTimeout(500);
  const box = await page.locator('#map').boundingBox();
  await page.mouse.click(box.x + box.width / 2 + 120, box.y + box.height / 2 - 60);
  await page.waitForTimeout(800);
  console.log('map out:', await txt('.map-facts'));
  await page.fill('[data-map-name]', 'Saddle buck');
  await page.fill('[data-map-stage]', 'North ridge');
  await page.click('[data-action=map-save]');
  await page.screenshot({ path: out('f4-map.png') });
  await page.click('[data-action=map-use]');
  await page.waitForSelector('[data-bind="shot.range"]');
  console.log(
    'shoot after map: range',
    await page.inputValue('[data-bind="shot.range"]'),
    'angle',
    await page.inputValue('[data-bind="shot.look"]'),
    'dir',
    await page.inputValue('[data-bind="shot.azimuth"]'),
  );
  console.log('saved target:', await page.$$eval('.tgt-main', (b) => b.map((x) => x.textContent.replace(/\s+/g, ' ').trim())));
  console.log('ERRORS', errors);
  await browser.close();
  finish(errors);
})();
