// BDC follow-through and second focal plane power: the hold at another
// power, mark distances, DOPE typed as a mark, spotting and shot records.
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
  const fullView = async () => {
    const b = await page.$('[data-action=quick-view][data-on="0"]');
    if (b) {
      await b.click();
      await page.waitForTimeout(150);
    }
  };

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);
  await page.click('[data-action=shooter-type][data-type="range"]');
  await page.waitForTimeout(150);
  const gunId = (await db()).guns[0].id;
  await go(`gun/${gunId}`);
  await page.fill('[data-scope-search]', 'tango msr');
  await page.waitForTimeout(100);
  await page.click('[data-action=scope-pick] >> nth=0');
  await page.fill('[name="optic.bdcMarks"]', '9, 13.5, 18.5');
  await page.click('form[data-form=gun] button[type=submit]');
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
    s.shot.rangeM = 400 * 0.9144;
    localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
  });
  await page.reload();
  await go('shoot');
  const tv = await page.$('[data-action=quick-view][data-on="1"]');
  if (tv) {
    await tv.click();
    await page.waitForTimeout(150);
  }

  // ---- power picker (1-6x, calibrated 6x); other ranges fit on one row
  const ch = await page.evaluate(async () => {
    const { powerChoices } = await import('./js/ui-core.js');
    const g = (name, cal) => ({ optic: { name, focalPlane: 'SFP', calibratedMag: cal, kind: 'scope' } });
    return [
      powerChoices(g('Sig Sauer Tango-MSR 1-10x28', 10)),
      powerChoices(g('Vortex Strike Eagle 1-8x24', 8)),
      powerChoices(g('X 3-18x44', 18)),
      powerChoices(g('X 5-25x56', 25)),
      powerChoices(g('X 4-16x44', 10)),
    ].map((l) => l.join(','));
  });
  expect(
    errors,
    ch[0] === '1,2,4,6,8,10' && ch[1] === '1,2,4,6,8' && ch[2] === '3,6,9,12,15,18' && ch[3] === '5,10,15,20,25' && ch[4] === '4,8,10,12,16',
    `power choices ${ch}`,
  );
  // ---- power picker (1-6x, calibrated 6x)
  const chips = await page.$$eval('#quick-sol [data-action=power-set]', (b) => b.map((x) => x.textContent.trim()));
  expect(errors, chips.join(',') === '1×,2×,3×,4×,5×,6× ✓', `power chips ${chips}`);
  const holdAt = async () => Number((await text('#quick-sol')).match(/Hold\s*↑ ([\d.]+)/)[1]);
  const h6 = await holdAt();
  await page.click('#quick-sol [data-action=power-set][data-power="4"]');
  await page.waitForTimeout(150);
  const h4 = await holdAt();
  expect(errors, Math.abs(h4 - (h6 * 4) / 6) < 0.15, `hold at 4x ${h4} = ${h6} x 4/6`);
  await fullView();
  const sol = await text('#solution');
  expect(errors, /Second focal plane at 4×: reticle holds are converted/.test(sol), 'SFP conversion note');
  expect(errors, /Marks today at 4×:/.test(sol), 'mark distances at 4x');
  const marks4 = sol.match(/Marks today at 4×: ([^]*?yd)(?: |$)/);
  await page.click('#solution [data-action=power-set][data-power="6"]');
  await page.waitForTimeout(150);
  const sol6 = await text('#solution');
  const m = sol6.match(/Marks today: .*?shoe (\d+) yd · #1 (\d+) yd · #2 (\d+) yd/);
  expect(errors, m && +m[1] < +m[2] && +m[2] < +m[3], `mark distances increase: ${m && m.slice(1)}`);
  expect(errors, marks4 && !sol6.includes(marks4[1]), 'mark distances change with power');
  await page.screenshot({ path: out('r31-power.png'), fullPage: true });

  // ---- card shows marks and power
  await page.click('#solution [data-action=power-set][data-power="4"]');
  await page.waitForTimeout(150);
  await go('card');
  const card = await text();
  expect(errors, /reticle holds at 4×/.test(card) && /Marks today at 4×/.test(card), 'card notes the power and marks');
  await go('shoot');
  await fullView();
  await page.click('#solution [data-action=power-set][data-power="6"]');
  await page.waitForTimeout(150);

  // ---- recorded shot says held, with the mark
  await page.click('[data-action=shot-record][data-hit="1"]');
  await page.waitForTimeout(150);
  const shot = (await db()).guns[0].shots.slice(-1)[0];
  expect(errors, shot.held > 0 && shot.heldUnits === 'MOA' && /shoe|#/.test(shot.mark), `shot held ${JSON.stringify(shot)}`);
  await go(`progress/${gunId}`);
  const prog = await text();
  expect(errors, /held ↑[\d.]+ MOA \((shoe|#)/.test(prog) && !/dialed/.test(prog), 'shot list says held');

  // ---- spotting: new hold and mark, no clicks
  await go('shoot');
  await fullView();
  await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => d.contains(document.getElementById('spot')) && (d.open = true));
    document.getElementById('spot').open = true;
  });
  await page.fill('[data-spot=up]', '2');
  await page.dispatchEvent('[data-spot=up]', 'input');
  await page.click('[data-action=spot-dir][data-key=upDir][data-val=low]');
  await page.waitForTimeout(150);
  const sp = await text('#spot-out');
  expect(errors, /New hold\s*[\d.]+ MOA high/.test(sp) && /was [\d.]+/.test(sp) && !/clicks/.test(sp), `spotting BDC: ${sp.slice(0, 200)}`);
  expect(errors, /Save the new hold to DOPE/.test(sp), 'spot saves a hold');

  // ---- DOPE typed as a mark
  await go(`dope/${gunId}/${(await db()).guns[0].loads[0].id}`);
  expect(errors, /Hold used \(MOA, or a mark\)/.test(await text()), 'DOPE asks for the hold');
  await page.fill('form[data-form=dope] [name=range]', '450');
  await page.fill('form[data-form=dope] [name=elev]', '#1');
  await page.click('form[data-form=dope] button[type=submit]');
  await page.waitForTimeout(200);
  const dope = (await db()).guns[0].loads[0].dope.slice(-1)[0];
  expect(errors, dope && dope.heldBdc === '#1' && Math.abs(dope.elev - 9) < 0.3, `DOPE from mark ${JSON.stringify(dope && { e: dope.elev, h: dope.heldBdc })}`);
  expect(errors, /\(held #1\)/.test(await text()), 'DOPE list shows the mark');
  await page.fill('form[data-form=dope] [name=range]', '300');
  await page.fill('form[data-form=dope] [name=elev]', 'banana');
  await page.click('form[data-form=dope] button[type=submit]');
  await page.waitForTimeout(150);
  expect(errors, /a mark \(dot, shoe, #1, #2…\)/.test(await text('#toast')), 'bad mark explained');

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
