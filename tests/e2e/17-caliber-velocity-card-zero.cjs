// Round 11: caliber-aware library, barrel-length velocity estimate, the
// "velocity not confirmed" note, per-load range card spans, adding several
// factory loads at once, and zero crossings.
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
  const setDb = async (fn) => {
    await page.evaluate((src) => {
      const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
      new Function('s', src)(s);
      localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
    }, fn);
    await page.reload();
    await page.waitForTimeout(150);
  };
  const go = async (h) => {
    await page.goto(BASE + '#' + h);
    await page.waitForTimeout(150);
  };
  const text = async () => (await page.textContent('#app')).replace(/\s+/g, ' ');

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);

  // A 16 in 5.56 AR, no loads yet.
  await setDb(`
    const g = JSON.parse(JSON.stringify(s.guns[0]));
    Object.assign(g, { id: 'ar', name: 'AR-15', caliber: '5.56 NATO', barrelLength: 16, sightHeight: 2.6, zeroRange: 50, twist: 7, sample: false, loads: [], log: [], shots: [], loadDev: [] });
    s.guns.push(g);
  `);

  // ---- 5. add several factory loads at once
  await go('rifle/ar');
  expect(errors, !!(await page.$('a[href="#addloads/ar"]')), 'rifle page offers "Add factory loads"');
  await go('addloads/ar');
  const items = await page.$$eval('[data-addload]', (els) => els.map((e) => e.closest('li').textContent.replace(/\s+/g, ' ')));
  const bad = items.filter((t) => /\b308\b|6\.5|Legend/.test(t));
  expect(errors, items.length >= 3 && !bad.length, `only 5.56/223 loads listed (${items.length}): ${bad.slice(0, 3)}`);
  const m193 = items.findIndex((t) => /XM193/.test(t));
  expect(errors, m193 >= 0 && /about 2925 fps in your 16 in barrel \(box 3165\)/.test(items[m193]), `M193 estimate shown: ${items[m193]}`);
  await page.check(`[data-addload="${m193}"]`);
  await page.check(`[data-addload="${m193 === 0 ? 1 : 0}"]`);
  await page.screenshot({ path: out('r11-addloads.png'), fullPage: true });
  await page.click('[data-action=add-loads]');
  await page.waitForTimeout(200);
  let s = await db();
  let ar = s.guns.find((g) => g.id === 'ar');
  const l = ar.loads.find((x) => /XM193/.test(x.name));
  expect(errors, ar.loads.length === 2, `two loads added (${ar.loads.length})`);
  expect(
    errors,
    l && l.muzzleVelocity === 2925 && l.mvSource === 'estimate' && l.boxVelocity === 3165 && l.boxBarrelIn === 24,
    `M193 load ${JSON.stringify(l && [l.muzzleVelocity, l.mvSource, l.boxVelocity, l.boxBarrelIn])}`,
  );
  expect(errors, /MV not confirmed/.test(await text()), 'rifle page marks the load MV not confirmed');

  // ---- 3. Shoot screen note, then "It's measured"
  await setDb(`s.selection = { gunId: 'ar', loadId: '${l.id}' };`);
  await go('shoot');
  expect(errors, /Velocity not confirmed/.test(await text()) && /estimate for your barrel/.test(await text()), 'Trigger view shows the note');
  await page.screenshot({ path: out('r11-mv-badge.png') });
  await page.click('[data-action=mv-measured]');
  await page.waitForTimeout(150);
  expect(errors, !/Velocity not confirmed/.test(await text()), 'note cleared');
  expect(errors, (await db()).guns.find((g) => g.id === 'ar').loads.find((x) => x.id === l.id).mvSource === 'measured', 'mvSource measured');

  // ---- 2. picking a factory load in the load form uses the estimate
  await go('load/ar/new');
  const first = await page.$$eval('#lib-results [data-action=lib-pick]', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ')));
  expect(errors, first.length && first.every((t) => /5\.56|223/.test(t)), `library opens on the rifle's caliber: ${first[0]}`);
  // Search something else: 5.56 results first, others tagged.
  await page.fill('[data-lib-search]', '55');
  await page.waitForTimeout(100);
  const res55 = await page.$$eval('#lib-results li', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ')));
  const firstOther = res55.findIndex((t) => /not your caliber/.test(t));
  expect(errors, firstOther !== 0 && (firstOther === -1 || res55.slice(firstOther).every((t) => /not your caliber/.test(t))), 'fitting results first');
  await page.fill('[data-lib-search]', 'xm193');
  await page.waitForTimeout(100);
  await page.click('#lib-results [data-action=lib-pick]');
  await page.waitForTimeout(100);
  expect(
    errors,
    (await page.inputValue('[name=muzzleVelocity]')) === '2925' && (await page.inputValue('[name=mvSource]')) === 'estimate',
    'form MV is the barrel estimate',
  );
  expect(errors, /Estimated for your 16 in barrel/.test(await page.textContent('form[data-form=load]')), 'MV hint explains the estimate');
  // Typing your own number makes it "manual".
  await page.fill('[name=muzzleVelocity]', '2905');
  expect(errors, (await page.inputValue('[name=mvSource]')) === 'manual', 'typing MV marks it manual');

  // ---- 1. mismatch warning
  await setDb(`const x = s.guns.find((g) => g.id === 'ar').loads.find((x) => x.id === '${l.id}'); x.diameter = 0.308;`);
  await go('shoot');
  expect(errors, /takes 0\.224 in bullets/.test(await text()), 'Shoot warns about the wrong bullet diameter');
  await go('rifle/ar');
  expect(errors, /wrong caliber\?/.test(await text()), 'rifle page tags it');
  await setDb(`const x = s.guns.find((g) => g.id === 'ar').loads.find((x) => x.id === '${l.id}'); x.diameter = 0.224;`);

  // ---- 4. per-load range card
  await go('card');
  const span = async () => [
    await page.inputValue('[data-bind="card.from"]'),
    await page.inputValue('[data-bind="card.to"]'),
    await page.inputValue('[data-bind="card.step"]'),
  ];
  const m193Span = await span();
  expect(errors, m193Span[0] === '50' && Number(m193Span[1]) >= 500 && Number(m193Span[1]) <= 800 && m193Span[2] === '50', `5.56 span ${m193Span}`);
  await page.fill('[data-bind="card.to"]', '450');
  await page.waitForTimeout(150);
  await go('shoot'); // leave the page so the save is certain
  s = await db();
  expect(errors, s.guns.find((g) => g.id === 'ar').loads.find((x) => x.id === l.id).card?.to === 450, 'span saved on the load');
  // A subsonic load gets a short card.
  await setDb(`
    const g = s.guns.find((g) => g.id === 'ar');
    const sub = JSON.parse(JSON.stringify(g.loads[0])); Object.assign(sub, { id: 'sub', name: 'Sub', muzzleVelocity: 1050, card: null });
    g.loads.push(sub); s.selection = { gunId: 'ar', loadId: 'sub' };
  `);
  await go('card');
  expect(errors, JSON.stringify(await span()) === JSON.stringify(['25', '300', '25']), `subsonic span ${await span()}`);
  await setDb(`s.selection = { gunId: 'ar', loadId: '${l.id}' };`);
  await go('card');
  expect(errors, (await span())[1] === '450', 'M193 keeps its own span');

  // ---- 6. zero crossings
  const zc = (await page.textContent('#app')).replace(/\s+/g, ' ');
  const mm = zc.match(/crosses the line of sight at (\d+) yd and again at (\d+) yd/);
  expect(errors, mm && Math.abs(+mm[1] - 50) <= 1 && +mm[2] > 170 && +mm[2] < 240, `50 yd zero crossings: ${mm && mm.slice(1)}`);
  await page.screenshot({ path: out('r11-zero.png'), fullPage: true });
  const btn = await page.$('[data-action=zero-set][data-yd]:not([data-yd=""])');
  const yd = Number(await btn.getAttribute('data-yd'));
  await btn.click();
  await page.waitForTimeout(150);
  s = await db();
  expect(errors, s.guns.find((g) => g.id === 'ar').loads.find((x) => x.id === l.id).zeroRange === yd && yd % 5 === 0, `load zero set to ${yd}`);
  const zc2 = (await page.textContent('#app')).replace(/\s+/g, ' ');
  const m2 = zc2.match(/crosses the line of sight at (\d+) yd and again at (\d+) yd/);
  expect(errors, m2 && Math.abs(+m2[1] - 50) <= 3, `after switching, the near crossing is ~50: ${m2 && m2.slice(1)}`);
  expect(errors, !!(await page.$('[data-action=zero-set][data-yd=""]')), "offers to go back to the rifle's zero");

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
