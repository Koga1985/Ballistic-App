// Shared bits for the browser tests: where the app is served, where
// screenshots go, and how a test reports failure.
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.resolve(__dirname, '../..');
const BASE = process.env.E2E_BASE || 'http://localhost:8765/';
const OUT = process.env.E2E_OUT || path.join(os.tmpdir(), 'ballistic-e2e');
fs.mkdirSync(OUT, { recursive: true });

/** Path for a screenshot or saved file. */
const out = (name) => path.join(OUT, name);

/** A check that fails the test without stopping it. */
function expect(errors, ok, message) {
  if (!ok) errors.push(`expected: ${message}`);
}

/** Report page errors and failed checks; a non-empty list fails the test. */
function finish(errors) {
  if (errors.length) {
    console.error('FAILED:\n  ' + errors.join('\n  '));
    process.exitCode = 1;
  }
}

module.exports = { ROOT, BASE, OUT, out, expect, finish };
