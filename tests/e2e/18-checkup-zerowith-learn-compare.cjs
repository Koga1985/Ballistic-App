// Round 12: rifle checkup, a load on another load's zero, learned barrel
// loss with re-estimate, compare two loads.
const { chromium, devices } = require('playwright');
const { BASE, out, expect, finish } = require('./helpers.cjs');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => {
    window.__opened = [];
    window.open = (u) => {
      window.__opened.push(u);
      return null;
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push('console ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const setDb = async (fn) => {
    await page.evaluate((src) => {
      const s = JSON.parse(localStorage.getItem('ballistic-app/v1'));
      new Function('s', src)(s);
      localStorage.setItem('ballistic-app/v1', JSON.stringify(s));
    }, fn);
    await page.reload();
    await page.waitForTimeout(150);
  };
  const go = async (h) => {
    await page.goto(BASE + '#' + h);
    await page.waitForTimeout(150);
  };
  const text = async () => (await page.textContent('#app')).replace(/\s+/g, ' ');

  await page.goto(BASE);
  await page.click('[data-action=sample-load]');
  await page.waitForTimeout(200);

  // A 16 in 300 BLK with supersonic (chronographed) and subsonic loads, and
  // a 16 in 5.56 with one chronographed and one estimated factory load.
  await setDb(`
    const base = s.guns[0];
    const mk = (o) => Object.assign(JSON.parse(JSON.stringify(base.loads[0])), { dope: [], chrono: [], truing: [], card: null }, o);
    const blk = JSON.parse(JSON.stringify(base));
    Object.assign(blk, { id: 'blk', name: '300 BLK', caliber: '300 BLK', barrelLength: 16, sightHeight: 2.6, zeroRange: 100, twist: 7, sample: false, log: [], shots: [], loadDev: [],
      loads: [mk({ id: 'sup', name: 'Super 110', bullet: '110 gr', weight: 110, diameter: 0.308, dragModel: 'G1', bc: 0.29, muzzleVelocity: 2250, mvSource: 'chrono', length: 1.1 }),
              mk({ id: 'sub', name: 'Sub 200', bullet: '200 gr Magtech FMJ', weight: 200, diameter: 0.308, dragModel: 'G1', bc: 0.56, muzzleVelocity: 1050, mvSource: 'box', length: '' })] });
    const ar = JSON.parse(JSON.stringify(base));
    Object.assign(ar, { id: 'ar', name: 'AR', caliber: '5.56 NATO', barrelLength: 16, sightHeight: 2.6, zeroRange: 50, twist: 7, sample: false, log: [], shots: [], loadDev: [],
      loads: [mk({ id: 'xm', name: 'XM193', weight: 55, diameter: 0.224, dragModel: 'G1', bc: 0.243, muzzleVelocity: 2965, mvSource: 'chrono', boxVelocity: 3165, boxBarrelIn: 24, length: 0.75 }),
              mk({ id: 'gm', name: 'GM 69', weight: 69, diameter: 0.224, dragModel: 'G1', bc: 0.305, muzzleVelocity: 2710, mvSource: 'estimate', boxVelocity: 2950, boxBarrelIn: 24, length: 0.9 })] });
    s.guns.push(blk, ar);
    s.selection = { gunId: 'blk', loadId: 'sub' };
  `);

  // ---- 1. checkup
  await go('guns');
  expect(errors, /Rifle checkup/.test(await text()) && /to fix|to check/.test(await text()), 'Rifles tab shows the checkup summary');
  await go('checkup');
  let t = await text();
  expect(errors, /Sub 200: velocity 1050 fps is not chronographed or trued/.test(t), 'unconfirmed velocity listed');
  expect(errors, !/bullet length|stability/i.test(t), 'no bullet length or stability items');
  expect(errors, /Sample 6\.5 Creedmoor/.test(t) && /300 BLK/.test(t), 'every rifle has a section');
  await page.screenshot({ path: out('r12-checkup.png'), fullPage: true });
  const before = (await page.$$('.checkup-list li')).length;
  await page.click('[data-action=checkup-ok]');
  await page.waitForTimeout(150);
  expect(errors, (await page.$$('.checkup-list li')).length === before - 1 && /marked fine/.test(await text()), 'item marked fine is hidden');
  await page.click('a[href="#gun/blk/optic.maxElevation"]');
  await page.waitForTimeout(250);
  expect(errors, (await page.evaluate(() => document.activeElement && document.activeElement.name)) === 'optic.maxElevation', 'scope travel field focused');
  expect(errors, !(await page.$('[name=length]')), 'no bullet length field');
  await go('load/blk/sub');

  // ---- 2. zeroed with the supersonic load, via the form
  await page.selectOption('[name=zeroWith]', 'sup');
  await page.click('form[data-form=load] [type=submit]');
  await page.waitForTimeout(200);
  let s = await db();
  expect(errors, s.guns.find((g) => g.id === 'blk').loads.find((l) => l.id === 'sub').zeroWith === 'sup', 'zeroWith saved');
  await setDb(`s.selection = { gunId: 'blk', loadId: 'sub' }; s.shot.rangeM = 91.44; s.shot.windMph = 0;`);
  await go('shoot');
  t = await text();
  expect(errors, /On the zero of 110 gr Super 110: impact at 100 yd not measured yet/.test(t), 'Shoot notes the borrowed zero');
  await go('card');
  const row100 = async () =>
    (await page.$$eval('#card-table tbody tr', (rs) => rs.map((r) => Array.from(r.cells).map((c) => c.textContent.trim())))).find((c) => c[0] === '100');
  const e1 = Number((await row100())[1]);
  expect(errors, e1 > 2.5 && e1 < 4.5, `subsonic on super zero, 100 yd elevation ${e1} MIL`);
  expect(errors, /shot on the zero of 110 gr Super 110/.test(await text()), 'Card explains the zero');
  // Measured 3 in high at 100 yd: about 0.8 MIL less.
  await setDb(`const l = s.guns.find((g) => g.id === 'blk').loads.find((l) => l.id === 'sub'); l.zeroWithUpIn = 3;`);
  await go('card');
  const e2 = Number((await row100())[1]);
  expect(errors, Math.abs(e1 - e2 - 0.8) < 0.15, `measured impact applied: ${e1} -> ${e2}`);
  await page.screenshot({ path: out('r12-zerowith-card.png'), fullPage: true });

  // ---- 3. learned barrel loss
  await go('rifle/ar');
  t = await text();
  expect(errors, /runs about 25 fps per inch slower/.test(t), 'learned rate shown');
  expect(errors, /GM 69 2710 → 2750/.test(t), `re-estimate preview: ${(t.match(/Re-estimate[^.]*/) || [])[0]}`);
  await page.click('[data-action=reestimate]');
  await page.waitForTimeout(150);
  s = await db();
  expect(errors, s.guns.find((g) => g.id === 'ar').loads.find((l) => l.id === 'gm').muzzleVelocity === 2750, 'GM 69 re-estimated to 2750');
  expect(errors, !(await page.$('[data-action=reestimate]')), 'nothing left to re-estimate');
  await go('addloads/ar');
  expect(errors, /about \d+ fps in your 16 in barrel/.test(await text()), 'add-loads list uses the estimate');

  // ---- 5. compare
  await setDb(`s.selection = { gunId: 'blk', loadId: 'sup' }; s.compare = {};`);
  await go('card');
  await page.click('a[href="#compare"]');
  await page.waitForTimeout(200);
  expect(errors, (await page.inputValue('[data-compare=a]')) === 'blk|sup', 'A defaults to the load in use');
  await page.selectOption('[data-compare=b]', 'blk|sub');
  await page.waitForTimeout(200);
  expect(errors, (await page.inputValue('[data-compare=b]')) === 'blk|sub', 'B chosen');
  const rows = await page.$$eval('.compare-table tbody tr', (rs) => rs.map((r) => Array.from(r.cells).map((c) => c.textContent.trim())));
  expect(errors, rows.length >= 5 && rows.every((r) => r.length === 9), `compare rows ${rows.length}`);
  expect(errors, /needs [\d.]+ MIL more elevation/.test(await text()), 'summary sentence');
  expect(errors, (await db()).compare.b === 'blk|sub', 'picks saved');
  await page.screenshot({ path: out('r12-compare.png'), fullPage: true });

  // ---- backup reminder right after saving DOPE
  await setDb(
    `const now = new Date().toISOString(); s.meta.lastBackupAt = now; s.meta.lastChangeAt = now; s.selection = { gunId: 'blk', loadId: 'sup' }; s.settings.quickView = false;`,
  );
  await go('shoot');
  expect(errors, !/Back up your data/.test(await text()), 'no reminder right after a backup');
  await page.click('[data-action=dope-from-shot]');
  await page.waitForSelector('[data-form="dope"]');
  await page.fill('[name=elev]', '1.2');
  await page.click('button:has-text("Save entry")');
  await page.waitForTimeout(200);
  expect(errors, /You saved DOPE for 110 gr Super 110 since your last backup/.test(await text()), 'reminder right after saving DOPE');
  await page.screenshot({ path: out('r13-backup-reminder.png') });

  console.log('ERRORS:', errors.length ? errors : 'none');
  await browser.close();
  finish(errors);
})();
