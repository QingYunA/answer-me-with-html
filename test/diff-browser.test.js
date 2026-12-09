// Browser seam for diff blocks: the line-number gutter must stay one line high when the numbers reach four digits.
// Slow and needs Chrome, so it runs only with AM_E2E=1.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { connect, devtoolsUrl, findChrome } from '../src/video/export.js';
import { renderDoc } from '../src/render.js';

const CHROME = findChrome();
const SKIP = process.env.AM_E2E !== '1'
  ? 'set AM_E2E=1 to run the browser diff tests'
  : !CHROME ? 'no Chrome found (set AM_CHROME)' : typeof WebSocket === 'undefined' ? 'needs Node 22 (built-in WebSocket)' : false;

const DESKTOP = 1440;
const ONE_LINE_MAX = 24; // a row of one line is 19px at the default size; a wrapped gutter doubles it

const DRAFT = `---
title: Gutter numbers
lang: en
---
## A Four digit line numbers

\`\`\`diff file=src/big.js
@@ -998,4 +998,4 @@
 const a = 1;
-const b = 2;
+const b = 3;
 const c = 4;
 const d = 5;
@@ -10998,3 +10998,3 @@
 const e = 6;
-const f = 7;
+const f = 8;
 const g = 9;
\`\`\`
`;

let tmp;
let file;
let chrome;
let cdp;
let session;

const page = (method, params) => cdp.send(method, params, session);
const evaluate = async (expression) => {
  const r = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`page script error: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};

const ROWS = `(() => [...document.querySelectorAll('.am-code--diff .am-ln:not(.am-ln--meta):not(.am-ln--hunk)')]
  .map((l) => ({ o: l.dataset.o ?? '', n: l.dataset.n ?? '', height: l.getBoundingClientRect().height })))()`;

before(async () => {
  if (SKIP) return;
  tmp = mkdtempSync(join(tmpdir(), 'am-diff-'));
  file = join(tmp, 'gutter.html');
  writeFileSync(file, renderDoc(DRAFT).html);
  chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(tmp, 'profile')}`,
    '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--force-device-scale-factor=1', `--window-size=${DESKTOP},900`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  cdp = await connect(await devtoolsUrl(chrome));
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId: session } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
  await page('Page.enable');
});

after(async () => {
  cdp?.close();
  if (chrome) {
    await new Promise((r) => {
      if (chrome.exitCode !== null) return r();
      const timer = setTimeout(r, 3000);
      chrome.once('exit', () => { clearTimeout(timer); r(); });
      chrome.kill();
    });
  }
  try {
    if (tmp) rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  } catch (e) {
    // Chrome helper processes can still write to the profile after the main process exits (#74).
    console.warn(`Could not remove ${tmp}: ${e.message}`);
  }
});

test('e2e diff: four-digit line numbers do not wrap the gutter', { skip: SKIP, timeout: 60000 }, async () => {
  await page('Emulation.setDeviceMetricsOverride', { width: DESKTOP, height: 900, deviceScaleFactor: 1, mobile: false });
  const loaded = cdp.once('Page.loadEventFired');
  await page('Page.navigate', { url: pathToFileURL(file).href });
  await loaded;
  await evaluate('document.fonts.ready.then(() => true)');
  const rows = await evaluate(ROWS);
  assert.equal(rows.length, 9, 'every code row of both hunks is measured');
  assert.ok(rows.some((r) => r.o.length >= 4 || r.n.length >= 4), 'the draft has line numbers of four digits');
  for (const r of rows) {
    assert.ok(r.height <= ONE_LINE_MAX, `row ${r.o}/${r.n} is ${r.height}px high, more than one line (${ONE_LINE_MAX}px)`);
  }
});
