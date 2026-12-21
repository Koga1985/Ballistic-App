// Runs every browser test in this folder against the app served from the
// repository, in a phone-sized Chromium. Usage: npm run e2e [-- name-filter]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.csv': 'text/csv',
};

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(ROOT, url.endsWith('/') ? `${url}index.html` : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});

server.listen(0, '127.0.0.1', async () => {
  // localhost (not 127.0.0.1) so the service worker is allowed.
  const base = `http://localhost:${server.address().port}/`;
  const filter = process.argv[2] || '';
  const tests = fs
    .readdirSync(__dirname)
    .filter((f) => /^\d\d-.*\.cjs$/.test(f) && f.includes(filter))
    .sort();
  const failed = [];
  for (const t of tests) {
    const started = Date.now();
    const code = await new Promise((resolve) => {
      const p = spawn(process.execPath, [path.join(__dirname, t)], { env: { ...process.env, E2E_BASE: base }, stdio: ['ignore', 'pipe', 'pipe'] });
      let log = '';
      p.stdout.on('data', (d) => (log += d));
      p.stderr.on('data', (d) => (log += d));
      const timer = setTimeout(() => p.kill('SIGKILL'), 240000);
      p.on('close', (c) => {
        clearTimeout(timer);
        if (c !== 0 || process.env.E2E_VERBOSE) process.stdout.write(log.replace(/^/gm, '    '));
        resolve(c);
      });
    });
    console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${t} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    if (code !== 0) failed.push(t);
  }
  server.close();
  console.log(`\n${tests.length - failed.length} of ${tests.length} browser tests passed.`);
  process.exit(failed.length ? 1 : 0);
});
