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
  expect(errors, /MSR BDC6/.test(sol) && /BDC: hold elevation on the marks/.test(sol), `BDC solution: ${sol.slice(0, 300)}`);
  expect(errors, /Put the target (on|between) the /.test(sol), 'says which mark');
  expect(errors, (await page.$$('#solution .rt-bdc-ring')).length === 1, 'semicircle drawn');
  expect(errors, !(await page.$('#solution [data-action=hold-elev]')), 'no dial/hold toggle for a BDC');
  await page.screenshot({ path: out('r29-bdc6.png'), fullPage: true });
  const tv = await page.$('[data-action=quick-view][data-on="1"]');
  if (tv) {
    await tv.click();
    await page.waitForTimeout(150);
  }
  expect(errors, /BDC: hold [\d.]+ MOA high/.test(await text('#quick-sol')), 'trigger view BDC hold');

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

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
