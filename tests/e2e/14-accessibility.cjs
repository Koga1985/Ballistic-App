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
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('ballistic-app/v1')));
  const g = st.guns[0], l = g.loads[0];
  const routes = ['shoot', 'quick', 'card', 'minicard', 'guns', `rifle/${g.id}`, `gun/${g.id}`, `load/${g.id}/${l.id}`, `dope/${g.id}/${l.id}`, `log/${g.id}`, `shots/${g.id}`, `ammo/${g.id}/${l.id}`, `chrono/${g.id}/${l.id}`, `dev/${g.id}`, `sharegun/${g.id}`, 'settings', 'fieldtest', `addloads/${g.id}`, 'checkup', 'compare', 'safety', 'help', 'setup', 'timer', 'stagecard'];
  for (const r of routes) {
    await page.goto(BASE + '#' + r);
    await page.waitForTimeout(150);
    if (r === 'quick') { await page.goto(BASE + '#shoot'); await page.waitForTimeout(100); }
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
        if (!name(el)) out.push(`${el.tagName.toLowerCase()}${el.name ? '[name=' + el.name + ']' : ''}${el.dataset.action ? '[' + el.dataset.action + ']' : ''}${el.dataset.bind ? '{' + el.dataset.bind + '}' : ''}${Object.keys(el.dataset).filter(k=>!['action','bind'].includes(k)).map(k=>'('+k+')').join('')}`);
      }
      return [...new Set(out)];
    });
    if (bad.length) errors.push(`${r.split('/')[0]}: no accessible name for ${bad.join(', ')}`);
  }
  await browser.close();
  console.log('pages checked:', routes.length);
  finish(errors);
})();
