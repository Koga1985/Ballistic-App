const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => {
    window.__said = [];
    window.__heard = 'six hundred wind ten from nine o clock';
    class FakeRec {
      start() {
        setTimeout(() => {
          const alt = [{ transcript: window.__heard }];
          this.onresult?.({ results: [alt] });
          this.onend?.();
        }, 50);
      }
    }
    window.webkitSpeechRecognition = FakeRec;
    window.SpeechRecognition = FakeRec;
    const real = window.speechSynthesis;
    Object.defineProperty(window, 'speechSynthesis', { value: { speak: (u) => window.__said.push(u.text), cancel() {} } });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const f = (n, v) => page.fill(`[name="${n}"]`, String(v));
  const txt = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim();

  // 3. banded BC via library (Sierra 168)
  await page.goto(BASE + '#gun/new');
  await f('name', 'M24');
  await f('twist', 11.25);
  await f('caliber', '308 Win');
  await page.click('button[type=submit]');
  await page.waitForSelector('[data-lib-search]');
  await page.fill('[data-lib-search]', 'sierra 168');
  console.log('library row:', (await txt('#lib-results')).slice(0, 160));
  await page.click('[data-action=lib-pick] >> nth=0');
  console.log(
    'bands filled:',
    await page.inputValue('[name=band_0_bc]'),
    await page.inputValue('[name=band_0_fps]'),
    await page.inputValue('[name=band_3_bc]'),
    await page.inputValue('[name=dragModel]'),
  );
  await f('muzzleVelocity', 2650);
  await page.click('form[data-form=load] button[type=submit]');
  await page.waitForTimeout(200);

  // 4. aero jump + banded BC shown
  await page.goto(BASE + '#shoot');
  await page.fill('[data-bind="shot.range"]', '1000');
  await page.fill('[data-bind="shot.wind"]', '10');
  await page.click('[data-action=wind-clock][data-deg="270"]');
  await page.waitForTimeout(200);
  console.log('facts @1000 wind from 9:', await txt('#solution .facts'));
  const el1 = await txt('#solution .big .val');
  await page.uncheck('[data-bind="shot.aeroJump"]');
  await page.waitForTimeout(200);
  console.log('elev with jump / without:', el1, '/', await txt('#solution .big .val'));
  await page.check('[data-bind="shot.aeroJump"]');

  // 5. talk
  await page.click('[data-action=talk]');
  await page.waitForTimeout(400);
  console.log('after talk range/wind:', await page.inputValue('[data-bind="shot.range"]'), await page.inputValue('[data-bind="shot.wind"]'));
  console.log('said:', await page.evaluate(() => window.__said.at(-1)));
  expect(
    errors,
    /^600 yards\. Wind 10 from 9 o'clock\. Up [\d.]+ mils/.test(await page.evaluate(() => window.__said.at(-1))),
    'Talk speaks the range, wind and dial',
  );
  await page.evaluate(() => (window.__heard = 'fifteen thousand'));
  await page.click('[data-action=talk]');
  await page.waitForTimeout(300);
  console.log('said (bad range):', await page.evaluate(() => window.__said.at(-1)));

  // 1. trigger view
  await page.click('[data-action=quick-view]');
  await page.waitForSelector('#quick-sol');
  console.log('quick:', await txt('.quick'));
  await page.click('[data-action=range-step][data-step="25"]');
  await page.selectOption('[data-action=quick-clock]', '90');
  await page.waitForTimeout(200);
  console.log('quick after +25, 3 oclock:', await txt('#quick-sol'));
  await page.screenshot({ path: out('f8-quick.png') });
  await page.goto(BASE + '#shoot/450');
  await page.waitForSelector('#quick-sol');
  console.log('#shoot/450 ->', await page.inputValue('[data-bind="shot.range"]'), page.url());
  expect(errors, (await page.inputValue('[data-bind="shot.range"]')) === '450', '#shoot/450 link sets the range');
  await page.click('[data-action=quick-view][data-on="0"]');
  await page.waitForSelector('#solution');

  // 2. DOPE + fit
  for (const [r, e] of [
    [300, 1.6],
    [500, 3.4],
    [700, 5.7],
    [900, 8.4],
  ]) {
    await page.goto(BASE + '#shoot');
    await page.fill('[data-bind="shot.range"]', String(r));
    await page.click('[data-action=dope-from-shot]');
    await page.waitForSelector('form[data-form=dope]');
    await page.fill('[name=range]', String(r));
    await page.fill('[name=elev]', String(e));
    await page.click('form[data-form=dope] button[type=submit]');
    await page.waitForTimeout(150);
  }
  await page.waitForSelector('#fit');
  await page.click('[data-action=fit-run]');
  await page.waitForSelector('[data-action=fit-apply]', { timeout: 20000 });
  console.log('fit:', await txt('#fit'));
  await page.click('[data-action=fit-apply]');
  await page.waitForTimeout(200);
  console.log('history:', (await txt('.log-list')).slice(0, 200));
  await page.click('[data-action=undo-truing]');
  await page.waitForTimeout(200);
  console.log(
    'after undo:',
    (await page.$$eval('.card', (c) => c.map((x) => x.textContent))).find((t) => t.includes('Truing history')) ? 'history still shown' : 'history gone',
  );
  await page.goto(BASE + '#guns');
  await page.click('.rifle-link');
  console.log('load line:', await txt('.load-list li'));

  // 6. stage timer
  await page.goto(BASE + '#shoot');
  await page.fill('[data-bind="shot.range"]', '400');
  await page.$eval('#targets details', (d) => (d.open = true));
  await page.fill('[data-target-stage]', 'Stage 1');
  await page.fill('[data-target-name]', 'A');
  await page.click('[data-action=target-save]');
  await page.fill('[data-bind="shot.range"]', '650');
  await page.$eval('#targets details', (d) => (d.open = true));
  await page.fill('[data-target-stage]', 'Stage 1');
  await page.fill('[data-target-name]', 'B');
  await page.click('[data-action=target-save]');
  await page.goto(BASE + '#timer');
  await page.fill('[data-timer=delayMin]', '0.2');
  await page.fill('[data-timer=delayMax]', '0.3');
  await page.fill('[data-timer=par]', '20');
  await page.click('[data-action=timer-start]');
  await page.waitForSelector('[data-action=timer-shot]');
  console.log('running:', await txt('#timer-live'));
  await page.waitForTimeout(400);
  await page.click('[data-action=timer-shot][data-hit="0"]');
  await page.waitForTimeout(300);
  await page.click('[data-action=timer-shot][data-hit="1"]');
  console.log('after miss+hit:', await txt('#timer-live'));
  await page.click('[data-action=timer-shot][data-hit="1"]');
  await page.click('[data-action=timer-stop]');
  await page.waitForTimeout(200);
  console.log('runs:', (await txt('main')).slice(-400));
  await page.screenshot({ path: out('f8-timer.png'), fullPage: true });
  console.log('errors:', errors);
  await browser.close();
  finish(errors);
})();
