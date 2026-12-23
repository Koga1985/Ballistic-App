const { chromium, devices } = require('playwright');
const { BASE, ROOT, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  // A second load and several range days of shots, so Getting better draws its charts.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    const g = s.guns[0];
    const l = g.loads[0];
    if (!g.loads.some((x) => x.id === 'heavy'))
      g.loads.push({ ...JSON.parse(JSON.stringify(l)), id: 'heavy', name: 'Heavy match load with a long name', weight: 147, dope: [] });
    g.shots = [];
    let n = 0;
    for (const [date, yd, hits, misses] of [
      ['2026-09-01', 300, 3, 2],
      ['2026-10-01', 600, 1, 4],
      ['2026-11-01', 300, 5, 0],
      ['2026-11-20', 800, 2, 3],
      ['2026-12-01', 1000, 1, 4],
    ]) {
      for (let i = 0; i < hits + misses; i++) {
        g.shots.push({
          id: 'p' + n++,
          at: `${date}T10:${String(n % 60).padStart(2, '0')}:00.000Z`,
          date,
          loadId: l.id,
          rangeM: yd * 0.9144,
          targetId: `t${n}`,
          target: 'Steel plate ' + i,
          hit: i < hits,
          cold: i === 0,
          logged: true,
          ...(i < hits ? {} : i % 2 ? { missV: 'high' } : { missH: 'left' }),
        });
      }
    }
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await page.waitForTimeout(150);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const g = st.guns[0],
    l = g.loads[0];
  const routes = [
    'shoot',
    'quick',
    'card',
    'minicard',
    'guns',
    `rifle/${g.id}`,
    `gun/${g.id}`,
    `load/${g.id}/${l.id}`,
    `dope/${g.id}/${l.id}`,
    `log/${g.id}`,
    `shots/${g.id}`,
    `progress/${g.id}`,
    `cards/${g.id}`,
    `ammo/${g.id}/${l.id}`,
    `chrono/${g.id}/${l.id}`,
    `dev/${g.id}`,
    `sharegun/${g.id}`,
    'settings',
    'fieldtest',
    `addloads/${g.id}`,
    'checkup',
    'hunts',
    'hunt/new',
    'compare',
    'safety',
    'privacy',
    'shareapp',
    'help',
    'setup',
    'timer',
    'stagecard',
  ];
  for (const r of routes) {
    await page.goto(BASE + '#' + r);
    await page.waitForTimeout(150);
    if (r === 'quick') {
      await page.goto(BASE + '#shoot');
      await page.waitForTimeout(100);
    }
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    const bad = await page.evaluate(() => {
      const out = [];
      const name = (el) => {
        if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.title) return true;
        if (el.id && document.querySelector(`label[for="${el.id}"]`)) return true;
        if (el.closest('label')) return true;
        if (/^(BUTTON|A)$/.test(el.tagName) && el.textContent.trim()) return true;
        if (el.type === 'hidden') return true;
        return false;
      };
      for (const el of document.querySelectorAll('main input, main select, main textarea, main button, main a[href], header button, nav a')) {
        if (el.offsetParent === null && el.type !== 'file') continue;
        if (!name(el))
          out.push(
            `${el.tagName.toLowerCase()}${el.name ? '[name=' + el.name + ']' : ''}${el.dataset.action ? '[' + el.dataset.action + ']' : ''}${el.dataset.bind ? '{' + el.dataset.bind + '}' : ''}${Object.keys(
              el.dataset,
            )
              .filter((k) => !['action', 'bind'].includes(k))
              .map((k) => '(' + k + ')')
              .join('')}`,
          );
      }
      return [...new Set(out)];
    });
    if (bad.length) errors.push(`${r.split('/')[0]}: no accessible name for ${bad.join(', ')}`);
  }
  await browser.close();
  console.log('pages checked:', routes.length);
  finish(errors);
})();
