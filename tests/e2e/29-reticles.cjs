// Scope reticles: the Tango-MSR's BDC6 (dot and semicircle, marks entered
// from the manual), a Christmas tree reticle, and typing a known reticle.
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
  const go = async (h) => {
    await page.goto(BASE + '#' + h);
    await page.waitForTimeout(150);
  };
  const text = async (sel = '#app') => (await page.textContent(sel)).replace(/\s+/g, ' ');
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const visible = (sel) => page.$eval(sel, (el) => el.getClientRects().length > 0);
  const fullView = async () => {
    const b = await page.$('[data-action=quick-view][data-on="0"]');
    if (b) {
      await b.click();
      await page.waitForTimeout(150);
    }
  };

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.click('[data-action=shooter-type][data-type="range"]');
  await page.waitForTimeout(150);
  const gunId = (await db()).guns[0].id;

  // ---- Tango-MSR: BDC6
  await go(`gun/${gunId}`);
  expect(errors, !(await visible('[name="optic.bdcMarks"]')), 'BDC fields hidden for a plain reticle');
  await page.fill('[data-scope-search]', 'tango msr');
  await page.waitForTimeout(100);
  await page.click('[data-action=scope-pick] >> nth=0');
  expect(errors, (await page.inputValue('[name="optic.reticle"]')) === 'MSR BDC6', 'BDC6 filled in');
  expect(errors, (await page.inputValue('[name="optic.reticleStyle"]')) === 'bdc', 'style BDC');
  expect(errors, await visible('[name="optic.bdcMarks"]'), 'BDC fields shown');
  expect(errors, (await page.inputValue('[name="optic.bdcRing"]')) === '10.85', 'semicircle size');
  expect(errors, /holdover marks from your manual/.test((await page.textContent('#toast')).replace(/\s+/g, ' ')), 'asks for the marks');
  await page.fill('[name="optic.bdcMarks"]', '9, 13.5, 18.5');
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.shot.rangeM = 400 * 0.9144;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await go('shoot');
  await fullView();
  const sol = await text('#solution');
  expect(
    errors,
    /MSR BDC6/.test(sol) && /BDC: hold on the marks, dial only to zero/.test(sol) && !/Hold [\d.]+ MOA high\./.test(sol),
    `BDC solution: ${sol.slice(0, 300)}`,
  );
  expect(errors, /Put the target (on|between) the /.test(sol), 'says which mark');
  expect(errors, (await page.$$('#solution .rt-bdc-ring')).length === 1, 'semicircle drawn');
  expect(errors, !(await page.$('#solution [data-action=hold-elev]')), 'no dial/hold toggle for a BDC');
  await page.screenshot({ path: out('r29-bdc6.png'), fullPage: true });
  const tv = await page.$('[data-action=quick-view][data-on="1"]');
  if (tv) {
    await tv.click();
    await page.waitForTimeout(150);
  }
  const q = await text('#quick-sol');
  expect(errors, /Hold\s*↑ [\d.]+\s*MOA high · (dot|shoe|#\d|center|ctr)/.test(q) && !/Dial|clicks/.test(q), `trigger view BDC hold: ${q.slice(0, 200)}`);
  expect(errors, /BDC: hold, don't dial/.test(q), 'says hold, not dial');
  await page.evaluate(() => {
    window.__said = [];
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: (u) => window.__said.push(u.text), cancel() {} } });
  });
  await page.click('[data-action=speak]');
  const said = await page.evaluate(() => window.__said.join(' '));
  expect(errors, /Hold [\d.]+ M O A high/.test(said) && !/click/.test(said), `Read says a hold, not clicks: ${said}`);
  await go('card');
  const card = await text();
  expect(errors, /Hold MOA/.test(card) && /Hold on/.test(card) && !/Clicks/.test(card), 'range card: hold column and mark, no clicks');
  expect(errors, /BDC reticle: hold elevation in the reticle/.test(card), 'card hint for a BDC');
  expect(errors, /#1|#2|shoe|#3\+/.test(await text('table.card-table')), 'card names marks');
  await page.screenshot({ path: out('r29-bdc-card.png'), fullPage: true });

  // ---- a Christmas tree: Strike Eagle 5-25 EBR-7C MRAD
  await go(`gun/${gunId}`);
  await page.fill('[data-scope-search]', 'strike eagle 5-25 mil');
  await page.waitForTimeout(100);
  await page.click('[data-action=scope-pick] >> nth=0');
  expect(
    errors,
    (await page.inputValue('[name="optic.reticle"]')) === 'EBR-7C MRAD' && (await page.inputValue('[name="optic.reticleStyle"]')) === 'tree',
    'EBR-7C tree',
  );
  expect(errors, !(await visible('[name="optic.bdcMarks"]')), 'BDC fields hidden again');
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(150);
  await go('shoot');
  await fullView();
  await page.check('[data-action=hold-elev]');
  await page.waitForTimeout(150);
  expect(errors, (await page.$$('#solution .rt-dot')).length > 6, 'tree wind dots drawn');
  await page.screenshot({ path: out('r29-tree.png'), fullPage: true });

  // ---- typing a reticle the library knows fills its style
  await go(`gun/${gunId}`);
  await page.fill('[name="optic.reticle"]', 'JM-1 BDC');
  await page.dispatchEvent('[name="optic.reticle"]', 'change');
  await page.waitForTimeout(100);
  expect(
    errors,
    (await page.inputValue('[name="optic.reticleStyle"]')) === 'bdc' && (await page.inputValue('[name="optic.bdcMarks"]')) === '2.4, 5.6, 9.5, 14.6',
    'typed JM-1 fills marks',
  );

  // ---- a scope saved before reticles existed gets its one library reticle
  await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    const o = st.guns[0].optic;
    Object.assign(o, { name: 'Vortex Venom 5-25x56', turretUnits: 'MIL', reticleUnits: 'MIL', kind: 'scope', reticle: '', reticleStyle: 'hash' });
    delete o.reticleAuto;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(st));
  });
  await page.reload();
  await page.waitForTimeout(200);
  const auto = (await db()).guns[0].optic;
  expect(errors, auto.reticle === 'EBR-7C MRAD' && auto.reticleStyle === 'tree' && auto.reticleAuto === true, `auto-filled ${auto.reticle}`);
  await go(`gun/${gunId}`);
  expect(errors, /Reticle filled in from the library/.test(await text()), 'rifle page says it was filled in');
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(150);
  expect(errors, !('reticleAuto' in (await db()).guns[0].optic), 'note cleared once saved');
  // Two reticles: the checkup asks which.
  await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    Object.assign(st.guns[0].optic, { name: 'Sig Sauer Tango-DMR 3-18x44', turretUnits: 'MIL', reticle: '' });
    localStorage.setItem('ballistic-app/v1', JSON.stringify(st));
  });
  await page.reload();
  await go('checkup');
  expect(
    errors,
    /Which reticle is in your Sig Sauer Tango-DMR 3-18x44\? It's sold with MRAD Milling 2\.0, MRAD DEV-L 2\.0/.test(await text()),
    'checkup asks which reticle',
  );

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
