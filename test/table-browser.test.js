// Real-Chrome seam for opted-in Markdown tables: value sorting, keyboard access, filtering, print, no-JS output and the CSP.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connect, devtoolsUrl, findChrome } from '../src/video/export.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = findChrome();
const SKIP = process.env.AM_E2E !== '1'
  ? 'set AM_E2E=1 to run the browser table tests'
  : !CHROME ? 'no Chrome found (set AM_CHROME)' : typeof WebSocket === 'undefined' ? 'needs Node 22 (built-in WebSocket)' : false;

const DRAFT = `---
title: Table interactions
lang: en
---
## A Projects
| Project [docs](https://example.com) | Stars | Updated | Kind |
| --- | ---: | --- | --- |
| alpha | 12000 | 2025-09-30 | Library |
| beta | 900 | 2026-10-20 | CLI |
| gamma | 3000 | 2024-01-01 | Library |
{table sort filter}

## B Static
| Name | Value |
| --- | ---: |
| delta | 4 |

## C Mixed values
| Item | Value |
| --- | ---: |
| empty |  |
| negative | -40 |
| grouped | $1,200 |
| currency | $900 |
| text | 10a |
| two | 2 |
| eight | 8 |
| ten | 10 |
| percent | 12% |
{table sort}

## D Exact integers and ties
| Item | Value |
| --- | ---: |
| larger | 9007199254740993 |
| smaller | 9007199254740992 |
| largest | 9007199254740994 |
| integer-first | 2 |
| decimal-second | 2.0 |
{table sort}

## E Impossible date
| Item | Value |
| --- | ---: |
| invalid | 2024-02-31 |
| march-first | 2024-03-01 |
| march-second | 2024-03-02 |
{table sort}

## F Exact integers with a zero fraction
| Item | Value |
| --- | ---: |
| larger | 9007199254740993.0 |
| smaller | 9007199254740992.0 |
{table sort}

## G API migration
\`\`\`api
~ GET /users/{id}
response 200 User
  id string required
  - email string optional
  + email string required
+ POST /users/batch
request BatchRequest
  ids string[] required
- RPC Users/GetLegacy
response OK User
  id string required
\`\`\`

## H Code diff palette
\`\`\`diff
-old
+new
\`\`\`

## I API views drop hidden space
\`\`\`api
+ POST /orders
request Order
  id string
- GET /legacy
response 200 Legacy
  id string
GET /health
response 200 Health
  ok string
  + detail string optional
  - trace string | removed note
\`\`\`

## J API type names
\`\`\`api
GET /orders/{id}
response 200 Order
  id string required | Order id
  status OrderStatus required | Current state of the order
  refund_amount number optional
\`\`\`

## K Column widths
| Id | Description | Status |
| --- | --- | --- |
| 1 | A long description that needs most of the room in this table, more than the other two columns together | done |
| 2 | Short | open |
{table widths="1,3,1"}
`;

let tmp;
let chrome;
let cdp;
let session;
let file;

