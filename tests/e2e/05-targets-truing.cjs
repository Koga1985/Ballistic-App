const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const f = (n, v) => page.fill(`[name="${n}"]`, String(v));
  const txt = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();
  await page.goto(BASE + '#gun/new');
  await f('name', 'AR-10');
  await f('twist', 10);
  // tall target calculator
  await page.click('summary:has-text("Tall-target")');
  await page.fill('[data-tt=dialed]', '10');
  await page.fill('[data-tt=measured]', '34.92');
  await page.click('[data-action=tall-target]');
  console.log('tracking field:', await page.inputValue('[name="optic.elevationTracking"]'), '|', await txt('#toast'));
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  // cartridge chips
  for (const label of ['.308', '5.56', '.223', '300 BLK', '300 BLK sub', '6mm ARC', '6.5 CM']) {
    await page.click(`[data-action=lib-cartridge]:text-is("${label}")`);
    const items = await page.$$eval('.lib-list li b', (b) => b.map((x) => x.textContent));
    console.log(label.padEnd(12), items.length, '|', items.slice(0, 3).join(' / '));
  }
  await page.click('[data-action=lib-cartridge]:text-is("300 BLK sub")');
  console.log('sub row small:', await txt('.lib-list li:first-child small'));
  await page.click('[data-action=lib-cartridge]:text-is(".308")');
  await page.click('[data-action=lib-pick] >> nth=0');
  console.log('filled:', await page.inputValue('[name=name]'), await page.inputValue('[name=bc]'), await page.inputValue('[name=muzzleVelocity]'));
  await page.screenshot({ path: out('e1-library.png'), fullPage: true });
  await page.click('button[type=submit]');
  // Shoot: targets
  await page.goto(BASE + '#shoot');
  await page.fill('[data-bind="shot.wind"]', '8');
  for (const [r, a, n] of [
    [350, 0, 'Plate'],
    [520, 6, 'Ram'],
    [700, -4, 'Bonus'],
  ]) {
    await page.fill('[data-bind="shot.range"]', String(r));
    await page.fill('[data-bind="shot.look"]', String(a));
    if (await page.$('details#targets, #targets details:not([open])')) await page.click('#targets summary');
    await page.fill('[data-target-name]', n);
    await page.fill('[data-target-stage]', 'Stage 2');
    await page.click('[data-action=target-save]');
  }
  await page.fill('[data-bind="shot.range"]', '200');
  await page.click('#targets summary');
  await page.fill('[data-target-name]', 'Doe');
  await page.fill('[data-target-stage]', 'North ridge');
  await page.click('[data-action=target-save]');
  console.log('stages:', await page.$$eval('[data-action=select-stage] option', (o) => o.map((x) => x.textContent)));
  await page.selectOption('[data-action=select-stage]', 'Stage 2');
  console.log('list:', await page.$$eval('.tgt-main', (b) => b.map((x) => x.textContent.replace(/\s+/g, ' ').trim())));
  const elevSolution = async () => (await page.textContent('#solution .val')).trim();
  await page.click('.tgt-main:has-text("Ram")');
  await page.waitForTimeout(300);
  console.log(
    'after tap Ram: range',
    await page.inputValue('[data-bind="shot.range"]'),
    'angle',
    await page.inputValue('[data-bind="shot.look"]'),
    'solution',
    await elevSolution(),
    'tracking note:',
    (await page.$$eval('.warn', (w) => w.map((x) => x.textContent))).filter((t) => t.includes('tracking')),
  );
  console.log('Ram hold in list:', await txt('.tgt.on .tgt-hold'));
  await page.fill('[data-bind="shot.wind"]', '12');
  await page.waitForTimeout(200);
  console.log('Ram hold @12mph:', await txt('.tgt.on .tgt-hold'));
  await page.click('[data-action=targets-edit]');
  await page.click('.tgt:has-text("Bonus") [data-action=target-move][data-dir="-1"]');
  console.log('after move:', await page.$$eval('.tgt-name', (b) => b.map((x) => x.textContent)));
  await page.screenshot({ path: out('e2-targets.png'), fullPage: true });
  // DOPE truing
  await page.goto(BASE + '#shoot');
  await page.fill('[data-bind="shot.look"]', '0');
  await page.fill('[data-bind="shot.wind"]', '0');
  for (const [r, add] of [
    [500, 0.1],
    [900, 0.4],
  ]) {
    await page.fill('[data-bind="shot.range"]', String(r));
    await page.click('[data-action=dope-from-shot]');
    await page.waitForSelector('form[data-form=dope]');
    const e = Number(await page.inputValue('[name=elev]'));
    await f('elev', (e + add).toFixed(1));
    await page.click('form[data-form=dope] button[type=submit]');
    await page.goto(BASE + '#shoot');
  }
  await page.goto(BASE + '#dope');
  console.log('dope entries:', await page.$$eval('.dope-entry', (l) => l.map((x) => x.textContent.replace(/\s+/g, ' ').trim())));
  console.log('primary buttons:', await page.$$eval('.dope-entry .btn.primary', (l) => l.map((x) => x.textContent)));
  await page.click('.dope-entry:has-text("500") [data-action=true-mv]');
  await page.waitForTimeout(200);
  console.log('toast mv:', await txt('#toast'));
  await page.click('.dope-entry:has-text("900") [data-action=true-bc]');
  await page.waitForTimeout(200);
  console.log('toast bc:', await txt('#toast'));
  console.log('history:', await txt('.card:has(h2:text("Truing history"))'));
  await page.screenshot({ path: out('e3-dope.png'), fullPage: true });
  await page.click('[data-action=undo-truing]');
  await page.waitForTimeout(200);
  console.log('after undo:', await txt('.card:has(h2:text("Truing history"))'));
  // backup includes targets
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  console.log('stored targets', data.targets.length, 'truing', data.guns[0].loads[0].truing.length, 'tracking', data.guns[0].optic.elevationTracking);
  // range card dial corrected
  await page.goto(BASE + '#card');
  console.log('card 500 row:', await txt('tr:has(td:text-is("500"))'));
  console.log('ERRORS', errors);
  await browser.close();
  finish(errors);
})();
