// Browser seam for the explorer template (#488), Document view: in print media, in a PNG export and on a page without JavaScript every level
// title, diagram, step and details section is visible; each level stacks its diagram above its list at every width.
// Needs Chrome, so it runs only with AM_E2E=1 like test/steps-export.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openPage } from '../src/chrome.js';
import { writePngSlices } from '../src/export.js';
import { renderDoc } from '../src/render.js';
import { findChrome } from '../src/video/export.js';

const CHROME = findChrome();
const SKIP = process.env.AM_E2E !== '1'
  ? 'set AM_E2E=1 to run the browser explorer tests'
  : !CHROME ? 'no Chrome found (set AM_CHROME)' : typeof WebSocket === 'undefined' ? 'needs Node 22 (built-in WebSocket)' : false;

const DRAFT = `---
template: explorer
title: Checkout service
lang: en
style: off
---
Every order goes through the checkout service.

## A Order path

The path of one order.

\`\`\`flow LR
(Shopper) -> Storefront -> *Checkout API
Checkout API -> Payments
Checkout API -> Fulfilment
group Core: Checkout API, Payments
\`\`\`

\`\`\`steps
Storefront: The shopper fills the cart.
Checkout API: Prices the order.
Payments: Authorizes the card.
Fulfilment: Ships the parcel.
\`\`\`

### Checkout API

\`\`\`kv
Timeout: 10 s for each call to Payments
\`\`\`

### Payments

Cards and wallets only.

## B Fulfilment

\`\`\`flow TB
Pick list -> Pick -> Pack
\`\`\`

\`\`\`steps
Pick list: The warehouse prints the items.
Pick: A picker collects them.
Pack: The packer boxes them.
\`\`\`

### Pack

Two people check every box.

## C Returns

\`\`\`flow TB
Return -> Inspect
\`\`\`

\`\`\`steps
Return: The shopper asks for a return.
Inspect: The warehouse checks the parcel.
\`\`\`

### Inspect

Damaged parcels go to the supplier.
`;

let tmp;
let file;
before(() => {
  if (SKIP) return;
  tmp = mkdtempSync(join(tmpdir(), 'am-explorer-'));
  file = join(tmp, 'page.html');
  writeFileSync(file, renderDoc(DRAFT, {}, {}).html);
});
after(() => { if (tmp) rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); });

// What a reader of print, a picture or a page without script gets: for each level, whether its title, diagram, every step and every
// details section is shown with a size.
const LOOK = `(() => {
  const shown = (el) => !!el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden' && el.getBoundingClientRect().height > 0;
  return [...document.querySelectorAll('[data-level]')].map((level) => ({
    id: level.dataset.level,
    title: shown(level.querySelector('h2')),
    diagram: shown(level.querySelector('.am-steps-diagram figure > svg')),
    steps: [...level.querySelectorAll('.am-steps-list > li')].map((li) => shown(li.querySelector('.am-steps-entry'))),
    details: [...level.querySelectorAll('.am-steps-details')].map((d) => shown(d) && d.textContent.trim().length > 0),
    badges: [...level.querySelectorAll('.am-step-badge')].filter((b) => getComputedStyle(b).display !== 'none').length,
  }));
})()`;

const EVERYTHING = [
  { id: 'A', title: true, diagram: true, steps: [true, true, true, true], details: [true, true], badges: 4 },
  { id: 'B', title: true, diagram: true, steps: [true, true, true], details: [true], badges: 3 },
  { id: 'C', title: true, diagram: true, steps: [true, true], details: [true], badges: 2 },
];

test('print: every level title, diagram, step and details section is shown, even after a step was selected', { skip: SKIP, timeout: 120000 }, async () => {
  const chrome = await openPage(pathToFileURL(file).href, { width: 1000, height: 900, media: 'print' });
  try {
    await chrome.evaluate("document.querySelector('.am-steps-entry[data-link=\"1\"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))");
    assert.deepEqual(await chrome.evaluate(LOOK), EVERYTHING);
  } finally {
    await chrome.close();
  }
});

test('PNG export: every level title, diagram, step and details section is in the picture', { skip: SKIP, timeout: 120000 }, async () => {
  const chrome = await openPage(pathToFileURL(file).href, { width: 1000, height: 900 });
  try {
    await chrome.evaluate("document.querySelector('.am-steps-entry[data-link=\"1\"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))");
    const written = await writePngSlices(chrome, file, join(tmp, 'png'));
    assert.ok(written.length >= 1);
    assert.deepEqual(await chrome.evaluate(LOOK), EVERYTHING);
  } finally {
    await chrome.close();
  }
});

