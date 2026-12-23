// First-time walkthrough on the sample rifle: 4 steps, each outlining its
// part of the Shoot screen; shown once, skippable, and replayable from Settings.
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
  const step = async () => (await page.$('.tour')) && (await page.textContent('.tour h2'));
  const focused = () => page.evaluate(() => [...document.querySelectorAll('.tour-focus')].map((e) => e.id || e.dataset.action || e.className));
  const next = async (go = 'next') => {
    await page.click(`[data-action=tour][data-go=${go}]`);
    await page.waitForTimeout(150);
  };

  // A new user: the sample rifle starts the walkthrough, but not before the safety note.
  await page.goto(BASE);
  await page.waitForTimeout(150);
  expect(errors, !(await page.$('.tour')), 'no walkthrough before the sample rifle');
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  expect(errors, !(await page.$('.tour')), 'not shown until the safety note is answered');
  await page.click('[data-action=shooter-type][data-type=hunter]');
  await page.waitForTimeout(150);

  expect(errors, (await step()) === 'Pick a rifle and load', `step 1: ${await step()}`);
  expect(errors, (await focused()).length === 1, `step 1 outlines one thing: ${await focused()}`);
  await page.screenshot({ path: out('r16-tour-1.png') });
  await next();
  expect(errors, (await step()) === 'Get the weather' && (await focused())[0] === 'weather', `step 2 outlines Get weather: ${await focused()}`);
  await next('back');
  expect(errors, (await step()) === 'Pick a rifle and load', 'Back');
  await next();
  await next();
  expect(errors, (await step()) === 'Read the hold' && (await focused())[0] === 'solution', `step 3: ${await focused()}`);
  await next();
  // Hunters keep Record the shot under More tools: the step opens it.
  expect(errors, (await step()) === 'Record the shot' && (await focused())[0] === 'shotlog', `step 4: ${await focused()}`);
  expect(errors, await page.evaluate(() => document.querySelector('details.more').open), 'More tools opened to show it');
  await page.waitForTimeout(700);
  const vis = await page.evaluate(() => {
    const t = document.querySelector('.tour').getBoundingClientRect();
    const f = document.querySelector('.tour-focus').getBoundingClientRect();
    return { tourOn: t.top >= 0 && t.bottom <= innerHeight, targetAbove: f.top < t.top && f.bottom > 0 };
  });
  expect(errors, vis.tourOn && vis.targetAbove, `step text and its target both in view: ${JSON.stringify(vis)}`);
  await page.screenshot({ path: out('r16-tour-4.png') });
  await next();
  expect(errors, !(await page.$('.tour')) && !(await page.$('.tour-focus')), 'Done closes it');
  expect(errors, (await db()).meta.tour === 'done', 'saved as done');
  await page.reload();
  await page.waitForTimeout(150);
  expect(errors, !(await page.$('.tour')), 'shown once');

  // Again from Settings, and Skip.
  await page.goto(BASE + '#settings');
  await page.waitForTimeout(150);
  await page.click('[data-action=tour][data-go=restart]');
  await page.waitForTimeout(250);
  expect(errors, (await page.evaluate(() => location.hash)) === '#shoot' && (await step()) === 'Pick a rifle and load', 'replay from Settings');
  await next('done');
  expect(errors, !(await page.$('.tour')) && (await db()).meta.tour === 'done', 'Skip');

  // Someone who already has rifles never sees it unless they ask.
  const p2 = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  await p2.goto(BASE);
  await p2.evaluate(() => {
    const s = {
      guns: [{ id: 'g', name: 'Mine', loads: [{ id: 'l', name: 'L', bc: 0.3, muzzleVelocity: 2700, weight: 140 }] }],
      selection: { gunId: 'g', loadId: 'l' },
      meta: { safetyAck: '2026-12-01' },
    };
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await p2.reload();
  await p2.waitForTimeout(200);
  expect(errors, !(await p2.$('.tour')), 'existing users do not get it');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