const send = (method, params) => cdp.send(method, params, session);
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(`page script error: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
  return result.result.value;
};
const projects = () => evaluate('[...document.querySelectorAll("table[data-am-table]")[0].tBodies[0].rows].map((row) => ({ name: row.cells[0].textContent, hidden: row.hidden }))');
const items = (table) => evaluate(`[...document.querySelectorAll('table[data-am-table]')[${table}].tBodies[0].rows].map((row) => row.cells[0].textContent)`);
const click = (column, table = 0) => evaluate(`document.querySelectorAll('table[data-am-table]')[${table}].tHead.rows[0].cells[${column}].querySelector('button').click()`);

before(async () => {
  if (SKIP) return;
  tmp = mkdtempSync(join(tmpdir(), 'am-table-'));
  writeFileSync(join(tmp, 'd.md'), DRAFT);
  file = join(tmp, 'page.html');
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', join(tmp, 'd.md'), '-o', file, '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: join(tmp, 'home') }, stdio: 'pipe',
  });
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(tmp, 'profile')}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  cdp = await connect(await devtoolsUrl(chrome));
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId: session } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.__csp = []; document.addEventListener("securitypolicyviolation", (event) => window.__csp.push({ directive: event.violatedDirective, sample: event.sample }));',
  });
  const loaded = cdp.once('Page.loadEventFired');
  await send('Page.navigate', { url: pathToFileURL(file).href });
  await loaded;
  await new Promise((resolve) => setTimeout(resolve, 300));
});

after(async () => {
  cdp?.close();
  if (chrome && chrome.exitCode === null) {
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 3000);
      chrome.once('exit', () => { clearTimeout(timer); resolve(); });
      chrome.kill();
    });
  }
  try {
    if (tmp) rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  } catch (error) {
    console.warn(`Could not remove ${tmp}: ${error.message}`);
  }
});

test('e2e table: numeric and date columns sort by value, toggle direction, and set aria-sort with no CSP violation', { skip: SKIP }, async () => {
  assert.deepEqual((await projects()).map((row) => row.name), ['alpha', 'beta', 'gamma']);
  assert.equal(await evaluate('document.querySelectorAll(".am-table-wrap:not(:has(table[data-am-table])) .am-table-sort").length'), 0);

  await click(1);
  assert.deepEqual((await projects()).map((row) => row.name), ['beta', 'gamma', 'alpha']);
  assert.equal(await evaluate('document.querySelectorAll("table[data-am-table] th")[1].getAttribute("aria-sort")'), 'ascending');
  await click(1);
  assert.deepEqual((await projects()).map((row) => row.name), ['alpha', 'gamma', 'beta']);
  assert.equal(await evaluate('document.querySelectorAll("table[data-am-table] th")[1].getAttribute("aria-sort")'), 'descending');

  await evaluate('document.querySelectorAll("table[data-am-table] th")[2].querySelector("button").focus()');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  assert.deepEqual((await projects()).map((row) => row.name), ['gamma', 'alpha', 'beta']);
  assert.equal(await evaluate('document.querySelectorAll("table[data-am-table] th")[2].getAttribute("aria-sort")'), 'ascending');
  assert.equal(await evaluate('document.querySelectorAll("table[data-am-table] th")[1].hasAttribute("aria-sort")'), false);
  assert.deepEqual(await evaluate('window.__csp'), []);
});

test('e2e table: header links stay outside sort buttons and do not trigger sorting', { skip: SKIP }, async () => {
  const before = (await projects()).map((row) => row.name);
  const structure = await evaluate(`(() => {
    const head = document.querySelectorAll('table[data-am-table] th')[0];
    const link = head.querySelector('a');
    link.addEventListener('click', (event) => event.preventDefault(), { once: true });
    link.click();
    return { nested: Boolean(head.querySelector('button a')), label: head.querySelector('button').getAttribute('aria-label') };
  })()`);
  assert.equal(structure.nested, false);
  assert.equal(structure.label, 'Project docs');
  assert.deepEqual((await projects()).map((row) => row.name), before);
  assert.equal(await evaluate('document.querySelectorAll("table[data-am-table] th")[0].hasAttribute("aria-sort")'), false);
});

test('e2e table: mixed value columns use one total order with parseable values before text', { skip: SKIP }, async () => {
  await click(1, 1);
  assert.deepEqual(await items(1), ['negative', 'two', 'eight', 'ten', 'percent', 'currency', 'grouped', 'empty', 'text']);
  await click(1, 1);
  assert.deepEqual(await items(1), ['text', 'empty', 'grouped', 'currency', 'percent', 'ten', 'eight', 'two', 'negative']);
});

test('e2e table: integers beyond 2^53 compare exactly and numeric ties stay stable', { skip: SKIP }, async () => {
  await click(1, 2);
  assert.deepEqual(await items(2), ['integer-first', 'decimal-second', 'smaller', 'larger', 'largest']);
  await click(1, 2);
  assert.deepEqual(await items(2), ['largest', 'larger', 'smaller', 'integer-first', 'decimal-second']);
});

test('e2e table: integers with an all-zero fraction beyond 2^53 compare exactly', { skip: SKIP }, async () => {
  await click(1, 4);
  assert.deepEqual(await items(4), ['smaller', 'larger']);
});

test('e2e table: the sort button replaces the first moved node, so text before a header link stays before it', { skip: SKIP }, async () => {
  const order = await evaluate(`[...document.querySelectorAll('table[data-am-table] th')[0].childNodes].map((node) => node.nodeType === 1 ? node.tagName : node.textContent.trim())`);
  assert.deepEqual(order, ['BUTTON', 'A']);
  assert.equal(await evaluate(`document.querySelectorAll('table[data-am-table] th')[0].querySelector('button').textContent.trim()`), 'Project');
});

test('e2e table: impossible ISO dates sort as text instead of overflowing into March', { skip: SKIP }, async () => {
  await click(1, 3);
  assert.deepEqual(await items(3), ['march-first', 'march-second', 'invalid']);
});

test('e2e table: the filter hides only non-matching rows and clearing restores all of them under the CSP', { skip: SKIP }, async () => {
  assert.equal(await evaluate('document.querySelector("[data-am-table-filter]").closest(".am-table-controls").hidden'), false);
  await evaluate(`(() => {
    const input = document.querySelector('[data-am-table-filter]');
    input.value = 'CLI';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  // Compared by name: the sort tests before this one leave the rows in their own order.
  const byName = (rows) => rows.map((row) => [row.name, row.hidden]).sort(([a], [b]) => a.localeCompare(b));
  assert.deepEqual(byName(await projects()), [['alpha', true], ['beta', false], ['gamma', true]]);
  await evaluate(`(() => {
    const input = document.querySelector('[data-am-table-filter]');
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  assert.deepEqual((await projects()).map((row) => row.hidden), [false, false, false]);
  assert.deepEqual(await evaluate('window.__csp'), []);
});

// API view changes must hide whole added/removed endpoints and select the correct old/new field definition together.
test('e2e api: one switch changes multiple HTTP/RPC contracts and their exact field definitions', { skip: SKIP }, async () => {
  // snapshot clicks the real view control and reads only contracts and rows that occupy visible layout boxes.
  const snapshot = (view) => evaluate(`(() => {
    const host = document.querySelector('#panel-G .am-api');
    host.querySelector('button[data-view="${view}"]').click();
    return [...host.querySelectorAll('.am-api-contract')].filter((el) => el.getClientRects().length).map((contract) => ({
      target: [...contract.querySelector('.am-api-endpoint').querySelectorAll('strong,code')].map((el) => el.textContent).join(' '),
      fields: [...contract.querySelectorAll('tbody tr')].filter((row) => row.getClientRects().length).map((row) => ({
        name: row.cells[0].querySelector('code').textContent,
        requirement: row.cells[2].textContent,
      })),
    }));
  })()`);
  const changes = await snapshot('changes');
  assert.deepEqual(changes.map((contract) => contract.target), ['GET /users/{id}', 'POST /users/batch', 'RPC Users/GetLegacy']);
  assert.deepEqual(changes[0].fields.map((field) => field.name), ['id', 'email', 'email']);
  const before = await snapshot('before');
  assert.deepEqual(before.map((contract) => contract.target), ['GET /users/{id}', 'RPC Users/GetLegacy']);
  assert.deepEqual(before[0].fields, [{ name: 'id', requirement: 'Required' }, { name: 'email', requirement: 'Optional' }]);
  const after = await snapshot('after');
  assert.deepEqual(after.map((contract) => contract.target), ['GET /users/{id}', 'POST /users/batch']);
  assert.deepEqual(after[0].fields, [{ name: 'id', requirement: 'Required' }, { name: 'email', requirement: 'Required' }]);
  assert.equal(await evaluate(`document.querySelector('#panel-G [data-view="after"]').getAttribute('aria-pressed')`), 'true');
  assert.deepEqual(await snapshot('changes'), changes);
  assert.deepEqual(await evaluate('window.__csp'), []);
});

// A view must not keep the separator of a hidden first contract, nor a column that only hidden fields need.
test('e2e api: Before and After collapse hidden contracts and columns', { skip: SKIP }, async () => {
  const view = (name) => evaluate(`(() => {
    const host = document.querySelector('#panel-I .am-api');
    host.querySelector('button[data-view="${name}"]').click();
    const shown = (el) => el.getClientRects().length > 0;
    return [...host.querySelectorAll('.am-api-contract')].filter(shown).map((contract) => {
      const style = getComputedStyle(contract);
      return {
        target: contract.querySelector('.am-api-endpoint code').textContent,
        separator: [style.borderBlockStartWidth, style.marginBlockStart, style.paddingBlockStart].join(' '),
        columns: [...contract.querySelectorAll('thead th')].filter(shown).map((th) => th.textContent),
        cells: [...contract.querySelectorAll('tbody tr')].filter(shown).map((row) => [...row.cells].filter(shown).length),
      };
    });
  })()`);
  const before = await view('before');
  assert.deepEqual(before.map((contract) => contract.target), ['/legacy', '/health']);
  assert.equal(before[0].separator, '0px 0px 0px');
  assert.notEqual(before[1].separator, '0px 0px 0px');
  assert.deepEqual(before[1].columns, ['Field', 'Type', 'Description']);
  assert.deepEqual(before[1].cells, [3, 3]);
  const after = await view('after');
  assert.deepEqual(after.map((contract) => contract.target), ['/orders', '/health']);
  assert.equal(after[0].separator, '0px 0px 0px');
  assert.notEqual(after[1].separator, '0px 0px 0px');
  assert.deepEqual(after[1].columns, ['Field', 'Type', 'Requirement']);
  assert.deepEqual(after[1].cells, [3, 3]);
  const changes = await view('changes');
  assert.deepEqual(changes.map((contract) => contract.target), ['/orders', '/legacy', '/health']);
  assert.deepEqual(changes[2].columns, ['Field', 'Type', 'Requirement', 'Description']);
  assert.deepEqual(await evaluate('window.__csp'), []);
});

// API additions and deletions must use the code diff palette for fields, endpoints, badges and counts, even when a theme's status color is blue.
test('e2e api: change colors match code diffs in all built-in themes and light/dark modes', { skip: SKIP }, async () => {
  for (const theme of ['blueprint', 'shadcn', 'paper']) {
    for (const mode of ['light', 'dark']) {
      const tones = await evaluate(`(() => {
        document.documentElement.dataset.theme = '${theme}';
        document.documentElement.dataset.mode = '${mode}';
        const host = document.querySelector('#panel-G .am-api');
        return ['added', 'removed'].map((state) => {
          const sign = state === 'added' ? 'add' : 'del';
          return {
            expected: getComputedStyle(document.querySelector('.am-code-stat-' + sign)).color,
            expectedBg: getComputedStyle(document.querySelector('.am-ln--' + sign)).backgroundColor,
            field: getComputedStyle(host.querySelector('tr[data-delta="' + state + '"] th')).color,
            background: getComputedStyle(host.querySelector('tr[data-delta="' + state + '"] th')).backgroundColor,
            endpoint: getComputedStyle(host.querySelector('article[data-delta="' + state + '"] .am-api-endpoint strong')).color,
            badge: getComputedStyle(host.querySelector('.am-delta-badge--' + state)).color,
            count: getComputedStyle(host.querySelector('.am-delta-count--' + state)).color,
          };
        });
      })()`);
      for (const tone of tones) {
        for (const part of ['field', 'endpoint', 'badge', 'count']) assert.equal(tone[part], tone.expected, `${theme}/${mode}/${part}`);
        assert.equal(tone.background, tone.expectedBg, `${theme}/${mode}/background`);
      }
    }
  }
  assert.deepEqual(await evaluate('window.__csp'), []);
});

test('e2e table: print hides the controls and sort indicators', { skip: SKIP }, async () => {
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  const print = await evaluate(`(() => {
    const controls = document.querySelector('.am-table-controls');
    const sort = document.querySelector('.am-table-sort');
    return { controls: getComputedStyle(controls).display, indicator: getComputedStyle(sort, '::after').content };
  })()`);
  assert.equal(print.controls, 'none');
  assert.ok(print.indicator === 'none' || print.indicator === 'normal');
  await send('Emulation.setEmulatedMedia', { media: 'screen' });
  assert.deepEqual(await evaluate('window.__csp'), []);
});

test('e2e table: without JavaScript every row renders, no sort buttons appear, and the filter stays hidden', { skip: SKIP }, async () => {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: plain } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Page.enable', {}, plain);
  await cdp.send('Emulation.setScriptExecutionDisabled', { value: true }, plain);
  const loaded = cdp.once('Page.loadEventFired', plain);
  await cdp.send('Page.navigate', { url: pathToFileURL(file).href }, plain);
  await loaded;
  const result = await cdp.send('Runtime.evaluate', {
    expression: `JSON.stringify({
      rows: document.querySelectorAll('table[data-am-table]')[0].tBodies[0].rows.length,
      buttons: document.querySelectorAll('.am-table-sort').length,
      hidden: document.querySelector('.am-table-controls').hidden
    })`, returnByValue: true,
  }, plain);
  assert.deepEqual(JSON.parse(result.result.value), { rows: 3, buttons: 0, hidden: true });
  await cdp.send('Target.closeTarget', { targetId });
  assert.deepEqual(await evaluate('window.__csp'), []);
});

// A field name or type wraps only between its words (refund_|amount, Order|Status), never at whatever letter a column width falls on,
// on a 480px window and on a phone alike, and a phone needs no sideways scroll for it.
test('e2e api: field names and types wrap only between their words', { skip: SKIP }, async () => {
  // pieces: each run of text between <wbr> breaks, with the number of lines it takes; a piece split inside itself takes two.
  const pieces = () => evaluate(`[...document.querySelectorAll('#panel-J tbody code')].flatMap((code) => [...code.childNodes].filter((n) => n.nodeType === 3).map((n) => {
    const range = document.createRange();
    range.selectNodeContents(n);
    return [n.textContent, new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size];
  }))`);
  // The load waiter is registered before the reload: Page.reload answers before the new document loads.
  const reload = async () => {
    const loaded = cdp.once('Page.loadEventFired');
    await send('Page.reload', {});
    await loaded;
    await evaluate('new Promise((resolve) => requestAnimationFrame(() => resolve()))');
  };
  const reloadAt = async (width) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await reload();
  };
  try {
    await reloadAt(480);
    assert.deepEqual(await pieces(), [['id', 1], ['string', 1], ['status', 1], ['Order', 1], ['Status', 1], ['refund_', 1], ['amount', 1], ['number', 1]]);
    await reloadAt(390);
    assert.ok((await pieces()).every(([, lines]) => lines === 1));
    assert.equal(await evaluate(`(() => { const wrap = document.querySelector('#panel-J .am-table-wrap'); return wrap.scrollWidth - wrap.clientWidth; })()`), 0);
  } finally {
    await send('Emulation.clearDeviceMetricsOverride', {});
    await reload();
  }
});

// {table widths="1,3,1"}: the columns keep the author's 1:3:1 on a wide window, the table stops at 96px a column and scrolls on a
// narrow phone, and in print it fits the page again with the same proportions.
test('e2e table: author widths hold on a wide window, scroll on a phone and fit the page in print', { skip: SKIP }, async () => {
  const reloadAt = async (width) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    const loaded = cdp.once('Page.loadEventFired');
    await send('Page.reload', {});
    await loaded;
    await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))');
  };
  const state = () => evaluate(`(() => {
    const wrap = document.querySelector('#panel-K .am-table-wrap');
    const table = wrap.querySelector('table');
    const cols = [...table.tHead.rows[0].cells].map((cell) => cell.getBoundingClientRect().width);
    return { cols, table: table.getBoundingClientRect().width, wrap: wrap.clientWidth, scroll: wrap.scrollWidth - wrap.clientWidth };
  })()`);
  const shares = (cols) => {
    const total = cols.reduce((sum, width) => sum + width, 0);
    return cols.map((width) => Math.round((width / total) * 100));
  };
  try {
    await reloadAt(1400);
    const wide = await state();
    assert.deepEqual(shares(wide.cols), [20, 60, 20]);
    assert.ok(Math.abs(wide.table - wide.wrap) <= 1, 'the table fills its panel');
    assert.equal(wide.scroll, 0);

    await reloadAt(240);
    const phone = await state();
    assert.ok(phone.table >= 3 * 96 - 1, `the table keeps 96px a column, got ${phone.table}`);
    assert.ok(phone.scroll > 0, 'a window narrower than the columns scrolls sideways');
    assert.deepEqual(shares(phone.cols), [20, 60, 20]);

    await send('Emulation.setEmulatedMedia', { media: 'print' });
    const paper = await state();
    assert.equal(paper.scroll, 0, 'paper does not scroll');
    assert.deepEqual(shares(paper.cols), [20, 60, 20]);
  } finally {
    await send('Emulation.setEmulatedMedia', { media: 'screen' });
    await send('Emulation.clearDeviceMetricsOverride', {});
    const loaded = cdp.once('Page.loadEventFired');
    await send('Page.reload', {});
    await loaded;
  }
  assert.deepEqual(await evaluate('window.__csp'), []);
});

const SHORT_WORDS = (title) => `## ${title}
| Status | Notes | Due |
| --- | --- | --- |
| blocked | Wire the export endpoint to the queue and write the retry rules for failed jobs | 2026-12-20 |
| review | Short note | 2026-12-21 |
| done | Another note | 2026-12-22 |
{table widths="1,3,1"}
`;
const SHEET = `---\ntitle: Widths\nlang: en\n---\n${SHORT_WORDS('A One')}\n${SHORT_WORDS('B Two')}\n${SHORT_WORDS('C Three')}`;
const NARROW = `---\ntitle: Widths\nlang: en\n---\n## A Phone\n| Id | Description | Status |\n| --- | --- | --- |\n| 1 | A long description that needs most of the room in this table, more than the other two columns together | blocked |\n| 2 | Short | Medium |\n| 3 | Another | 2026-12-20 |\n{table widths="1,3,1"}\n`;

const openDraft = async (source, name, width) => {
  writeFileSync(join(tmp, `${name}.md`), source);
  const out = join(tmp, `${name}.html`);
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', join(tmp, `${name}.md`), '-o', out, '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: join(tmp, 'home') }, stdio: 'pipe',
  });
  await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  const loaded = cdp.once('Page.loadEventFired');
  await send('Page.navigate', { url: pathToFileURL(out).href });
  await loaded;
  await evaluate('new Promise((resolve) => setTimeout(resolve, 600))');
};
const backToMain = async () => {
  await send('Emulation.clearDeviceMetricsOverride', {});
  const loaded = cdp.once('Page.loadEventFired');
  await send('Page.navigate', { url: pathToFileURL(file).href });
  await loaded;
};
const BROKEN_WORDS = `const broken = (root) => [...root.querySelectorAll('th, td')].filter((cell) => {
  const text = cell.textContent.trim();
  if (!text || /\\s/.test(text)) return false;
  const range = document.createRange();
  range.selectNodeContents(cell);
  return range.getClientRects().length > 1;
}).map((cell) => cell.textContent.trim());`;

test('e2e table: widths never break a short word at a phone width and keep their shares', { skip: SKIP }, async () => {
  try {
    await openDraft(NARROW, 'narrow', 390);
    const phone = await evaluate(`(() => {
      ${BROKEN_WORDS}
      const wrap = document.querySelector('.am-table-wrap');
      const table = wrap.querySelector('table');
      return { cols: [...table.tHead.rows[0].cells].map((cell) => cell.getBoundingClientRect().width), table: table.getBoundingClientRect().width, scroll: wrap.scrollWidth - wrap.clientWidth, broken: broken(wrap) };
    })()`);
    console.log(`  390px: columns ${phone.cols.map(Math.round)}, table ${Math.round(phone.table)}, broken ${JSON.stringify(phone.broken)}`);
    assert.deepEqual(phone.broken, []);
    const total = phone.cols.reduce((sum, width) => sum + width, 0);
    assert.deepEqual(phone.cols.map((width) => Math.round((width / total) * 100)), [20, 60, 20]);
    assert.ok(Math.min(...phone.cols) >= 95.5, `the narrowest column keeps 96px, got ${Math.min(...phone.cols)}`);
    assert.ok(phone.table >= 479, `the table keeps its minimum width, got ${phone.table}`);
    assert.ok(phone.scroll > 0, 'the wrapper scrolls sideways');
  } finally {
    await backToMain();
  }
});

test('e2e table: a sheet gives each panel with widths its table minimum, with no broken word and no sideways scroll', { skip: SKIP }, async () => {
  try {
    await openDraft(SHEET, 'sheet', 1440);
    const panels = await evaluate(`(() => {
      ${BROKEN_WORDS}
      return [...document.querySelectorAll('.am-panel')].map((panel) => {
        const wrap = panel.querySelector('.am-table-wrap');
        const table = wrap.querySelector('table');
        const width = panel.getBoundingClientRect().width;
        return { id: panel.id, width, wrap: wrap.clientWidth, min: parseFloat(table.style.getPropertyValue('--am-table-min')), pad: width - wrap.clientWidth, scroll: wrap.scrollWidth - wrap.clientWidth, broken: broken(wrap) };
      });
    })()`);
    console.log(`  1440px: panels ${panels.map((panel) => `${Math.round(panel.width)}px (table room ${Math.round(panel.wrap)}, minimum ${panel.min})`).join(', ')}`);
    assert.equal(panels.length, 3);
    for (const panel of panels) {
      assert.equal(panel.min, 480, `${panel.id} minimum`);
      assert.ok(panel.width >= panel.min + panel.pad - 1, `${panel.id} is ${panel.width}px, the table minimum plus padding is ${panel.min + panel.pad}`);
      assert.equal(panel.scroll, 0, `${panel.id} does not scroll sideways`);
      assert.deepEqual(panel.broken, [], `${panel.id} breaks no word`);
    }
  } finally {
    await backToMain();
  }
});
