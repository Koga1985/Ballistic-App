// Dates follow the phone's clock, not UTC: at 6:30 PM in Denver (already
// the next day in UTC) every form fills in today's local date, and a hunt
// logged then keeps the day's weather.
const { chromium, devices } = require('playwright');
const { BASE, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], timezoneId: 'America/Denver' });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  await page.clock.setFixedTime(new Date('2026-11-14T18:30:00-07:00'));
  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const g = (await db()).guns[0];
  for (const pg of ['hunt/new', 'recipe/new', `dev/${g.id}`, `log/${g.id}`, `chrono/${g.id}/${g.loads[0].id}`]) {
    await page.goto(BASE + '#' + pg);
    await page.waitForTimeout(150);
    const dates = await page.$$eval('input[type=date]', (i) => i.map((x) => x.value).filter(Boolean));
    expect(errors, dates.length && dates.every((d) => d === '2026-11-14'), `#${pg} fills in the local date: ${dates.join(', ') || 'none'}`);
  }
  await page.goto(BASE + '#hunt/new');
  await page.waitForTimeout(150);
  await page.fill('[name=species]', 'Elk');
  await page.click('form[data-form=hunt] button[type=submit]');
  await page.waitForTimeout(200);
  const h = (await db()).hunts[0];
  expect(errors, h.date === '2026-11-14' && h.conditions, `hunt dated today with the weather kept: ${h.date} ${!!h.conditions}`);
  // Save a DOPE entry from Shoot: dated today too.
  await page.goto(BASE + '#shoot');
  await page.waitForTimeout(200);
  const n0 = (await db()).guns[0].loads[0].dope.length;
  await page.click('[data-action=dope-from-shot]');
  await page.waitForTimeout(250);
  if (await page.$('form[data-form=dope]')) {
    await page.click('form[data-form=dope] button[type=submit]');
    await page.waitForTimeout(250);
  }
  const dope = (await db()).guns[0].loads[0].dope;
  expect(errors, dope.length === n0 + 1 && dope.at(-1).date === '2026-11-14', `DOPE dated today: ${dope.length - n0} new, ${dope.at(-1)?.date}`);
  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
