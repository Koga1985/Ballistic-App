// DOPE cards for every load of a rifle: one range card per bullet weight,
// printed one per page, and small DOPE cards for every load.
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
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const go = async (h) => {
    await page.goto(BASE + '#' + h);
    await page.waitForTimeout(150);
  };

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.click('[data-action=shooter-type][data-type=""]');

  // A second bullet weight in the same rifle, with its own card span.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    const g = s.guns[0];
    const a = g.loads[0];
    a.card = { from: 100, to: 600, step: 100, unit: 'yd' };
    g.loads.push({
      ...JSON.parse(JSON.stringify(a)),
      id: 'heavy',
      name: 'Heavy',
      weight: 147,
      bc: 0.351,
      muzzleVelocity: 2650,
      card: { from: 200, to: 800, step: 200, unit: 'yd' },
      dope: [],
    });
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(150);
  const gun = (await db()).guns[0];

  // ---- Card tab links to every load
  await go('card');
  await page.click(`a[href="#cards/${gun.id}"]`);
  await page.waitForTimeout(200);
  const cards = await page.$$('.load-card');
  expect(errors, cards.length === 2, `two load cards: ${cards.length}`);
  const titles = await page.$$eval('.load-card h2', (h) => h.map((x) => x.textContent));
  expect(errors, /140/.test(titles[0]) && /147 gr Heavy/.test(titles[1]), `titles: ${titles}`);
  const firstCol = (i) => page.$$eval(`.load-card >> nth=${i} >> .card-table tbody tr`, (rs) => rs.map((r) => r.cells[0].textContent));
  expect(errors, (await firstCol(0)).join(',') === '100,200,300,400,500,600', `first load uses its span: ${await firstCol(0)}`);
  expect(errors, (await firstCol(1)).join(',') === '200,400,600,800', `second load uses its span: ${await firstCol(1)}`);
  // Different bullets, different holds at 600.
  const at600 = async (i) =>
    page.$$eval(`.load-card >> nth=${i} >> .card-table tbody tr`, (rs) => rs.find((r) => r.cells[0].textContent === '600').cells[1].textContent);
  expect(errors, (await at600(0)) !== (await at600(1)), `holds differ at 600: ${await at600(0)} vs ${await at600(1)}`);
  const hints = await page.$$eval('.hint', (h) => h.filter((x) => /Wind columns/.test(x.textContent)).length);
  expect(errors, hints === 1, `column explanation once: ${hints}`);
  await page.screenshot({ path: out('r15-every-load.png'), fullPage: true });

  // Printing: each load on its own page.
  await page.emulateMedia({ media: 'print' });
  const breaks = await page.$$eval('.load-card', (cs) => cs.map((c) => getComputedStyle(c).breakBefore));
  expect(errors, breaks[1] === 'page', `page break before the second load: ${breaks}`);
  await page.emulateMedia({ media: 'screen' });
  const pdfPage = await ctx.newPage();
  await pdfPage.goto(page.url());
  await pdfPage.waitForTimeout(200);
  await pdfPage.pdf({ path: out('r15-every-load.pdf'), format: 'Letter' });
  expect(errors, (await pdfPage.$$('.load-card')).length === 2, 'PDF page has both loads');
  await pdfPage.close();

  // Open one: the Card tab switches to that load.
  await page.click('.load-card >> nth=1 >> [data-action=card-open]');
  await page.waitForTimeout(200);
  expect(errors, (await page.evaluate(() => location.hash)) === '#card', 'back on the Card tab');
  expect(errors, (await db()).selection.loadId === 'heavy', 'heavy load selected');

  // ---- Small DOPE cards for every load
  await go('minicard');
  expect(errors, (await page.$$('.minicard')).length === 2, 'one load: two copies');
  await page.check('[data-minicard=allLoads]');
  await page.waitForTimeout(150);
  expect(errors, (await db()).settings.minicard.allLoads === true, 'saved as true');
  const mini = await page.$$eval('.minicard .mc-title', (t) => t.map((x) => x.textContent));
  expect(errors, mini.length === 4 && mini.filter((x) => /Heavy/.test(x)).length === 2, `two copies of each load: ${mini}`);
  await page.screenshot({ path: out('r15-mini-every-load.png'), fullPage: true });
  await page.uncheck('[data-minicard=allLoads]');
  await page.waitForTimeout(150);
  expect(errors, (await page.$$('.minicard')).length === 2, 'back to one load');

  // ---- one load only: no "every load" button
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.guns[0].loads = s.guns[0].loads.slice(0, 1);
    s.selection.loadId = s.guns[0].loads[0].id;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await go('card');
  expect(errors, !(await page.$(`a[href="#cards/${gun.id}"]`)), 'no every-load button for one load');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
