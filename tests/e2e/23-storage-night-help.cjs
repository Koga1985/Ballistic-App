// Storage full (a save that fails says so, Settings frees space), night mode
// on the newer screens (readable text), and the Getting better help tips.
const { chromium, devices } = require('playwright');
const { BASE, out, expect, finish } = require('./helpers.cjs');

// Contrast of every visible text element against the first solid background
// behind it (WCAG: 4.5, or 3 for large/bold text).
const contrastProblems = () =>
  [...document.querySelectorAll('#app *')]
    .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.offsetParent !== null)
    .map((e) => {
      const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
      const lum = ([r, g, b]) => {
        const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      let bg = null;
      for (let p = e; p && !bg; p = p.parentElement) {
        const c = rgb(getComputedStyle(p).backgroundColor);
        if (c.length >= 3 && (c[3] === undefined || c[3] > 0.9)) bg = c;
      }
      bg = bg || rgb(getComputedStyle(document.body).backgroundColor);
      const cs = getComputedStyle(e);
      const fg = rgb(cs.color);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && Number(cs.fontWeight) >= 700);
      const need = large ? 3 : 4.5;
      return ratio < need ? `${e.tagName.toLowerCase()}.${e.className} "${e.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)} < ${need}` : null;
    })
    .filter(Boolean)
    .slice(0, 5);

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
  const text = async () => (await page.textContent('#app')).replace(/\s+/g, ' ');

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  // A record with misses, a second load, and a few old shots.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    const g = s.guns[0];
    const l = g.loads[0];
    g.loads.push({ ...JSON.parse(JSON.stringify(l)), id: 'heavy', name: 'Heavy', weight: 147, dope: [] });
    g.shots = [];
    let n = 0;
    for (const [date, yd, hits, misses] of [
      ['2025-03-01', 300, 2, 1],
      ['2026-09-01', 300, 3, 2],
      ['2026-10-01', 600, 1, 4],
      ['2026-11-01', 300, 5, 0],
      ['2026-12-01', 600, 2, 3],
    ]) {
      for (let i = 0; i < hits + misses; i++) {
        g.shots.push({
          id: 'p' + n++,
          at: `${date}T10:${String(n % 60).padStart(2, '0')}:00.000Z`,
          date,
          loadId: l.id,
          rangeM: yd * 0.9144,
          targetId: `t${n}`,
          target: 'T',
          hit: i < hits,
          cold: false,
          logged: true,
          ...(i < hits ? {} : { missV: 'high' }),
        });
      }
    }
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(150);
  const gid = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].id);

  // ---- help tips on Getting better, and on the Help page
  await go(`progress/${gid}`);
  await page.click('h2:has-text("Practice next") [data-action=tip]');
  await page.waitForTimeout(100);
  expect(errors, /twice as many went left\/right/.test(await page.textContent('body')), 'Practice next tip');
  await page.keyboard.press('Escape');
  await go('help');
  const help = await text();
  expect(errors, /First-round shot/.test(help) && /How Practice next decides/.test(help), 'Help page lists both');

  // ---- night mode: the newer screens are readable
  await go('settings');
  await page.check('[data-setting=night]');
  await page.waitForTimeout(100);
  for (const r of ['shoot', `progress/${gid}`, `cards/${gid}`, 'safety', 'settings']) {
    await go(r);
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    const bad = await page.evaluate(contrastProblems);
    if (bad.length) errors.push(`night ${r.split('/')[0]}: low contrast: ${bad.join(' | ')}`);
  }
  // The chart line and bars are drawn in the night colours, not the day ones.
  await go(`progress/${gid}`);
  const marks = await page.evaluate(() => [
    getComputedStyle(document.querySelector('.chart .series')).stroke,
    getComputedStyle(document.querySelector('.m-fill')).backgroundColor,
  ]);
  expect(
    errors,
    marks.every((c) => /^rgb\((2[0-5]\d|1\d\d), (\d|[1-5]\d), (\d|[1-5]\d)\)$/.test(c)),
    `chart marks are red at night: ${marks}`,
  );
  await page.screenshot({ path: out('r17-night-progress.png'), fullPage: true });
  // The walkthrough and the safety note, at night.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.meta.tour = 1;
    s.meta.safetyAck = null;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await go('shoot');
  let bad = await page.evaluate(contrastProblems);
  if (bad.length) errors.push(`night safety note: ${bad.join(' | ')}`);
  await page.click('[data-action=shooter-type][data-type=""]');
  await page.waitForTimeout(150);
  expect(errors, !!(await page.$('.tour')), 'walkthrough showing');
  bad = await page.evaluate(contrastProblems);
  if (bad.length) errors.push(`night walkthrough: ${bad.join(' | ')}`);
  await page.screenshot({ path: out('r17-night-tour.png') });
  await page.click('[data-action=tour][data-go=done]');
  await go('settings');
  await page.uncheck('[data-setting=night]');

  // ---- storage full: the save fails, the app says so, Settings frees space
  await page.evaluate(() => {
    const real = Storage.prototype.setItem;
    window.__full = true;
    Storage.prototype.setItem = function (k, v) {
      if (window.__full && k === 'ballistic-app/v1') {
        const e = new Error('quota');
        e.name = 'QuotaExceededError';
        throw e;
      }
      return real.call(this, k, v);
    };
  });
  await go('shoot');
  await page.fill('[data-bind="shot.range"]', '432');
  await page.dispatchEvent('[data-bind="shot.range"]', 'change');
  await page.waitForTimeout(150);
  const toast = await page.textContent('#toast');
  expect(errors, /NOT saved/.test(toast), `failed save is announced: ${toast}`);
  await go('guns');
  await go('shoot');
  expect(errors, /Storage full: changes are not being saved/.test(await text()), 'banner on the Shoot tab');
  await go('settings');
  const st = await text();
  expect(errors, /Storage used: .* MB of about 5\.0 MB/.test(st), 'storage used line');
  expect(
    errors,
    /Free up space/.test(st) && /Delete 3 recorded shots older than a year/.test(st),
    `free-space buttons: ${st.slice(st.indexOf('Backup'), st.indexOf('Backup') + 600)}`,
  );
  // Room again: the next change saves and says so.
  await page.evaluate(() => (window.__full = false));
  await page.click('[data-action=free-shots]');
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')).guns[0].shots.length);
  expect(errors, after === 20, `old shots removed and saved: ${after}`);
  await go('guns');
  await go('shoot');
  expect(errors, !/Storage full/.test(await text()), 'banner gone once saving works');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
