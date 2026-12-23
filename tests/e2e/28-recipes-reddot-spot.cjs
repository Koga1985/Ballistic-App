// Handload recipes (add, copy, make a load, link) and the red dot spotting
// correction, DOPE entry and cold-bore record in inches.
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
  const f = (n, v) => page.fill(`[name="${n}"]`, String(v));

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.click('[data-action=shooter-type][data-type="range"]');
  await page.waitForTimeout(150);
  const gunId = (await db()).guns[0].id;

  // ---- a recipe
  await go('guns');
  await page.click('a[href="#recipes"]');
  await page.waitForTimeout(150);
  expect(errors, /load manual/.test(await text()), 'recipes page shows the safety note');
  await page.click('a[href="#recipe/new"]');
  await page.waitForTimeout(150);
  await f('name', '140 ELD-M over H4350');
  await f('cartridge', '6.5 Creedmoor');
  await f('bullet', 'Hornady 140 ELD-M');
  await f('weight', 140);
  await f('powder', 'H4350');
  await f('charge', 41.5);
  await f('primer', 'CCI BR-2');
  await f('brass', 'Lapua');
  await f('firings', 2);
  await f('coal', 2.8);
  await f('velocity', 2705);
  await f('sd', 7.2);
  await f('group', 0.6);
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);
  let st = await db();
  const r = st.recipes[0];
  expect(errors, r && r.charge === 41.5 && r.coal === 2.8 && r.velocity === 2705, `recipe saved ${JSON.stringify(r)}`);
  const list = await text();
  expect(errors, /6\.5 Creedmoor/.test(list) && /41\.5 gr H4350/.test(list) && /2705 fps/.test(list), `recipe listed: ${list.slice(0, 300)}`);
  await page.screenshot({ path: out('r28-recipes.png'), fullPage: true });

  // Copy as a new test: results cleared, components kept.
  await go(`recipe/${r.id}`);
  await page.click('[data-action=recipe-copy]');
  await page.waitForTimeout(200);
  expect(
    errors,
    (await page.inputValue('[name="charge"]')) === '41.5' && (await page.inputValue('[name="velocity"]')) === '',
    'copy keeps the charge, clears results',
  );
  await f('charge', 41.8);
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);
  st = await db();
  expect(errors, st.recipes.length === 2 && st.recipes[1].charge === 41.8, 'copied recipe saved');

  // Make a load from it in the sample rifle.
  await go(`recipe/${r.id}`);
  await page.click('[data-action=recipe-load]');
  await page.waitForTimeout(200);
  expect(errors, (await page.inputValue('[name="muzzleVelocity"]')) === '2705', 'load gets the recipe velocity');
  expect(errors, (await page.inputValue('[name="recipeId"]')) === r.id, 'load linked to the recipe');
  await f('bc', 0.315);
  await page.click('form[data-form=load] button[type=submit]');
  await page.waitForTimeout(150);
  st = await db();
  const linked = st.guns[0].loads.find((l) => l.recipeId === r.id);
  expect(errors, linked && linked.weight === 140, `linked load saved ${JSON.stringify(linked && { w: linked.weight, mv: linked.muzzleVelocity })}`);
  await go(`recipe/${r.id}`);
  expect(errors, /Loads from this recipe/.test(await text()) && (await page.$$('a[href^="#load/"]')).length >= 1, 'recipe lists its load');

  // Delete with undo clears the link.
  await page.click('[data-action=recipe-delete]');
  await page.waitForTimeout(300);
  st = await db();
  expect(errors, st.recipes.length === 1 && !st.guns[0].loads.some((l) => l.recipeId === r.id), 'deleted recipe unlinked');
  await page.click('[data-undo]');
  await page.waitForTimeout(200);
  st = await db();
  expect(errors, st.recipes.length === 2, 'undo brings it back');

  // ---- red dot: spotting correction, DOPE entry, cold-bore record in inches
  await go(`gun/${gunId}`);
  await page.fill('[data-scope-search]', 'trijicon mro');
  await page.waitForTimeout(100);
  await page.click('[data-action=scope-pick] >> nth=0');
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.shot.rangeM = 200 * 0.9144;
    s.settings.quickView = false;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await go('shoot');
  const full = await page.$('[data-action=quick-view][data-on="0"]');
  if (full) {
    await full.click();
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => {
    for (let el = document.getElementById('spot'); el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
  });
  expect(errors, (await page.inputValue('[data-spot="units"]')) === 'in', 'spotting defaults to inches for a red dot');
  await page.fill('[data-spot="up"]', '4');
  await page.click('[data-action=spot-dir][data-key=upDir][data-val=low]');
  await page.waitForTimeout(150);
  const so = await text('#spot-out');
  expect(errors, /New hold/.test(so) && /in high/.test(so) && !/clicks/.test(so), `spotting in inches: ${so.slice(0, 200)}`);
  const nums = [...so.matchAll(/([\d.]+) in high/g)].map((m) => Number(m[1]));
  expect(errors, nums.length >= 2 && Math.abs(nums[0] - nums[1] - 4) < 0.2, `new hold 4 in more than before: ${nums}`);

  await go('dope');
  const lbl = await text('form[data-form=dope]');
  expect(errors, /Hold used \(in/.test(lbl), 'DOPE form asks for the hold');
  await f('range', 200);
  await f('elev', 8);
  await page.click('form[data-form=dope] button[type=submit]');
  await page.waitForTimeout(150);
  st = await db();
  const d = st.guns[0].loads.find((l) => l.id === st.selection.loadId).dope.slice(-1)[0];
  // 8 in at 200 yd is about 3.82 MOA.
  expect(errors, d && d.units === 'MOA' && Math.abs(d.elev - 3.82) < 0.05 && d.heldLen === 8, `DOPE saved as MOA ${JSON.stringify(d)}`);
  expect(errors, /hold 8(\.0)? in high/.test(await text()), 'DOPE list shows the hold');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
