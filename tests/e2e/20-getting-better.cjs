// Getting better: marking where a miss went, and the progress page from a
// shot record (trend, distance, misses, practice advice).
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
  const text = async () => (await page.textContent('#app')).replace(/\s+/g, ' ');

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.click('[data-action=shooter-type][data-type="range"]');
  await page.waitForTimeout(150);

  // ---- record a miss on the Shoot tab and mark where it went
  await go('shoot');
  const full = await page.$('[data-action=quick-view][data-on="0"]');
  if (full) {
    await full.click();
    await page.waitForTimeout(150);
  }
  expect(errors, !(await page.$('[data-action=miss-dir]')), 'no miss buttons before a miss');
  await page.click('[data-action=shot-record][data-hit="0"]');
  await page.waitForTimeout(150);
  expect(errors, (await page.$$('[data-action=miss-dir]')).length === 4, 'four miss-direction buttons after a miss');
  await page.click('[data-action=miss-dir][data-dir=high]');
  await page.click('[data-action=miss-dir][data-dir=left]');
  await page.waitForTimeout(100);
  let s = await db();
  let last = s.guns[0].shots.at(-1);
  expect(errors, last.missV === 'high' && last.missH === 'left', `miss marked high and left: ${last.missV} ${last.missH}`);
  expect(errors, (await page.getAttribute('[data-action=miss-dir][data-dir=high]', 'aria-pressed')) === 'true', 'High shows pressed');
  await page.click('[data-action=miss-dir][data-dir=high]');
  await page.waitForTimeout(100);
  last = (await db()).guns[0].shots.at(-1);
  expect(errors, !last.missV && last.missH === 'left', 'tapping High again clears it');
  await page.click('[data-action=shot-record][data-hit="1"]');
  await page.waitForTimeout(100);
  expect(errors, !(await page.$('[data-action=miss-dir]')), 'miss buttons go away after a hit');

  // ---- seed a shot record: five range days, misses mostly high at 600
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    const g = s.guns[0];
    const loadId = g.loads[0].id;
    let n = 0;
    const add = (date, yd, hits, misses, miss = {}) => {
      for (let i = 0; i < hits + misses; i++) {
        const hit = i < hits;
        g.shots.push({
          id: 'x' + n++,
          at: `${date}T10:${String(n % 60).padStart(2, '0')}:00.000Z`,
          date,
          rangeM: yd * 0.9144,
          loadId,
          targetId: `t${yd}-${i}-${date}`,
          target: `T${i}`,
          hit,
          cold: false,
          logged: true,
          ...(hit ? {} : miss),
        });
      }
    };
    g.shots = [];
    add('2026-09-01', 300, 3, 2, { missH: 'right' });
    add('2026-09-20', 600, 1, 4, { missV: 'high' });
    add('2026-10-10', 300, 4, 1, { missV: 'high' });
    add('2026-11-05', 300, 5, 0);
    add('2026-11-20', 600, 2, 3, { missV: 'high' });
    add('2026-12-10', 300, 5, 0);
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(150);
  const gunId = (await db()).guns[0].id;

  // ---- the page, from the Shoot tab's link
  await go('shoot');
  const fv = await page.$('[data-action=quick-view][data-on="0"]');
  if (fv) {
    await fv.click();
    await page.waitForTimeout(150);
  }
  await page.click(`a[href="#progress/${gunId}"]`);
  await page.waitForTimeout(200);
  const t = await text();
  expect(errors, /Getting better/.test(t), 'page title');
  expect(errors, /67%.*first-round hits.*20\/30/.test(t), `first-round tile: ${t.slice(0, 300)}`);
  const advice = await page.$$eval('.advice li', (ls) => ls.map((l) => l.dataset.key + ': ' + l.textContent.replace(/\s+/g, ' ').trim()));
  expect(errors, advice[0]?.startsWith('elev:') && /go high/.test(advice[0]) && /600–699 yd/.test(advice[0]), `elevation advice first: ${advice[0]}`);
  expect(
    errors,
    advice.some((a) => a.startsWith('distance:') && /600–699/.test(a)),
    `practice at 600: ${advice.join(' | ')}`,
  );
  expect(
    errors,
    advice.some((a) => a.startsWith('confident:') && /399 yd/.test(a)),
    'confident to 399 yd',
  );
  expect(
    errors,
    advice.some((a) => a.startsWith('trend:') && /Up/.test(a)),
    'trend up',
  );
  // Trend chart: one dot per day, a table, and a readout on tap.
  expect(errors, (await page.$$('.chart .dot')).length === 6, 'six days on the chart');
  await page.click('.chart rect.hit[data-i="5"]', { timeout: 5000 });
  await page.waitForTimeout(50);
  expect(errors, /2026-12-10: 5\/5 first-round hits \(100%\)/.test(await page.textContent('.chart-tip')), 'tap readout');
  // Distance meters with the "before" tick, and the miss split.
  const meters = await page.$$eval('.meters', (ms) => ms.map((m) => m.textContent.replace(/\s+/g, ' ').trim()));
  expect(errors, /300–399 yd 85% 17 of 20 first-round hits/.test(meters[0]) && /600–699 yd 30% 3 of 10/.test(meters[0]), `distance meters: ${meters[0]}`);
  expect(errors, (await page.$$('.m-tick')).length >= 1, 'earlier tick shown');
  expect(errors, /High \/ low \(elevation\) 8 8 high · 0 low.*Left \/ right \(wind\) 2 0 left · 2 right/.test(meters[1]), `miss split: ${meters[1]}`);
  expect(errors, /Hit rates: all shots/.test(t) && /Recent shots/.test(t), 'details still on the page');
  // Recent shots: the last 10, then all on request.
  const recentCount = () => page.$$eval('.card', (cs) => cs.find((c) => c.querySelector('h2')?.textContent === 'Recent shots').querySelectorAll('li').length);
  expect(errors, (await recentCount()) === 10, `last 10 shots: ${await recentCount()}`);
  await page.click('[data-action=shots-all]');
  await page.waitForTimeout(150);
  expect(errors, (await recentCount()) === 30, `all 30 after Show all: ${await recentCount()}`);
  await page.click('[data-action=shots-all]');
  await page.waitForTimeout(150);
  expect(errors, (await recentCount()) === 10, 'back to 10');
  await page.screenshot({ path: out('r15-progress.png'), fullPage: true });

  // ---- one load only; and the rifle page link
  await go(`rifle/${gunId}`);
  expect(errors, !!(await page.$(`a[href="#progress/${gunId}"]`)), 'rifle page links to Getting better');

  // ---- not enough data
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.guns[0].shots = s.guns[0].shots.slice(0, 4);
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(150);
  await go(`progress/${gunId}`);
  const few = await page.$$eval('.advice li', (ls) => ls.map((l) => l.dataset.key));
  expect(errors, few.length === 1 && few[0] === 'record', `asks for more shots: ${few}`);

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
