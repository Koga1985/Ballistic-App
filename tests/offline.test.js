// Every file the app loads must be in the service worker's offline list,
// or the app will not open with no signal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const listed = new Set([...sw.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]));

test('every js file is cached for offline use', () => {
  const js = readdirSync(new URL('../js/', import.meta.url)).filter((f) => f.endsWith('.js'));
  const missing = js.filter((f) => !listed.has(`js/${f}`));
  assert.deepEqual(missing, [], `add these to FILES in sw.js (and bump VERSION): ${missing.join(', ')}`);
});

test('every listed file exists', () => {
  for (const f of listed) {
    if (f === '' || f.endsWith('/')) continue;
    assert.doesNotThrow(() => readFileSync(new URL(`../${f}`, import.meta.url)), f);
  }
});

test('home-screen shortcuts point at routes the app handles', () => {
  const m = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  for (const s of m.shortcuts) {
    const route = s.url.replace('./#', '');
    assert.ok(app.includes(`case '${route}':`), `${s.url} has no route`);
  }
});
