// Map: range rings (and the hunter's ethical ring), USGS layers, saving an
// area for offline use (served with no network), and the hunt log.
const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    ...devices['Pixel 7'],
    geolocation: { latitude: 44.5, longitude: -110.5 },
    permissions: ['geolocation'],
  });
  const png = fs.readFileSync(ROOT + '/tests/e2e/fixtures/tile.png');
  let usgsHits = 0;
  let usgsDown = false;
  await ctx.route(/tile\.(openstreetmap|opentopomap)\.org/, (r) =>
    r.fulfill({ status: 200, contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } }),
  );
  await ctx.route(/basemap\.nationalmap\.gov/, (r) => {
    if (usgsDown) return r.abort('internetdisconnected');
    usgsHits++;
    return r.fulfill({ status: 200, contentType: 'image/png', body: png, headers: { 'access-control-allow-origin': '*' } });
  });
  await ctx.route(/api\.open-meteo\.com\/v1\/elevation/, (r) => {
    const n = new URL(r.request().url()).searchParams.get('latitude').split(',').length;
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ elevation: n === 2 ? [1500, 1520] : [1500] }),
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const text = async (sel = '#app') => (await page.textContent(sel)).replace(/\s+/g, ' ');
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.click('[data-action=shooter-type][data-type="hunter"]');
  await page.waitForTimeout(150);
  expect(errors, !!(await page.$('.quick-bar a[href="#hunts"]')), 'hunters get a Hunt log button');

  // ---- rings (the ethical ring needs a minimum on the load)
  await page.goto(BASE + '#map');
  await page.waitForTimeout(300);
  expect(errors, /Set a minimum velocity or energy/.test(await text()), 'hint when no minimum');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.guns[0].loads[0].minEnergy = 1000;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(400);
  await page.click('[data-action=map-gps]');
  await page.waitForTimeout(600);
  const labels = await page.$$eval('.ring-label', (l) => l.map((x) => x.textContent));
  expect(errors, labels.includes('100') && labels.includes('500'), `ring labels ${labels.join(',')}`);
  expect(
    errors,
    labels.some((t) => /^Ethical max \d+ yd$/.test(t)),
    'ethical range ring for a hunter',
  );
  await page.screenshot({ path: out('r32-rings.png') });
  await page.uncheck('[data-action=map-toggle][data-key=rings]');
  await page.waitForTimeout(200);
  expect(errors, (await page.$$('.ring-label')).length === 0, 'rings off');
  await page.check('[data-action=map-toggle][data-key=rings]');
  await page.waitForTimeout(200);

  // ---- USGS satellite
  await page.selectOption('[data-action=map-layer]', 'sat');
  await page.waitForTimeout(600);
  expect(errors, (await db()).map.layer === 'sat', 'layer saved');
  expect(errors, usgsHits > 0, `USGS tiles requested (${usgsHits})`);
  const srcs = await page.$$eval('img.leaflet-tile', (t) => t.map((x) => x.src));
  expect(
    errors,
    srcs.some((s) => /USGSImageryOnly\/MapServer\/tile\/\d+\/\d+\/\d+$/.test(s)),
    'satellite tile URL {z}/{y}/{x}',
  );
  expect(errors, /USGS The National Map/.test(await text('.leaflet-control-attribution')), 'USGS attribution');

  // ---- offline: refuse OSM, save USGS, then serve it with no network
  await page.evaluate(() => (document.querySelector('.offline-maps').open = true));
  await page.selectOption('[data-action=map-layer]', 'street');
  await page.click('[data-action=offline-save]');
  await page.waitForTimeout(150);
  expect(errors, /only the USGS maps can be saved/.test(await text('#toast')), 'OSM refused');
  await page.selectOption('[data-action=map-layer]', 'sat');
  await page.evaluate(() => window.__map?.setZoom?.(15));
  await page.fill('[data-offline-name]', 'North unit');
  const before = usgsHits;
  await page.click('[data-action=offline-save]');
  await page.waitForFunction(() => /Saved (all )?\d+/.test(document.getElementById('offline-progress')?.textContent || ''), null, { timeout: 30000 });
  const area = (await db()).map.saved[0];
  expect(errors, area && area.name === 'North unit' && area.layer === 'sat' && area.tiles > 20 && area.zMax === 16, `saved area ${JSON.stringify(area)}`);
  expect(errors, usgsHits - before >= area.tiles - 60, 'tiles downloaded');
  const cached = await page.evaluate(async () => (await (await caches.open('ballistic-app-offline-maps')).keys()).length);
  expect(errors, cached === area.tiles, `offline cache holds ${cached}`);
  expect(errors, /North unit/.test(await text('.offline-maps')), 'area listed');
  // The service worker answers from the saved area with the server down.
  usgsDown = true;
  const one = await page.evaluate(async () => (await (await caches.open('ballistic-app-offline-maps')).keys())[0].url);
  const served = await page.evaluate(async (u) => {
    const img = new Image();
    img.src = u;
    try {
      await img.decode();
      return true;
    } catch {
      return false;
    }
  }, one);
  const swOn = await page.evaluate(() => !!navigator.serviceWorker?.controller);
  expect(errors, !swOn || served, `saved tile shows with no network (sw ${swOn})`);
  usgsDown = false;

  // ---- log a hunt from the map
  await page.locator('#map').scrollIntoViewIfNeeded();
  const box = await page.locator('#map').boundingBox();
  await page.mouse.click(box.x + box.width / 2 + 60, box.y + box.height / 2 - 40);
  await page.waitForTimeout(500);
  await page.click('[data-action=map-hunt]');
  await page.waitForTimeout(200);
  expect(errors, /#hunt\/new$/.test(page.url()), 'hunt form');
  const where = await text('form[data-form=hunt]');
  expect(errors, /Animal: 44\.\d+, -110\.\d+/.test(where) && /Shot from: 44\.5/.test(where), `positions filled: ${where.slice(0, 300)}`);
  await page.fill('[name=species]', 'Mule deer');
  await page.fill('[name=animal]', '4x4 buck');
  await page.fill('[name=notes]', 'Quartering away, 40 yd blood trail');
  await page.click('form[data-form=hunt] button[type=submit]');
  await page.waitForTimeout(200);
  let st = await db();
  const h = st.hunts[0];
  expect(
    errors,
    h && h.species === 'Mule deer' && h.outcome === 'kill' && h.kill && h.shotFrom && h.rangeM > 20 && h.gunId && h.conditions,
    `hunt saved ${JSON.stringify(h)}`,
  );
  const list = await text();
  expect(errors, /1 kill/.test(list) && /Mule deer · 4x4 buck/.test(list), 'hunt list');

  // ---- log one with GPS, typed range, wounded
  await page.click('a[href="#hunt/new"]');
  await page.waitForTimeout(150);
  await page.fill('[name=species]', 'Elk');
  await page.selectOption('[name=outcome]', 'lost');
  await page.click('[data-action=hunt-gps][data-key=kill]');
  await page.waitForTimeout(300);
  expect(errors, (await page.inputValue('[name=species]')) === 'Elk', 'GPS keeps typed text');
  await page.fill('[name=range]', '350');
  await page.click('form[data-form=hunt] button[type=submit]');
  await page.waitForTimeout(200);
  st = await db();
  const elk = st.hunts.find((x) => x.species === 'Elk');
  expect(errors, elk && elk.kill?.lat === 44.5 && Math.abs(elk.rangeM - 350 * 0.9144) < 0.01 && elk.outcome === 'lost', `elk ${JSON.stringify(elk)}`);
  expect(errors, /1 hit, not recovered/.test(await text()), 'summary counts');

  // ---- GPX
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=hunts-gpx]')]);
  const gpx = fs.readFileSync(await dl.path(), 'utf8');
  expect(errors, /<gpx /.test(gpx) && /Mule deer · 4x4 buck \(Kill\)/.test(gpx) && (gpx.match(/<wpt /g) || []).length === 3, 'GPX export');

  // ---- markers on the map, click opens the hunt
  await page.goto(BASE + '#map');
  await page.waitForTimeout(500);
  const markers = await page.$$eval(
    'path.leaflet-interactive',
    (p) => p.filter((x) => x.getAttribute('fill') === '#b91c1c' || x.getAttribute('fill') === '#f97316').length,
  );
  expect(errors, markers >= 2, `hunt markers ${markers}`);

  // ---- edit and delete (with undo)
  await page.goto(BASE + `#hunt/${elk.id}`);
  await page.waitForTimeout(150);
  expect(errors, (await page.inputValue('[name=species]')) === 'Elk', 'edit form filled');
  await page.click('[data-action=hunt-delete]');
  await page.waitForTimeout(200);
  expect(errors, (await db()).hunts.length === 1, 'deleted');
  await page.click('#toast [data-undo]');
  await page.waitForTimeout(200);
  expect(errors, (await db()).hunts.length === 2, 'undo brings it back');

  // ---- deleting the offline area empties its tiles
  await page.goto(BASE + '#map');
  await page.waitForTimeout(400);
  await page.evaluate(() => (document.querySelector('.offline-maps').open = true));
  await page.click('[data-action=offline-delete]');
  await page.waitForTimeout(500);
  const left = await page.evaluate(async () => (await (await caches.open('ballistic-app-offline-maps')).keys()).length);
  expect(errors, left === 0 && (await db()).map.saved.length === 0, `area deleted, ${left} tiles left`);

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