test('no JavaScript: every level title, diagram, step and details section is shown, with the step numbers on the diagram', { skip: SKIP, timeout: 120000 }, async () => {
  const chrome = await openPage(pathToFileURL(file).href, { width: 1000, height: 900 });
  try {
    await chrome.page('Emulation.setScriptExecutionDisabled', { value: true });
    await chrome.evaluate('window.amOld = true');
    await chrome.page('Page.reload');
    const fresh = () => chrome.evaluate("window.amOld !== true && document.readyState === 'complete'").catch(() => false);
    for (const until = Date.now() + 10000; !(await fresh()); await new Promise((r) => setTimeout(r, 50))) {
      assert.ok(Date.now() < until, 'the page reloaded without JavaScript within 10 s');
    }
    assert.equal(await chrome.evaluate("document.querySelector('.am-steps').classList.contains('am-steps--live')"), false);
    assert.deepEqual(await chrome.evaluate(LOOK), EVERYTHING);
  } finally {
    await chrome.close();
  }
});

// A level is one column at every width: the diagram sits above its list, both start at the same edge, and nothing but the diagram's own
// scroll area is wider than the window.
const STACKED = `(() => [...document.querySelectorAll('[data-level]')].map((level) => {
  const diagram = level.querySelector('.am-steps-diagram').getBoundingClientRect();
  const list = level.querySelector('.am-steps-list').getBoundingClientRect();
  return { id: level.dataset.level, above: diagram.bottom <= list.top + 1, aligned: Math.abs(diagram.left - list.left) <= 2, page: document.documentElement.scrollWidth - innerWidth };
}))()`;

for (const width of [1440, 900, 390]) {
  test(`the diagram of each level is stacked above its steps at ${width}px`, { skip: SKIP, timeout: 120000 }, async () => {
    const chrome = await openPage(pathToFileURL(file).href, { width, height: 900 });
    try {
      const levels = await chrome.evaluate(STACKED);
      assert.deepEqual(levels.map((l) => l.id), ['A', 'B', 'C']);
      for (const level of levels) {
        assert.equal(level.above, true, `level ${level.id}: the diagram is above the list`);
        assert.equal(level.aligned, true, `level ${level.id}: the diagram and the list start at the same edge`);
        assert.ok(level.page <= 0, `the page does not scroll sideways at ${width}px (${level.page})`);
      }
    } finally {
      await chrome.close();
    }
  });
}

const KEYS_DRAFT = `---
template: explorer
lang: en
style: off
---
## A Order path

\`\`\`flow LR
Storefront -> Checkout API
\`\`\`

\`\`\`steps
Storefront: The shopper fills the cart.
Checkout API: Prices the order.
\`\`\`

### Checkout API

See [the pricing rules](#rules) first.

\`\`\`ask
Which cache do we use?
* Redis | keeps data after a restart
- Memcached | simpler, no disk
\`\`\`
`;

test('keys inside a step\'s details do not move the steps of the level', { skip: SKIP, timeout: 120000 }, async () => {
  const keysFile = join(tmp, 'keys.html');
  writeFileSync(keysFile, renderDoc(KEYS_DRAFT, {}, {}).html);
  const chrome = await openPage(pathToFileURL(keysFile).href, { width: 1000, height: 900 });
  const key = async (name, code) => {
    await chrome.page('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: name, code: name, windowsVirtualKeyCode: code });
    await chrome.page('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code });
  };
  const current = () => chrome.evaluate("document.querySelectorAll('.am-steps-entry.am-step-current').length");
  try {
    for (const target of ['.am-steps-details a', '.am-steps-details input']) {
      await chrome.evaluate(`document.querySelector(${JSON.stringify(target)}).focus()`);
      await key('ArrowRight', 39);
      assert.equal(await current(), 0, `${target}: an arrow key in the details selects no step`);
    }
    await chrome.evaluate("document.querySelector('.am-steps-entry').focus()");
    await key('ArrowRight', 39);
    assert.equal(await current(), 1, 'the same key on the list entry still moves the steps');
    await chrome.evaluate("document.querySelector('.am-steps-details a').focus()");
    await key('Escape', 27);
    assert.equal(await current(), 1, 'Esc in the details does not clear the step');
  } finally {
    await chrome.close();
  }
});
