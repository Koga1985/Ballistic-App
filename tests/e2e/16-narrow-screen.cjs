// Every page fits a small phone with a wide font and Android's larger text
// setting: nothing wider than the screen (which would zoom the page out and
// push the tab bar off the bottom).
const { chromium, devices } = require('playwright');
const { BASE, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } });
  await ctx.addInitScript(() =>
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = 'html{font-size:115%} *{font-family:"DejaVu Sans",Verdana,sans-serif !important}';
      document.head.appendChild(st);
    }),
  );
  await ctx.route(/tile\.|opentopomap|arcgisonline|openstreetmap/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  // Data that makes long labels: a truing change to undo, shots, a target, a past-travel shot.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    const g = s.guns[0];
    const l = g.loads[0];
    g.optic.maxElevation = 6;
    l.truing = [{ at: new Date().toISOString(), kind: 'mv', from: 2650, to: l.muzzleVelocity }];
    l.dope = [
      {
        id: 'd1',
        rangeM: 548.6,
        elev: 3.6,
        wind: 0.4,
        units: 'MIL',
        confirmed: true,
        date: '2026-12-01',
        notes: 'confirmed three hits on a 12 inch plate in gusting wind',
      },
    ];
    g.shots = [{ id: 's1', at: new Date().toISOString(), date: new Date().toISOString().slice(0, 10), loadId: l.id, rangeM: 300, hit: true, cold: true }];
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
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
    'shoot/1400',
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
    'map',
  ];
  await page.goto(BASE + `#dope/${g.id}/${l.id}`);
  await page.waitForTimeout(150);
  expect(errors, !!(await page.$('[data-action=undo-truing]')), 'test data shows the long "Undo the last change" button');
  for (const r of routes) {
    await page.goto(BASE + '#' + r);
    await page.waitForTimeout(150);
    if (r === 'quick') {
      await page.goto(BASE + '#shoot');
      await page.waitForTimeout(100);
    }
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
    await page.waitForTimeout(50);
    const wide = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      const bad = [...document.querySelectorAll('#app *, #tabs, header')]
        .filter((x) => x.getBoundingClientRect().right > w + 1 && !x.closest('.table-wrap, .leaflet-container, .minicard-page, .print-only'))
        .filter((x) => getComputedStyle(x).position !== 'fixed')
        // An <svg> clips its own drawing (the reticle picture draws past its
        // edge on purpose): only the <svg> box itself has to fit.
        .filter((x) => !x.ownerSVGElement);
      // report the innermost offenders
      return [
        window.innerWidth,
        bad
          .filter((x) => !bad.some((y) => y !== x && x.contains(y)))
          .slice(0, 3)
          .map((x) => x.outerHTML.slice(0, 100)),
      ];
    });
    if (wide[0] !== 360 || wide[1].length) {
      errors.push(`${r.split('/')[0]}: wider than the screen (viewport ${wide[0]}): ${wide[1].join(' | ')}`);
      await page.screenshot({ path: out(`narrow-${r.split('/')[0]}.png`) });
    }
  }
  console.log('pages checked:', routes.length);
  await browser.close();
  finish(errors);
})();
