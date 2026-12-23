// Suppressor picker on a rifle's setups, the velocity change box, and the
// caliber warning.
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
  const toast = async () => (await page.textContent('#toast')).replace(/\s+/g, ' ');

  // A 6.5 Creedmoor with a 30 cal can: fits, fills in, names the setup.
  await page.goto(BASE + '#gun/new');
  await f('name', 'Bergara HMR');
  await f('caliber', '6.5 Creedmoor');
  await page.click('.can-find >> nth=0');
  await page.fill('[data-can-search="0"]', 'nomadti');
  await page.waitForTimeout(100);
  expect(errors, (await page.$$('#can-results-0 [data-action=can-pick]')).length === 1, 'search finds the Nomad-Ti');
  await page.click('#can-results-0 [data-action=can-pick]');
  await page.waitForTimeout(100);
  expect(errors, (await page.inputValue('[name="shift_0_name"]')) === 'Nomad-Ti on', 'setup named after the can');
  const chosen = (await page.textContent('#can-chosen-0')).replace(/\s+/g, ' ');
  expect(errors, /Dead Air Nomad-Ti/.test(chosen) && /6\.5 in/.test(chosen) && /9\.7 oz/.test(chosen), `chosen can shown: ${chosen}`);
  expect(errors, /published specs/.test(await toast()), 'fill-in toast');

  // The velocity box refuses a whole velocity typed by mistake.
  await f('shift_0_up', 0.8);
  await f('shift_0_mv', 2750);
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);
  expect(errors, /over 300 fps/.test(await toast()) && /#gun\/new/.test(page.url()), 'big velocity change refused');
  await f('shift_0_mv', 25);
  await page.screenshot({ path: out('r19-suppressor-form.png'), fullPage: true });
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  await page.fill('[data-lib-search]', '6.5 creedmoor 143');
  await page.click('[data-action=lib-pick] >> nth=0');
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].zeroShifts[0]);
  expect(errors, saved.mvFps === 25 && saved.suppressor?.name === 'Dead Air Nomad-Ti' && saved.suppressor.maxBore === 0.308, `saved: ${JSON.stringify(saved)}`);

  // Shoot: picking the setup uses the faster velocity.
  await page.goto(BASE + '#shoot');
  await page.waitForTimeout(150);
  await page.fill('[data-bind="shot.range"]', '700');
  await page.fill('[data-bind="shot.wind"]', '0');
  await page.waitForTimeout(150);
  const opt = await page.$$eval('[data-action=select-shift] option', (o) => o.map((x) => x.textContent));
  expect(
    errors,
    opt.some((x) => /Nomad-Ti on .*\+25 fps/.test(x)),
    `setup option shows +25 fps: ${opt}`,
  );
  const mvNow = async () => (await page.evaluate(() => document.body.innerText.match(/MV (\d+) fps/)?.[1])) || '';
  const before = await mvNow();
  await page.selectOption('[data-action=select-shift]', { index: 1 });
  await page.waitForTimeout(200);
  const after = await mvNow();
  expect(errors, before && after && Number(after) - Number(before) === 25, `MV ${before} → ${after}`);
  expect(errors, !(await page.$('.warn[role=alert]')), 'no caliber warning for 6.5 in a 30 cal can');

  // Shots record the setup; Getting better can split by it.
  await page.click('[data-action=shot-record][data-hit="1"]');
  await page.selectOption('[data-action=select-shift]', { index: 0 });
  await page.waitForTimeout(150);
  await page.click('[data-action=shot-record][data-hit="0"]');
  const shots = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].shots.map((x) => x.setup));
  expect(errors, JSON.stringify(shots) === JSON.stringify(['Nomad-Ti on', '']), `shots record the setup: ${JSON.stringify(shots)}`);
  const gid = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].id);
  await page.goto(BASE + '#progress/' + gid);
  await page.waitForTimeout(150);
  const opts = await page.$$eval('[data-action=progress-setup] option', (o) => o.map((x) => x.textContent.trim()));
  expect(errors, JSON.stringify(opts) === JSON.stringify(['All setups', 'As zeroed (no setup)', 'Nomad-Ti on']), `setup filter: ${opts}`);
  await page.selectOption('[data-action=progress-setup]', 'Nomad-Ti on');
  await page.waitForTimeout(150);
  expect(errors, (await page.inputValue('[data-action=progress-setup]')) === 'Nomad-Ti on', 'filter kept after redraw');

  // Range cards say which setup they were worked out for.
  await page.goto(BASE + '#card');
  await page.waitForTimeout(150);
  expect(errors, (await page.textContent('.setup-line')).trim() === 'As zeroed (no setup)', 'card: as zeroed');
  await page.goto(BASE + '#shoot');
  await page.waitForTimeout(150);
  await page.selectOption('[data-action=select-shift]', { index: 1 });
  await page.goto(BASE + '#card');
  await page.waitForTimeout(150);
  expect(errors, (await page.textContent('.setup-line.on')).trim() === 'Setup: Nomad-Ti on (+25 fps)', 'card names the setup');
  await page.goto(BASE + '#minicard');
  await page.waitForTimeout(150);
  expect(errors, /Setup: Nomad-Ti on/.test(await page.textContent('#minicard-sheet')), 'small DOPE card names the setup');

  // DOPE shot with the can shows bold with the can picked, grey and named without it.
  await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    st.guns[0].loads[0].dope.push({
      id: 'dcan',
      date: '2026-12-01',
      rangeM: 300 * 0.9144,
      elev: '1.7',
      units: 'MIL',
      setup: { name: 'Nomad-Ti on', upIn: 0.8, rightIn: 0, mvFps: 25 },
    });
    localStorage.setItem('ballistic-app/v1', JSON.stringify(st));
  });
  await page.reload();
  await page.waitForTimeout(150);
  const nd = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].loads[0].dope.length);
  expect(errors, nd === 1, `seeded DOPE kept (${nd})`);
  await page.goto(BASE + '#card');
  await page.waitForTimeout(200);
  const row300 = async () =>
    (await page.$$eval('.card-table tbody tr', (rs) => rs.map((r) => [...r.cells].map((c) => c.innerHTML)))).find((c) => c[0] === '300');
  let r = await row300();
  expect(errors, r && /<b>1\.7<\/b>/.test(r[r.length - 1]), `card, can picked: bold DOPE (${r && r[r.length - 1]})`);
  await page.goto(BASE + '#shoot');
  await page.waitForTimeout(150);
  await page.selectOption('[data-action=select-shift]', { index: 0 });
  await page.fill('[data-bind="shot.range"]', '300');
  await page.waitForTimeout(200);
  const other = await page.$('.dope-hit.dope-other');
  expect(errors, other && /shot with Nomad-Ti on: 1\.7 MIL\. Not the setup picked now/.test(await other.textContent()), 'Shoot tab: other-setup DOPE marked');
  await page.goto(BASE + '#card');
  await page.waitForTimeout(150);
  r = await row300();
  expect(errors, r && /dope-other.*1\.7 \(Nomad-Ti on\)/.test(r[r.length - 1]), `card, as zeroed: grey and named (${r && r[r.length - 1]})`);
  await page.screenshot({ path: out('r19-card-dope-other.png'), fullPage: true });
  await page.goto(BASE + '#shoot');
  await page.waitForTimeout(150);
  await page.selectOption('[data-action=select-shift]', { index: 1 });
  await page.fill('[data-bind="shot.range"]', '700');

  // Checkup: impact measured (0.8 up) and velocity entered, so no setup items yet.
  await page.goto(BASE + '#checkup');
  await page.waitForTimeout(150);
  expect(errors, !/Nomad-Ti on:/.test(await page.textContent('#app')), 'checkup quiet for a measured setup');

  // Wrong can for the caliber: a 5.56 can on a .308.
  const href = await page.evaluate(() => '#gun/' + JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].id);
  await page.goto(BASE + '#guns');
  await page.goto(BASE + href);
  await page.waitForTimeout(150);
  expect(errors, /Change suppressor/.test(await page.textContent('.can-find >> nth=0')), 'edit form keeps the can');
  await f('caliber', '308 Win');
  await page.click('.can-find >> nth=0');
  await page.fill('[data-can-search="0"]', 'socom556');
  await page.waitForTimeout(100);
  await page.click('#can-results-0 [data-action=can-pick]');
  await page.waitForTimeout(100);
  expect(errors, /baffles/.test(await toast()), 'picker warns: 5.56 can on .308');
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);
  await page.goto(BASE + '#shoot');
  await page.waitForTimeout(200);
  const alert = await page.$('.warn[role=alert]');
  expect(errors, alert && /baffles/.test(await alert.textContent()), 'Shoot tab warns while that setup is picked');
  await page.screenshot({ path: out('r19-suppressor-warn.png'), fullPage: true });

  // Remove the can: the setup stays, the warning goes.
  await page.goto(BASE + '#guns');
  await page.goto(BASE + href);
  await page.waitForTimeout(150);
  await page.click('[data-action=can-clear][data-row="0"]');
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);
  const after2 = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].zeroShifts[0]);
  expect(errors, after2.suppressor === null && after2.mvFps === 25, 'can removed, setup kept');

  // A can picked with nothing measured: the checkup asks for the shift and velocity.
  await page.goto(BASE + '#guns');
  await page.goto(BASE + href);
  await page.waitForTimeout(150);
  await page.click('.can-find >> nth=1');
  await page.fill('[data-can-search="1"]', 'ultra 9');
  await page.waitForTimeout(100);
  await page.click('#can-results-1 [data-action=can-pick]');
  await page.click('button[type=submit]');
  await page.waitForTimeout(150);
  await page.goto(BASE + '#checkup');
  await page.waitForTimeout(150);
  const ck = (await page.textContent('#app')).replace(/\s+/g, ' ');
  expect(errors, /Ultra 9 \(Gen2\) on: the impact shift with it on isn't measured yet/.test(ck), 'checkup: shift not measured');
  expect(errors, /Ultra 9 \(Gen2\) on: no velocity change/.test(ck), 'checkup: no velocity change');
  await page.screenshot({ path: out('r19-checkup-setup.png'), fullPage: true });

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
