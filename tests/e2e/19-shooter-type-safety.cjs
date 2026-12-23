// First-open safety note and shooter type: what each type sees up front.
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
  const has = async (sel) => !!(await page.$(sel));
  const inMore = (sel) => page.evaluate((s) => !!document.querySelector(`details.more ${s}`), sel);
  const pick = async (type) => {
    await page.click(`[data-action=shooter-type][data-type="${type}"]`);
    await page.waitForTimeout(150);
  };
  const triggerView = async () => {
    const b = await page.$('[data-action=quick-view][data-on="1"]');
    if (b) {
      await b.click();
      await page.waitForTimeout(150);
    }
  };
  const fullView = async () => {
    const b = await page.$('[data-action=quick-view][data-on="0"]');
    if (b) {
      await b.click();
      await page.waitForTimeout(150);
    }
  };

  // ---- first open: the note is the first thing on the screen
  await page.goto(BASE);
  await page.waitForTimeout(200);
  expect(errors, await has('.welcome'), 'welcome card on first open');
  expect(errors, /Confirm your holds on paper/.test(await page.textContent('.welcome')), 'safety note text');
  await page.screenshot({ path: out('r14-welcome.png'), fullPage: true });
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await go('guns');
  expect(errors, await has('.welcome'), 'still shown until answered');

  // ---- hunter
  await pick('hunter');
  let s = await db();
  expect(errors, s.settings.shooterType === 'hunter' && !!s.meta.safetyAck, 'type and acknowledgement saved');
  expect(errors, !(await has('.welcome')), 'welcome card gone');
  await go('shoot');
  await triggerView();
  expect(errors, (await has('.quick')) && !(await has('#shotlog')), 'Trigger view: no shot recording for hunters');
  await fullView();
  expect(errors, !(await has('.quick-bar a[href="#timer"]')), 'no stage timer button up front');
  expect(errors, (await has('details[data-remember=mover]')) && !(await inMore('details[data-remember=mover]')), 'moving target up front');
  expect(errors, await has('#sun'), 'legal light shown');
  expect(errors, await inMore('#shotlog'), 'shot recording under More tools');
  await page.screenshot({ path: out('r14-hunter-shoot.png'), fullPage: true });
  await go('card');
  const cards = await page.$$eval('#app > .card', (cs) =>
    cs.map((c) => (c.querySelector('#card-table') ? 'TABLE' : c.querySelector('h2')?.textContent.trim() || '')),
  );
  expect(errors, cards.indexOf('Hunting') >= 0 && cards.indexOf('Hunting') < cards.indexOf('TABLE'), `hunting card before the table: ${cards.join(' | ')}`);

  // ---- PRS, from Settings
  await go('settings');
  expect(errors, /What you shoot/.test(await page.textContent('#app')), 'Settings has the shooter type');
  await pick('prs');
  expect(errors, (await db()).settings.shooterType === 'prs', 'changed to PRS');
  await go('shoot');
  await triggerView();
  expect(errors, (await has('.quick')) && (await has('#shotlog')), 'Trigger view: shot recording for PRS');
  await fullView();
  expect(errors, await has('.quick-bar a[href="#timer"]'), 'stage timer button up front');
  expect(errors, await inMore('details[data-remember=mover]'), 'moving target under More tools');
  expect(errors, !(await has('#sun')), 'no legal light');
  expect(errors, (await has('#shotlog')) && !(await inMore('#shotlog')), 'shot recording up front');
  await go('card');
  const prsCards = await page.$$eval('#app > .card h2', (hs) => hs.map((h) => h.textContent.trim()));
  expect(errors, !prsCards.some((t) => /^Hunting/.test(t)), 'no hunting card for a load without hunting limits');

  // ---- range: no timer up front, recording up front
  await go('settings');
  await pick('range');
  await go('shoot');
  await fullView();
  expect(errors, !(await has('.quick-bar a[href="#timer"]')) && (await has('#shotlog')) && !(await inMore('#shotlog')), 'range layout');

  // ---- everything
  await go('settings');
  await pick('');
  await go('shoot');
  await fullView();
  expect(errors, (await has('.quick-bar a[href="#timer"]')) && (await has('#sun')) && !(await inMore('details[data-remember=mover]')), 'everything shown');

  // ---- the note stays readable
  await go('safety');
  expect(errors, /Know your target and what's beyond it/.test(await page.textContent('#app')) && /Read on/.test(await page.textContent('#app')), 'safety page');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
