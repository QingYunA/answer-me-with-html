// Browser seam for the explorer template (#488). Document view: in print media, in a PNG export and on a page without JavaScript every level
// title, diagram, step and details section is visible; each level stacks its diagram above its list at every width.
// Explorer view (the second half of the file): selecting, dimming, Play, the tabs, zoom and pan, the sidebar, the phone layout and RTL.
// Needs Chrome, so it runs only with AM_E2E=1 like test/steps-export.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
    steps: [...level.querySelectorAll('.am-steps-list > li[data-item]')].map((li) => shown(li.querySelector('.am-steps-entry'))),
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

// The page opens in the explorer view; these checks read the Document view.
const DOCUMENT_VIEW = "document.querySelector('[data-am=\"view\"]').click()";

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
      await chrome.evaluate(DOCUMENT_VIEW);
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
    await chrome.evaluate(DOCUMENT_VIEW);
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

// The explorer view: what the reader does with the page in a window.
const EXAMPLE = `---
template: explorer
title: Checkout service
subtitle: How an order goes from the cart to a parcel
lang: en
style: off
---
Every order in the web shop goes through the checkout service. Select a node to see what it does.

## A Order path

The path of one order, from the cart to the parcel.

\`\`\`flow LR
(Shopper) -> Storefront | web app -> *Checkout API | order rules
Checkout API <-> Payments | cards and wallets
Checkout API -> Fulfilment | pick, pack, ship
Checkout API --> [(Orders DB)]: write
group Edge: Shopper, Storefront
group Core: Checkout API, Payments, Orders DB
\`\`\`

\`\`\`steps
Storefront: The shopper fills the cart and presses Pay.
Checkout API: Checks the stock, prices the order, and asks for the payment.
Payments: Authorizes the card and returns a payment ID.
Fulfilment: Picks, packs, and ships the parcel.
\`\`\`

### Checkout API

\`\`\`kv
Input: cart, shipping address
Output: order ID, payment ID
Timeout: 10 s for each call to Payments
\`\`\`

## B Fulfilment

\`\`\`flow TB
Pick list -> Pick -> Pack -> Label -> Ship
Scanner <-> Pack: scan
Ship --> Pick list: next order
\`\`\`

\`\`\`steps
Pick list: The warehouse prints the items of one order.
Pick: A picker collects the items.
Pack: The packer checks the items and boxes them.
Label: The carrier label goes on the box.
Ship: The carrier collects the box.
\`\`\`
`;

const GROUPS = `---
template: explorer
lang: en
style: off
---
## A Parts

\`\`\`flow LR
One -> Two -> Three -> Four
group Back: One, Three
group Front: Two
\`\`\`

\`\`\`steps
One: First.
Two: Second.
Three: Third.
Four: Fourth.
\`\`\`
`;

const ENGLISH_SUB = 'a rather long subtitle that has to wrap over several lines of the node box';
const CHINESE_SUB = '这是一个相当长的副标题需要在节点框里换成好几行才能够完整放下';
const KOREAN_SUB = '이 부제목은 노드 상자 안에서 여러 줄로 나뉘어야 할 만큼 꽤 길게 쓴 문장입니다';
const THAI_SUB = 'หัวข้อย่อยนี้ยาวพอที่จะต้องขึ้นบรรทัดใหม่หลายครั้งภายในกล่องโหนดของแผนภาพ';
const MIXED_SUB = '网关 gateway handles all of the 外部 requests 并且 记录 每个 请求的 日志 信息 for the 审计 team';
const LABELS = `---
template: explorer
lang: en
style: off
---
## A Labels

\`\`\`flow LR
Alpha | ${ENGLISH_SUB} -> Beta | ${CHINESE_SUB}
Beta -> Gamma: first\\nsecond
Gamma -> Delta | ${KOREAN_SUB}
Delta -> Epsilon | ${THAI_SUB}
Epsilon -> Zeta | ${MIXED_SUB}
\`\`\`

\`\`\`steps
Alpha: First.
Beta: Second.
Gamma: Third.
Delta: Fourth.
Epsilon: Fifth.
Zeta: Sixth.
\`\`\`
`;

const DEEP = `---
template: explorer
lang: en
style: off
---
## A Overview

\`\`\`flow LR
Web -> Billing -> Mail
\`\`\`

\`\`\`steps
Web: The shop.
Billing: Charges the card.
Mail: Sends the receipt.
\`\`\`

## B Billing

\`\`\`flow LR
Invoice -> Ledger -> Tax
\`\`\`

\`\`\`steps
Invoice: Makes the invoice.
Ledger: Books it.
Tax: Adds the tax.
\`\`\`

## C Ledger

\`\`\`flow LR
Entry -> Post
\`\`\`

\`\`\`steps
Entry: Writes the entry.
Post: Posts it.
\`\`\`

## D Archive

\`\`\`flow LR
Old -> Older
\`\`\`

\`\`\`steps
Old: Not linked from anywhere.
Older: Even older.
\`\`\`
`;

const CHANGES = `---
template: explorer
lang: en
style: off
---
## A Changes

\`\`\`flow LR
A -> B
+ B -> C
- C -> D
\`\`\`

\`\`\`steps
A: First.
B: Second.
C: Third.
D: Fourth.
\`\`\`
`;

const IMAGE = fileURLToPath(new URL('../docs/images/text-vs-page.png', import.meta.url));
const LIGHTBOX = `---
template: explorer
lang: en
style: off
---
## A Overview

\`\`\`flow LR
Gateway -> Worker
\`\`\`

\`\`\`steps
Gateway: Takes the requests.
Worker: Does the work.
\`\`\`

### Gateway

![The gateway](${IMAGE})

## B Worker

![The worker](${IMAGE})

\`\`\`flow LR
Queue -> Job
\`\`\`

\`\`\`steps
Queue: Holds the work.
Job: Runs it.
\`\`\`
`;

let browser;
const pages = {};
const send = (method, params) => browser.page(method, params);
const ev = (expression) => browser.evaluate(expression);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (sel) => JSON.stringify(sel);

before(async () => {
  if (SKIP) return;
  const sources = { example: EXAMPLE, hebrew: EXAMPLE.replace('lang: en', 'lang: he'), groups: GROUPS, changes: CHANGES, labels: LABELS, labelsRtl: LABELS.replace('lang: en', 'lang: he'), deep: DEEP, deepHebrew: DEEP.replace('lang: en', 'lang: he'), lightbox: LIGHTBOX };
  for (const [name, source] of Object.entries(sources)) {
    pages[name] = join(tmp, `${name}.html`);
    writeFileSync(pages[name], renderDoc(source, {}, {}).html);
  }
  pages.commentsOpen = join(tmp, 'comments-open.html');
  writeFileSync(pages.commentsOpen, renderDoc(EXAMPLE, {}, {}, { commentsOpen: true }).html);
  pages.resizable = join(tmp, 'resizable.html');
  writeFileSync(pages.resizable, renderDoc(EXAMPLE, {}, {}, { resize: true, commentsOpen: true }).html);
  browser = await openPage('about:blank', { width: 1440, height: 900 });
});
after(async () => { await browser?.close(); });

async function load(name, { width = 1440, height = 900, reduced = true, hash = '' } = {}) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { media: '', features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  if (hash) {
    await send('Page.navigate', { url: 'about:blank' });
    await wait(100);
  }
  await ev('window.amOld = true');
  await send('Page.navigate', { url: pathToFileURL(pages[name]).href + hash });
  const ready = "window.amOld !== true && document.readyState === 'complete' && document.documentElement.classList.contains('am-ex')";
  for (const until = Date.now() + 10000; !(await ev(ready).catch(() => false)); await wait(50)) {
    assert.ok(Date.now() < until, 'the explorer page loaded within 10 s');
  }
  await wait(100);
}

const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, ...extra });
const center = (sel) => ev(`(() => { const r = document.querySelector(${q(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
async function click(sel, clicks = 1) {
  const p = await center(sel);
  await mouse('mouseMoved', p.x, p.y, { clickCount: 0 });
  for (let n = 1; n <= clicks; n++) {
    await mouse('mousePressed', p.x, p.y, { clickCount: n });
    await mouse('mouseReleased', p.x, p.y, { clickCount: n });
  }
}
async function key(name, code, text) {
  await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: name, code: name, windowsVirtualKeyCode: code, ...(text ? { text } : {}) });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code });
}
const ESC = () => key('Escape', 27);
const RIGHT = () => key('ArrowRight', 39);
const LEFT = () => key('ArrowLeft', 37);
const ENTER = () => key('Enter', 13, '\r');

const node = (name) => `.am-ex-current g.am-node[data-key=${q(name)}]`;
const SELECTED = "(() => document.querySelector('.am-ex-current g.am-node.am-ex-sel')?.dataset.key ?? null)()";
const NODES = `(() => Object.fromEntries([...document.querySelectorAll('.am-ex-current g.am-node[data-key]')].map((g) => [g.dataset.key, g.classList.contains('am-ex-sel') ? 'sel' : g.classList.contains('am-ex-dim') ? 'dim' : 'on'])))()`;
const EDGES = `(() => { const e = [...document.querySelectorAll('.am-ex-current g[data-from]')]; return { lit: e.filter((g) => g.classList.contains('am-ex-lit')).length, dim: e.filter((g) => g.classList.contains('am-ex-dim')).length, total: e.length }; })()`;
const SCALE = "parseFloat(document.querySelector('.am-ex-current .am-steps-diagram > figure').style.getPropertyValue('--ex-s'))";
const RELATED = "[...document.querySelectorAll('.am-ex-current .am-ex-rel')].map((b) => [b.dataset.key, b.dataset.dir, b.querySelector('.am-ex-rel-dir').textContent])";
const shown = (sel) => ev(`(() => { const el = document.querySelector(${q(sel)}); return !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0; })()`);
const text = (sel) => ev(`document.querySelector(${q(sel)})?.textContent.trim() ?? null`);

test('the page opens in the explorer view with a header, a tab for each level, Play and a trimmed toolbar', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const state = await ev(`(() => ({
    title: document.querySelector('.am-head h1').textContent,
    tabs: [...document.querySelectorAll('nav.am-ex-tabs > button')].map((b) => [b.textContent, b.getAttribute('aria-current')]),
    play: document.querySelector('.am-ex-play').textContent,
    toolbar: [...document.querySelectorAll('.am-toolbar > *')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.dataset.am ?? e.className.trim()),
    panels: [...document.querySelectorAll('.am-panel')].map((p) => getComputedStyle(p).display !== 'none'),
  }))()`);
  assert.equal(state.title, 'Checkout service');
  assert.deepEqual(state.tabs, [['AOrder path', 'page'], ['BFulfilment', null]]);
  assert.equal(state.play, 'Play');
  assert.deepEqual(state.panels, [true, false], 'only the current level is shown');
  for (const gone of ['reply', 'remark']) assert.ok(!state.toolbar.includes(gone), `${gone} stays in the Document view`);
  for (const kept of ['export', 'view']) assert.ok(state.toolbar.includes(kept), `${kept} is in the toolbar`);
  assert.equal(await text('[data-am="view"]'), 'Document view');
});

test('a click on a node selects it: it and its neighbours stay lit, the rest dims, the sidebar shows its details and related nodes', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  assert.deepEqual(await ev(NODES), { Shopper: 'on', Storefront: 'on', 'Checkout API': 'on', Payments: 'on', Fulfilment: 'on', 'Orders DB': 'on' });
  await click(node('Payments'));
  assert.equal(await ev(SELECTED), 'Payments');
  assert.deepEqual(await ev(NODES), { Shopper: 'dim', Storefront: 'dim', 'Checkout API': 'on', Payments: 'sel', Fulfilment: 'dim', 'Orders DB': 'dim' });
  assert.deepEqual(await ev(EDGES), { lit: 1, dim: 4, total: 5 });
  assert.match(await ev("document.querySelector('.am-ex-current g.am-ex-lit .am-edge').getAttribute('marker-end')"), /-lit\)$/, 'a lit edge has accent arrowheads');
  assert.equal(await text('.am-ex-current .am-ex-name'), '3Payments');
  assert.equal(await text('.am-ex-current .am-ex-sub'), 'cards and wallets');
  assert.equal(await text('.am-ex-current .am-ex-cur .am-steps-text'), 'Authorizes the card and returns a payment ID.');
  assert.deepEqual(await ev(RELATED), [['Checkout API', 'both', '↔ two-way']]);
  await click(node('Checkout API'));
  assert.deepEqual(await ev(NODES), { Shopper: 'dim', Storefront: 'on', 'Checkout API': 'sel', Payments: 'on', Fulfilment: 'on', 'Orders DB': 'on' });
  assert.deepEqual(await ev(EDGES), { lit: 4, dim: 1, total: 5 });
  assert.ok(await shown('.am-ex-current .am-ex-cur .am-steps-details'), 'the details of the step show');
  assert.deepEqual(await ev(RELATED), [['Storefront', 'in', '← incoming'], ['Payments', 'both', '↔ two-way'], ['Fulfilment', 'out', '→ outgoing'], ['Orders DB', 'out', '→ outgoing · write']]);
  assert.equal(await shown('.am-ex-current .am-steps-list > li:not(.am-ex-cur)'), false, 'the item list gives way to the node');
});

test('a node that is not a step shows its name and its related nodes, and any related node can be selected', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  await click(node('Orders DB'));
  assert.equal(await ev(SELECTED), 'Orders DB');
  assert.equal(await text('.am-ex-current .am-ex-name'), 'Orders DB');
  assert.equal(await shown('.am-ex-current .am-ex-sub'), false, 'no subtitle, no line');
  assert.deepEqual(await ev(RELATED), [['Checkout API', 'in', '← incoming · write']]);
  assert.equal(await ev("document.querySelectorAll('.am-steps-entry.am-step-current').length"), 0, 'no step is current');
  await click('.am-ex-current .am-ex-rel');
  assert.equal(await ev(SELECTED), 'Checkout API');
  assert.equal(await ev("document.querySelectorAll('.am-steps-entry.am-step-current').length"), 1, 'the steps block follows');
  await click(node('Storefront'));
  await click('.am-ex-current .am-ex-rel[data-dir="in"]');
  assert.equal(await ev(SELECTED), 'Shopper', 'a neighbour that is not a step can be selected');
});

test('Enter and Space on a focused node, a click on an entry of the item list, and the back control select and clear', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  await ev(`document.querySelector(${q(node('Fulfilment'))}).focus()`);
  await ENTER();
  assert.equal(await ev(SELECTED), 'Fulfilment');
  await ev(`document.querySelector(${q(node('Shopper'))}).focus()`);
  await key(' ', 32, ' ');
  assert.equal(await ev(SELECTED), 'Shopper', 'a node outside the steps takes the keys too');
  await click('.am-ex-current .am-ex-back');
  assert.equal(await ev(SELECTED), null, 'back to the list clears the selection');
  assert.ok(await shown('.am-ex-current .am-ex-list-head'));
  await click('.am-ex-current .am-steps-list > li[data-item="Payments"] .am-steps-entry');
  assert.equal(await ev(SELECTED), 'Payments');
});

test('a dimmed node returns to full strength while hovered or focused', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  await click(node('Payments'));
  const opacity = () => ev(`getComputedStyle(document.querySelector(${q(node('Fulfilment'))})).opacity`);
  assert.equal(await opacity(), '0.2');
  const p = await center(node('Fulfilment'));
  await mouse('mouseMoved', p.x, p.y, { clickCount: 0 });
  assert.equal(await opacity(), '1', 'hovered');
  await mouse('mouseMoved', 5, 5, { clickCount: 0 });
  assert.equal(await opacity(), '0.2');
  await ev(`document.querySelector(${q(node('Fulfilment'))}).focus()`);
  assert.equal(await opacity(), '1', 'focused');
});

test('the arrow keys and Previous and Next walk the steps in order; Esc clears the selection', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const order = [];
  for (let n = 0; n < 4; n++) {
    await RIGHT();
    order.push(await ev(SELECTED));
  }
  assert.deepEqual(order, ['Storefront', 'Checkout API', 'Payments', 'Fulfilment']);
  await LEFT();
  assert.equal(await ev(SELECTED), 'Payments');
  await click('.am-ex-current .am-steps-bar [data-steps="next"]');
  assert.equal(await ev(SELECTED), 'Fulfilment');
  await click('.am-ex-current .am-steps-bar [data-steps="prev"]');
  assert.equal(await ev(SELECTED), 'Payments');
  await ESC();
  assert.equal(await ev(SELECTED), null);
  const edges = await ev(EDGES);
  assert.equal(edges.dim + edges.lit, 0, 'nothing dims');
  assert.ok(await shown('.am-ex-current .am-ex-list-head'), 'the item list is back');
});

test('Previous and Next stay under the pointer from the overview through every step', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example', { height: 420 });
  const positions = () => Promise.all(['prev', 'next'].map((key) => center(`.am-ex-current .am-steps-bar [data-steps="${key}"]`)));
  const [prev, next] = await positions();
  assert.equal(prev.y, next.y);
  const walk = async ({ x, y }, names) => {
    for (const name of names) {
      await mouse('mousePressed', x, y);
      await mouse('mouseReleased', x, y);
      assert.equal(await ev(SELECTED), name);
      assert.deepEqual(await positions(), [prev, next], name);
    }
  };
  await walk(next, ['Storefront', 'Checkout API', 'Payments', 'Fulfilment']);
  await walk(prev, ['Payments', 'Checkout API', 'Storefront']);
});

test('Play selects each step in turn every 1.6 seconds, and a click or a key press stops it', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const seen = [];
  const started = Date.now();
  await click('.am-ex-play');
  assert.equal(await text('.am-ex-play'), 'Stop');
  let last = null;
  while (Date.now() - started < 5800) {
    const now = await ev(SELECTED);
    if (now !== last) seen.push([now, Date.now() - started]);
    last = now;
    await wait(40);
  }
  assert.deepEqual(seen.map((s) => s[0]).slice(0, 4), ['Storefront', 'Checkout API', 'Payments', 'Fulfilment']);
  for (let n = 1; n < 4; n++) {
    const gap = seen[n][1] - seen[n - 1][1];
    assert.ok(gap > 1400 && gap < 1900, `step ${n + 1} came ${gap} ms after the one before`);
  }
  assert.equal(await text('.am-ex-play'), 'Play', 'the button reads Play again at the end');

  await click('.am-ex-play');
  await wait(1900);
  assert.equal(await ev(SELECTED), 'Checkout API');
  await mouse('mousePressed', 300, 700);
  await mouse('mouseReleased', 300, 700);
  assert.equal(await text('.am-ex-play'), 'Play');
  await wait(2000);
  assert.equal(await ev(SELECTED), 'Checkout API', 'a click stopped it');

  await click('.am-ex-play');
  await wait(300);
  await ev('document.activeElement.blur()');
  await key('Shift', 16);
  assert.equal(await text('.am-ex-play'), 'Play');
  await wait(2000);
  assert.equal(await ev(SELECTED), 'Storefront', 'a key press stopped it');
});

test('a tab opens its level: its diagram and sidebar replace the other level\'s, and the intro belongs to the overview', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  assert.ok(await shown('.am-doc-lead'), 'the page intro shows on the overview');
  await click(node('Payments'));
  assert.equal(await shown('.am-doc-lead'), false, 'a selection hides it');
  await click('.am-ex-tabs button:nth-child(2)');
  assert.deepEqual(await ev("[...document.querySelectorAll('.am-ex-tabs button')].map((b) => b.getAttribute('aria-current'))"), [null, 'page']);
  assert.equal(await ev("document.querySelector('.am-ex-current').dataset.level"), 'B');
  assert.equal(await ev(SELECTED), null, 'the selection of the other level is gone');
  assert.equal(await shown('.am-doc-lead'), false, 'the intro is for the first level only');
  assert.deepEqual(await ev("[...document.querySelectorAll('.am-ex-current .am-steps-list > li[data-item]')].map((l) => l.dataset.item)"), ['Pick list', 'Pick', 'Pack', 'Label', 'Ship']);
  assert.ok(await shown('.am-ex-current .am-steps-diagram figure > svg'));
  assert.equal(await shown('section[data-level="A"] .am-steps-diagram'), false);
  assert.ok(await ev(`${SCALE} > 0`), 'the new diagram was fitted');
  await click(node('Pack'));
  assert.equal(await ev(SELECTED), 'Pack');
});

test('the item list has a heading for each group, in the order of each group\'s first step, and no heading repeats', { skip: SKIP, timeout: 120000 }, async () => {
  await load('groups');
  const rows = await ev(`(() => [...document.querySelectorAll('.am-steps-list > li')].map((li) => ({ item: li.querySelector('.am-steps-text')?.textContent ?? null, group: li.classList.contains('am-ex-group') ? li.textContent : null, top: li.getBoundingClientRect().top })).sort((a, b) => a.top - b.top).map((r) => r.group ? 'heading ' + r.group : r.item))()`);
  assert.deepEqual(rows, ['heading Back', 'First.', 'Third.', 'heading Front', 'Second.', 'Fourth.']);
});

test('the wheel, the buttons and Fit zoom between 0.2 and 6, a double-click on empty canvas fits, a drag pans', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const fitted = await ev(SCALE);
  const p = await center('.am-ex-current .am-steps-diagram');
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: -150 });
  assert.ok(await ev(`${SCALE} > ${fitted}`), 'the wheel zooms in');
  for (let n = 0; n < 30; n++) await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: -200 });
  assert.equal(await ev(SCALE), 6);
  for (let n = 0; n < 60; n++) await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: 200 });
  assert.equal(await ev(SCALE), 0.2);
  await click('.am-ex-current [data-ex="fit"]');
  assert.equal(await ev(SCALE), fitted, 'Fit shows the whole diagram again');
  for (let n = 0; n < 20; n++) await click('.am-ex-current [data-ex="in"]');
  assert.equal(await ev(SCALE), 6);
  assert.equal(await ev("document.querySelector('.am-ex-current [data-ex=\"in\"]').getAttribute('aria-disabled')"), 'true');
  for (let n = 0; n < 30; n++) await click('.am-ex-current [data-ex="out"]');
  assert.equal(await ev(SCALE), 0.2);
  await mouse('mousePressed', p.x, 150, { clickCount: 1 });
  await mouse('mouseReleased', p.x, 150, { clickCount: 1 });
  await mouse('mousePressed', p.x, 150, { clickCount: 2 });
  await mouse('mouseReleased', p.x, 150, { clickCount: 2 });
  assert.equal(await ev(SCALE), fitted, 'a double-click on an empty part fits');
  const left = () => ev("document.querySelector('.am-ex-current .am-steps-diagram > figure').getBoundingClientRect().left");
  const before = await left();
  await mouse('mousePressed', 300, 150);
  await mouse('mouseMoved', 340, 170, { buttons: 1 });
  await mouse('mouseMoved', 400, 190, { buttons: 1 });
  await mouse('mouseReleased', 400, 190);
  const after = await left();
  assert.ok(Math.abs(after - before - 100) < 2, `dragging pans the diagram (${before} -> ${after})`);
});

test('the fit never scales node text below about 11 CSS px: a larger diagram opens at that scale', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example', { width: 390, height: 800 });
  const px = await ev(`(() => parseFloat(getComputedStyle(document.querySelector('.am-ex-current .am-node-text')).fontSize) * ${SCALE})()`);
  assert.ok(px >= 10.9 && px < 12, `node text is ${px} px`);
});

test('the sidebar resizes by its edge, resets on a double-click and collapses', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const width = () => ev("document.querySelector('.am-doc-layout').getBoundingClientRect().width");
  const canvasRight = () => ev("document.querySelector('.am-ex-current .am-steps-diagram').getBoundingClientRect().right");
  const start = await width();
  const p = await center('.am-ex-resizer');
  await mouse('mousePressed', p.x, p.y);
  await mouse('mouseMoved', p.x - 60, p.y, { buttons: 1 });
  await mouse('mouseMoved', p.x - 120, p.y, { buttons: 1 });
  await mouse('mouseReleased', p.x - 120, p.y);
  assert.ok(Math.abs((await width()) - (start + 120)) < 3, 'dragging the edge left makes the sidebar wider');
  assert.ok(Math.abs((await canvasRight()) - (1440 - (await width()))) < 2, 'and the canvas narrower');
  await click('.am-ex-resizer', 2);
  assert.equal(await width(), start, 'a double-click resets the width');
  await click('.am-ex-current [data-ex="side"]');
  assert.equal(await width(), 0, 'the button collapses the sidebar');
  assert.equal(await ev("getComputedStyle(document.querySelector('.am-doc-layout')).visibility"), 'hidden');
  assert.equal(await ev("getComputedStyle(document.querySelector('.am-ex-current .am-steps-diagram')).visibility"), 'visible');
  assert.equal(await canvasRight(), 1440, 'the canvas takes the room');
  assert.equal(await ev("document.querySelector('.am-ex-current [data-ex=\"side\"]').getAttribute('aria-expanded')"), 'false');
  await click('.am-ex-current [data-ex="side"]');
  assert.equal(await width(), start, 'and the same button brings it back');
});

for (const width of [1440, 900, 390]) {
  test(`a selected node is inside the canvas, and nothing overflows or hides behind the header at ${width}px`, { skip: SKIP, timeout: 120000 }, async () => {
    await load('example', { width });
    const inside = (name) => ev(`(() => { const f = document.querySelector('.am-ex-current .am-steps-diagram').getBoundingClientRect(); const r = document.querySelector(${q(node(name))}).getBoundingClientRect();
      return r.left >= f.left - 1 && r.right <= f.right + 1 && r.top >= f.top - 1 && r.bottom <= f.bottom + 1; })()`);
    const pick = (name) => ev(`document.querySelector(${q(node(name))}).dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    for (const name of ['Storefront', 'Checkout API', 'Payments', 'Fulfilment', 'Orders DB', 'Shopper']) {
      await pick(name);
      assert.ok(await inside(name), `${name} is inside the canvas`);
    }
    for (let n = 0; n < 4; n++) await click('.am-ex-current [data-ex="in"]');
    await ev("document.querySelector('.am-ex-tabs button:nth-child(2)').click()");
    for (const name of ['Pick list', 'Ship', 'Pack', 'Scanner']) {
      await pick(name);
      assert.ok(await inside(name), `${name} is inside the canvas`);
    }
    const layout = await ev(`(() => {
      const box = (el) => el.getBoundingClientRect();
      const head = box(document.querySelector('.am-head'));
      const canvas = box(document.querySelector('.am-ex-current .am-steps-diagram'));
      const side = box(document.querySelector('.am-doc-layout'));
      const wide = [...document.querySelectorAll('.am-head *, .am-doc-layout *')].filter((el) => box(el).width > 0 && (box(el).right > innerWidth + 1 || box(el).left < -1)).map((el) => el.className.toString() || el.tagName);
      return { page: document.documentElement.scrollWidth - innerWidth, headClearsCanvas: head.bottom <= canvas.top + 1, headClearsSide: head.bottom <= side.top + 1, canvasBeforeSide: canvas.bottom <= side.top + 1, wide, tabs: getComputedStyle(document.querySelector('.am-ex-tabs')).overflowX, viewport: innerHeight, sideBottom: side.bottom };
    })()`);
    assert.ok(layout.page <= 0, `the page does not scroll sideways (${layout.page})`);
    assert.deepEqual(layout.wide, [], 'nothing leaves the window');
    assert.ok(layout.headClearsCanvas && layout.headClearsSide, 'the header covers neither the canvas nor the sidebar');
    assert.equal(layout.sideBottom, layout.viewport, 'the sidebar reaches the bottom of the window');
    if (width < 760) {
      assert.ok(layout.canvasBeforeSide, 'the canvas sits above the sidebar');
      assert.equal(layout.tabs, 'auto', 'the tabs scroll sideways');
    } else {
      assert.equal(layout.canvasBeforeSide, false, 'the sidebar sits beside the canvas');
    }
  });
}

test('Document view and Explorer view switch with a class and copy no element', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const census = "(() => ({ levels: document.querySelectorAll('[data-level]').length, diagrams: document.querySelectorAll('.am-steps-diagram svg').length, entries: document.querySelectorAll('.am-steps-entry').length, nodes: document.querySelectorAll('g.am-node').length, unique: new Set([...document.querySelectorAll('[id]')].map((e) => e.id)).size, ids: document.querySelectorAll('[id]').length }))()";
  const before = await ev(census);
  assert.equal(before.unique, before.ids, 'ids are unique');
  await click('[data-am="view"]');
  assert.equal(await ev("document.documentElement.classList.contains('am-ex')"), false);
  assert.equal(await text('[data-am="view"]'), 'Explorer view');
  assert.deepEqual(await ev("[...document.querySelectorAll('.am-panel')].map((p) => getComputedStyle(p).display !== 'none' && p.getBoundingClientRect().height > 0)"), [true, true], 'every level shows');
  assert.deepEqual(await ev(census), before);
  assert.ok(await shown('.am-toolbar [data-am="reply"]'), 'Reply is back');
  assert.ok(await shown('.am-toolbar [data-am="remark"]'), 'and Remark');
  await click('[data-am="view"]');
  assert.equal(await ev("document.documentElement.classList.contains('am-ex')"), true);
  assert.deepEqual(await ev(census), before);
  assert.equal(await text('[data-am="view"]'), 'Document view');
});

test('reader width controls belong to Document view and retain their width across views', { skip: SKIP, timeout: 120000 }, async () => {
  await load('resizable');
  const trigger = '.am-width-trigger';
  const handle = (side) => `.am-width-handle[data-side="${side}"]`;
  const width = () => ev("document.querySelector('main[data-am-resizable]').getBoundingClientRect().width");
  for (const sel of [trigger, handle('left'), handle('right')]) assert.equal(await shown(sel), false, `${sel} is hidden in Explorer view`);
  await click(node('Fulfilment'));
  await click('.am-ex-current .am-ex-open');
  assert.equal(await ev("document.querySelector('.am-ex-current')?.dataset.level"), 'B', 'drill-down still works');
  await resize(1280, 900);
  await click('[data-am="view"]');
  assert.ok(await shown('.am-comment'), 'Document view retains open comments');
  assert.ok(await shown(trigger), 'Document view shows the reader width button');
  await ev('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
  for (const side of ['left', 'right']) assert.ok(await shown(handle(side)), `${side} handle is visible`);
  const before = await width();
  await click(trigger);
  assert.ok(await shown('.am-width-panel'), 'the width menu opens');
  assert.equal(await ev("document.querySelector('.am-width-panel input[type=number]').valueAsNumber"), before, 'menu reflects actual document width after resizing the canvas');
  await click('.am-width-panel [data-width="full"]');
  const adjusted = await width();
  assert.ok(adjusted > before + 50, `the actual width grows: ${before} -> ${adjusted}`);
  await click('[data-am="view"]');
  for (const sel of [trigger, handle('left'), handle('right')]) assert.equal(await shown(sel), false, `${sel} is hidden again`);
  await click('[data-am="view"]');
  assert.ok(Math.abs(await width() - adjusted) < 2, 'Document view retains the adjusted width');
});

test('with comments_open on, Explorer view keeps the comment boxes hidden and Document view shows them open', { skip: SKIP, timeout: 120000 }, async () => {
  await load('commentsOpen');
  assert.equal(await shown('.am-ex-current .am-comment'), false, 'no comment box in Explorer view');
  await click('[data-am="view"]');
  assert.ok(await shown('.am-panel .am-comment'), 'Document view shows the open box');
  await click('[data-am="view"]');
  assert.equal(await shown('.am-ex-current .am-comment'), false, 'and Explorer view hides it again');
});

test('with reduced motion nothing transitions; without it the page does', { skip: SKIP, timeout: 120000 }, async () => {
  const moving = "[...document.querySelectorAll('.am-ex *')].filter((el) => getComputedStyle(el).transitionDuration.split(',').some((d) => parseFloat(d) > 0)).length";
  await load('example', { reduced: true });
  await click(node('Payments'));
  assert.equal(await ev(moving), 0, 'no element has a transition');
  assert.equal(await ev("document.querySelector('.am-ex-current .am-steps-diagram > figure').classList.contains('am-ex-glide')"), false, 'and the pan does not glide');
  await load('example', { reduced: false });
  assert.ok(await ev(moving) > 0, 'the dimming eases without the setting');
});

test('a right-to-left page puts the sidebar on the left', { skip: SKIP, timeout: 120000 }, async () => {
  await load('hebrew');
  assert.equal(await ev('document.documentElement.dir'), 'rtl');
  const sides = await ev("(() => { const s = document.querySelector('.am-doc-layout').getBoundingClientRect(); const c = document.querySelector('.am-ex-current .am-steps-diagram').getBoundingClientRect(); return { sideLeft: s.left, sideRight: s.right, canvasLeft: c.left, canvasRight: c.right }; })()");
  assert.equal(sides.sideLeft, 0);
  assert.equal(sides.canvasRight, 1440);
  assert.equal(sides.canvasLeft, sides.sideRight);
});

// The fix round of #493: what the review found.
test('in the Document view the wheel over a diagram scrolls the page and leaves the hidden canvas alone', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example', { height: 600 });
  await click('[data-am="view"]');
  await ev('window.scrollTo(0, 0)');
  const frame = 'section[data-level="A"] .am-steps-diagram';
  const view = () => ev(`(() => { const s = document.querySelector(${q(frame)} + ' > figure').style; return ['--ex-x', '--ex-y', '--ex-s'].map((k) => s.getPropertyValue(k)).join(' '); })()`);
  const before = await view();
  const p = await center(frame);
  assert.ok(p.y > 0 && p.y < 600, 'the diagram is in the window');
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: 300 });
  for (const until = Date.now() + 3000; (await ev('window.scrollY')) !== 300 && Date.now() < until; await wait(50));
  assert.equal(await ev('window.scrollY'), 300, 'the page scrolled by the wheel');
  assert.equal(await view(), before, 'and the canvas kept its pan and zoom');
  const inside = await ev(`(() => { const r = document.querySelector(${q(frame)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2 }; })()`);
  assert.ok(inside.y > 0 && inside.y < 600, 'the diagram is still in the window');
  await mouse('mousePressed', inside.x, inside.y);
  await mouse('mouseMoved', inside.x + 80, inside.y + 20, { buttons: 1 });
  await mouse('mouseReleased', inside.x + 80, inside.y + 20);
  assert.equal(await view(), before, 'a drag in the Document view does not pan the canvas either');
});

const GAP = `(() => { const h = document.querySelector('.am-head').getBoundingClientRect(); const c = document.querySelector('.am-ex-current .am-steps-diagram').getBoundingClientRect(); return { head: Math.round(h.bottom), canvas: Math.round(c.top) }; })()`;
const resize = async (width, height) => {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await wait(400);
};

test('the header never covers the top of the canvas after the window shrinks from 1440 to 390 px', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  await resize(390, 844);
  const gap = await ev(GAP);
  assert.ok(gap.canvas >= gap.head - 1, `canvas top ${gap.canvas} against header bottom ${gap.head}`);
});

test('the header never covers the top of the canvas when a phone turns 390x844, 844x390, 390x844', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example', { width: 390, height: 844 });
  for (const [width, height] of [[844, 390], [390, 844]]) {
    await resize(width, height);
    const gap = await ev(GAP);
    assert.ok(gap.canvas >= gap.head - 1, `${width}x${height}: canvas top ${gap.canvas} against header bottom ${gap.head}`);
  }
});

test('tabbing to a node outside the canvas pans it into view and does not scroll the frame', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example', { width: 390, height: 800 });
  const frame = '.am-ex-current .am-steps-diagram';
  const onNode = "document.activeElement?.closest?.('g.am-node')?.dataset.key ?? null";
  let reached = null;
  for (let n = 0; n < 60 && reached !== 'Orders DB'; n++) {
    await key('Tab', 9);
    reached = await ev(onNode);
    const scrolled = await ev(`(() => { const f = document.querySelector(${q(frame)}); return [f.scrollLeft, f.scrollTop]; })()`);
    assert.deepEqual(scrolled, [0, 0], `the frame did not scroll at ${reached}`);
  }
  assert.equal(reached, 'Orders DB', 'Tab reached the last node');
  assert.ok(await ev(`(() => { const f = document.querySelector(${q(frame)}).getBoundingClientRect(); const r = document.querySelector(${q(node('Orders DB'))}).getBoundingClientRect();
    return r.left >= f.left - 1 && r.right <= f.right + 1 && r.top >= f.top - 1 && r.bottom <= f.bottom + 1; })()`), 'the node is inside the canvas');
  assert.ok(await shown('.am-ex-current [data-ex="fit"]'));
  const corner = await ev(`(() => { const f = document.querySelector(${q(frame)}).getBoundingClientRect(); const b = document.querySelector('.am-ex-current .am-ex-zoom').getBoundingClientRect(); return b.right <= f.right + 1 && b.bottom <= f.bottom + 1 && b.left >= f.left; })()`);
  assert.ok(corner, 'the zoom buttons stay in the corner');
});

test('after Enter on a related node focus is on the selected node\'s heading, and after Back it is on the list entry', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const active = "(() => { const a = document.activeElement; return { tag: a.tagName, cls: a.className, text: a.textContent.trim().slice(0, 40) }; })()";
  await click(node('Orders DB'));
  await ev("document.querySelector('.am-ex-current .am-ex-rel').focus()");
  await ENTER();
  assert.equal(await ev(SELECTED), 'Checkout API');
  const heading = await ev(active);
  assert.match(heading.cls, /am-ex-name/);
  assert.match(heading.text, /Checkout API/);
  assert.equal(await ev('document.activeElement.tabIndex'), -1);

  await click(node('Payments'));
  await ev("document.querySelector('.am-ex-current .am-ex-back').focus()");
  await ENTER();
  assert.equal(await ev(SELECTED), null);
  assert.equal(await ev("document.activeElement.matches('li[data-item=\"Payments\"] .am-steps-entry')"), true, 'focus is on the entry of the step that was selected');

  await click(node('Orders DB'));
  await ev("document.querySelector('.am-ex-current .am-ex-back').focus()");
  await ENTER();
  assert.equal(await ev(SELECTED), null);
  assert.equal(await ev("document.activeElement.classList.contains('am-ex-list-head')"), true, 'a node that is not a step returns focus to the list heading');
});

test('a lit edge with a change marker keeps its arrowhead', { skip: SKIP, timeout: 120000 }, async () => {
  await load('changes');
  const heads = `(() => [...document.querySelectorAll('.am-ex-current g.am-ex-lit > .am-edge')].flatMap((p) => ['marker-start', 'marker-end'].map((a) => p.getAttribute(a)).filter(Boolean).map((v) => ({ v, found: !!document.getElementById(v.match(/#([^)]+)\\)/)[1]) }))))()`;
  for (const name of ['B', 'C']) {
    await click(node(name));
    const found = await ev(heads);
    assert.ok(found.length >= 2, `${name}: lit edges have arrowheads`);
    assert.deepEqual(found.filter((h) => !h.found), [], `${name}: every lit arrowhead exists`);
  }
  assert.ok((await ev(heads)).some((h) => /added|removed/.test(h.v)), 'one of them is a change marker');
});

test('the lit arrowheads belong to the explorer view: the Document view keeps the plain ones', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  await click(node('Checkout API'));
  const fills = `(() => [...document.querySelectorAll('.am-ex-current defs marker[id$="-lit"]')].map((m) => [getComputedStyle(m.querySelector('path')).fill, getComputedStyle(document.getElementById(m.id.replace(/-lit$/, '')).querySelector('path')).fill]))()`;
  const inExplorer = await ev(fills);
  assert.ok(inExplorer.length > 0 && inExplorer.every(([lit, plain]) => lit !== plain), 'the lit head is the accent in the explorer view');
  await click('[data-am="view"]');
  const inDocument = await ev(fills);
  assert.ok(inDocument.length > 0 && inDocument.every(([lit, plain]) => lit === plain), `the Document view shows the plain head: ${JSON.stringify(inDocument)}`);
});

const CAPTURE_EXPORT = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = document.documentElement;
  const btn = document.querySelector('[data-am="export"]');
  const heads = () => [...document.querySelectorAll('.am-ex-current defs marker[id$="-lit"]')].map((m) => [getComputedStyle(m.querySelector('path')).fill, getComputedStyle(document.getElementById(m.id.replace(/-lit$/, '')).querySelector('path')).fill]);
  let seen = null;
  const origSrc = Object.getOwnPropertyDescriptor(Image.prototype, 'src');
  Object.defineProperty(Image.prototype, 'src', {
    set(val) { if (!seen && typeof val === 'string' && val.startsWith('data:image/svg+xml')) seen = { ex: root.classList.contains('am-ex'), busy: btn.hasAttribute('aria-busy'), heads: heads(), svg: decodeURIComponent(val.split(',')[1]) }; origSrc.set.call(this, val); },
    get() { return origSrc.get.call(this); },
    configurable: true,
  });
  document.querySelector('[data-export="copy"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  for (let i = 0; i < 200 && !seen; i++) await sleep(50);
  Object.defineProperty(Image.prototype, 'src', origSrc);
  for (let i = 0; i < 200 && btn.hasAttribute('aria-busy'); i++) await sleep(50);
  await sleep(700);
  return { seen, exAfter: root.classList.contains('am-ex'), busyAfter: btn.hasAttribute('aria-busy'), selectedAfter: document.querySelectorAll('.am-ex-current g.am-node.am-ex-sel').length };
})()`;

test('Copy as image draws the Document view with no lit styling, then returns to the explorer view', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
  await click(node('Checkout API'));
  const r = await ev(CAPTURE_EXPORT);
  assert.ok(r.seen, 'the page was drawn to an SVG image');
  assert.equal(r.seen.ex, false, 'the explorer view was off while it was drawn');
  assert.equal(r.seen.busy, true, 'the export was running');
  assert.ok(r.seen.heads.length > 0 && r.seen.heads.every(([lit, plain]) => lit === plain), 'no lit arrowhead in the picture');
  assert.ok(!r.seen.svg.includes('am-ex-zoom') && !r.seen.svg.includes('am-ex-play'), 'no explorer controls in the picture');
  assert.equal(r.busyAfter, false);
  assert.equal(r.exAfter, true, 'the explorer view is back when the export is done');
  assert.equal(r.selectedAfter, 1, 'with the same node selected');
});

test('the live region says what was selected for a node that is not a step, says the selection was cleared, and stays quiet for a step', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const live = () => text('main.am-explorer > [aria-live="polite"]');
  await click(node('Orders DB'));
  assert.equal(await live(), 'Selected: Orders DB');
  await ESC();
  assert.equal(await live(), 'Selection cleared');
  await click(node('Payments'));
  assert.equal(await live(), '', 'the steps block announces a step itself');
  assert.match(await text('.am-ex-current .am-steps-bar [aria-live="polite"]'), /Step 3 of 4/);
  await click(node('Orders DB'));
  await click(node('Payments'));
  assert.equal(await live(), '', 'a stale message is cleared');
});

test('a press that ends outside the canvas leaves no stale pointer: moving back in with no button pans nothing, and a node click still selects', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  const frame = '.am-ex-current .am-steps-diagram';
  const view = () => ev(`(() => { const s = document.querySelector(${q(frame)} + ' > figure').style; return ['--ex-x', '--ex-y', '--ex-s'].map((k) => s.getPropertyValue(k)).join(' '); })()`);
  const before = await view();
  const top = await ev(`document.querySelector(${q(frame)}).getBoundingClientRect().top`);
  await mouse('mouseMoved', 400, top + 1, { clickCount: 0 });
  await mouse('mousePressed', 400, top + 1);
  await mouse('mouseMoved', 400, top - 1, { buttons: 1 });
  await mouse('mouseReleased', 400, top - 1);
  await mouse('mouseMoved', 700, top + 300, { clickCount: 0, button: 'none' });
  await mouse('mouseMoved', 720, top + 320, { clickCount: 0, button: 'none' });
  assert.equal(await view(), before, 'the view did not move');
  assert.equal(await ev("document.querySelector('.am-ex-current .am-steps-diagram').classList.contains('am-ex-panning')"), false);
  await click(node('Payments'));
  assert.equal(await ev(SELECTED), 'Payments', 'a click on a node selects');
});

test('the related row and its aria-label carry every line of an edge label', { skip: SKIP, timeout: 120000 }, async () => {
  await load('labels');
  assert.equal(await ev("document.querySelectorAll('.am-ex-current g[data-from=\"Beta\"] .am-edge-label text').length"), 2, 'the label is drawn on two lines');
  await click(node('Beta'));
  assert.deepEqual(await ev("[...document.querySelectorAll('.am-ex-current .am-ex-rel')].map((b) => [b.dataset.key, b.querySelector('.am-ex-rel-dir').textContent, b.getAttribute('aria-label')])"), [
    ['Alpha', '← incoming', 'Alpha, incoming'],
    ['Gamma', '→ outgoing · first second', 'Gamma, outgoing: first second'],
  ]);
});

const SUBTITLES = [['Alpha', ENGLISH_SUB], ['Beta', CHINESE_SUB], ['Delta', KOREAN_SUB], ['Epsilon', THAI_SUB], ['Zeta', MIXED_SUB]];

for (const [page, name] of [['labels', 'a left-to-right'], ['labelsRtl', 'a right-to-left']]) {
  test(`${name} page: a subtitle that wraps over several lines shows in the sidebar exactly as it was written`, { skip: SKIP, timeout: 120000 }, async () => {
    await load(page);
    for (const [key, expected] of SUBTITLES) {
      assert.ok(await ev(`document.querySelectorAll(${q(node(key))} + ' .am-node-sub').length`) > 1, `${key}: the subtitle wraps`);
      await click(node(key));
      assert.equal(await text('.am-ex-current .am-ex-sub'), expected, key);
    }
  });
}

test('opening a level adopts the step its steps block already holds', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  await ev("document.querySelector('[data-am=\"view\"]').click()");
  await ev("document.querySelector('section[data-level=\"B\"] .am-steps-list > li[data-item=\"Pack\"] .am-steps-entry').click()");
  await ev("document.querySelector('[data-am=\"view\"]').click()");
  await click('.am-ex-tabs button:nth-child(2)');
  assert.equal(await ev(SELECTED), 'Pack', 'the node is selected');
  assert.equal(await text('.am-ex-current .am-ex-name'), '3Pack', 'the sidebar shows it');
  assert.equal(await ev("document.querySelector('.am-ex-current .am-steps-list > li.am-ex-cur')?.dataset.item"), 'Pack');
  const stepped = () => ev("document.querySelector('.am-ex-current .am-steps-entry.am-step-current .am-steps-text')?.textContent.trim() ?? null");
  await RIGHT();
  assert.equal(await ev(SELECTED), 'Label');
  assert.equal(await text('.am-ex-current .am-ex-name'), '4Label');
  assert.equal(await stepped(), 'The carrier label goes on the box.');
  await ESC();
  assert.equal(await ev(SELECTED), null);
  assert.equal(await stepped(), null, 'the steps block is clear too');
  assert.ok(await shown('.am-ex-current .am-ex-list-head'));
});

const LEVEL = "document.querySelector('.am-ex-current')?.dataset.level";
const CRUMBS = "[...document.querySelectorAll('.am-ex-crumbs li > *')].map((c) => [c.tagName.toLowerCase(), c.textContent, c.getAttribute('aria-current')])";
const TABS = "[...document.querySelectorAll('.am-ex-tabs button')].map((b) => b.getAttribute('aria-current'))";
const HASH = 'decodeURIComponent(location.hash)';
const LIVE = "document.querySelector('main > [aria-live]').textContent";
const STACK = (name) => `(() => { const s = document.querySelector(${q(`g.am-node[data-key=${JSON.stringify(name)}] .am-node-stack`)}); return !!s && getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().height > 0; })()`;

test('a drill node has a second outline behind it in the explorer view only', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  assert.equal(await ev(STACK('Fulfilment')), true);
  assert.equal(await ev("document.querySelectorAll('.am-ex-current .am-node-stack').length"), 1, 'only the node that opens a level');
  assert.equal(await ev(STACK('Payments')), false);
  await ev("document.querySelector('[data-am=\"view\"]').click()");
  assert.equal(await ev(STACK('Fulfilment')), false, 'the Document view keeps plain nodes');
});

test('a double-click on a drill node opens its level; the tabs, the breadcrumb and the announcement follow', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  assert.deepEqual(await ev(CRUMBS), [['span', 'AOrder path', 'page']]);
  await click(node('Fulfilment'), 2);
  assert.equal(await ev(LEVEL), 'B');
  assert.deepEqual(await ev(TABS), [null, 'page']);
  assert.deepEqual(await ev(CRUMBS), [['button', 'AOrder path', null], ['span', 'BFulfilment', 'page']]);
  assert.equal(await ev(SELECTED), null);
  assert.equal(await ev(LIVE), 'Opened level B: Fulfilment');
  await click('.am-ex-current g.am-node[data-key="Pack"]', 2);
  assert.equal(await ev(LEVEL), 'B', 'a double-click on a node that opens nothing stays');
  const before = await ev(SCALE);
  await click('.am-ex-current .am-steps-diagram', 2);
  assert.ok(await ev(`${SCALE} > 0`) && before > 0, 'a double-click on the canvas background still fits');
});

test('Open in the sidebar opens the level of the selected drill node, with the keyboard too', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example');
  await click(node('Payments'));
  assert.equal(await shown('.am-ex-current .am-ex-open'), false, 'a node that opens nothing has no Open');
  await click(node('Fulfilment'));
  assert.equal(await shown('.am-ex-current .am-ex-open'), true);
  assert.equal(await text('.am-ex-current .am-ex-open'), 'Open');
  assert.equal(await ev("document.querySelector('.am-ex-current .am-ex-open').getAttribute('aria-label')"), 'Open Fulfilment');
  await click('.am-ex-current .am-ex-open');
  assert.equal(await ev(LEVEL), 'B');
  assert.deepEqual(await ev(TABS), [null, 'page']);
  assert.deepEqual(await ev(CRUMBS), [['button', 'AOrder path', null], ['span', 'BFulfilment', 'page']]);
  await load('example');
  await click(node('Fulfilment'));
  await ev("document.querySelector('.am-ex-current .am-ex-open').focus()");
  await ENTER();
  assert.equal(await ev(LEVEL), 'B', 'Enter opens it');
  await load('example');
  await click(node('Fulfilment'));
  await ev("document.querySelector('.am-ex-current .am-ex-open').focus()");
  await key(' ', 32, ' ');
  assert.equal(await ev(LEVEL), 'B', 'Space opens it');
});

test('the breadcrumb is the chain of parents, and each crumb opens its level, however the level was opened', { skip: SKIP, timeout: 120000 }, async () => {
  await load('deep');
  await click(node('Billing'), 2);
  await click(node('Ledger'), 2);
  assert.equal(await ev(LEVEL), 'C');
  assert.deepEqual(await ev(CRUMBS), [['button', 'AOverview', null], ['button', 'BBilling', null], ['span', 'CLedger', 'page']]);
  await click('.am-ex-crumbs li:nth-child(2) button');
  assert.equal(await ev(LEVEL), 'B');
  assert.deepEqual(await ev(TABS), [null, 'page', null, null]);
  assert.deepEqual(await ev(CRUMBS), [['button', 'AOverview', null], ['span', 'BBilling', 'page']]);
  await click('.am-ex-tabs button:nth-child(4)');
  assert.deepEqual(await ev(CRUMBS), [['button', 'AOverview', null], ['span', 'DArchive', 'page']], 'a level no node opens hangs under the overview');
  await click('.am-ex-tabs button:nth-child(3)');
  assert.deepEqual(await ev(CRUMBS), [['button', 'AOverview', null], ['button', 'BBilling', null], ['span', 'CLedger', 'page']], 'a tab opens it too');
  await ev("document.querySelector('.am-ex-crumbs li:nth-child(1) button').focus()");
  await ENTER();
  assert.equal(await ev(LEVEL), 'A', 'Enter on a crumb opens it');
  assert.deepEqual(await ev(CRUMBS), [['span', 'AOverview', 'page']]);
});

test('Esc clears the selection first, then opens the parent level, and does nothing at the overview', { skip: SKIP, timeout: 120000 }, async () => {
  await load('deep');
  await ESC();
  assert.equal(await ev(LEVEL), 'A', 'nothing selected at the overview: nothing happens');
  await click(node('Billing'), 2);
  await click(node('Ledger'), 2);
  await click(node('Entry'));
  assert.equal(await ev(SELECTED), 'Entry');
  await ESC();
  assert.equal(await ev(SELECTED), null, 'the first Esc clears the selection');
  assert.equal(await ev(LEVEL), 'C');
  await ESC();
  assert.equal(await ev(LEVEL), 'B', 'the second opens the parent');
  assert.deepEqual(await ev(CRUMBS), [['button', 'AOverview', null], ['span', 'BBilling', 'page']]);
  await click('.am-ex-current .am-steps-list > li[data-item="Tax"] .am-steps-entry');
  assert.equal(await ev(SELECTED), 'Tax');
  await ESC();
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['B', null], 'Esc with the focus in the item list clears the selection and stays');
  await ESC();
  await ESC();
  assert.equal(await ev(LEVEL), 'A');
});

test('the address holds the level and the node: opening a level pushes an entry, selecting a node replaces it, and Back and Forward restore without pushing', { skip: SKIP, timeout: 120000 }, async () => {
  await send('Page.resetNavigationHistory');
  await load('example');
  const length = () => ev('history.length');
  const first = await length();
  await click(node('Fulfilment'));
  assert.equal(await ev(HASH), '#A/Fulfilment');
  assert.equal(await length(), first, 'a selection replaces the entry');
  await click('.am-ex-current .am-ex-open');
  assert.equal(await ev(HASH), '#B');
  assert.equal(await length(), first + 1, 'opening a level pushes one');
  await click(node('Pick list'));
  assert.equal(await ev('location.hash'), '#B/Pick%20list', 'the node is encoded');
  assert.equal(await length(), first + 1);
  await ev('history.back()');
  await wait(200);
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['A', 'Fulfilment'], 'Back restores the level and the node');
  assert.equal(await length(), first + 1, 'and pushes nothing');
  assert.deepEqual(await ev(TABS), ['page', null]);
  assert.deepEqual(await ev(CRUMBS), [['span', 'AOrder path', 'page']]);
  await ev('history.forward()');
  await wait(200);
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['B', 'Pick list']);
  await ESC();
  assert.equal(await ev(HASH), '#B', 'clearing the selection writes the level');
  await ESC();
  assert.equal(await ev(HASH), '#A', 'Esc to the parent writes it');
  assert.equal(await length(), first + 2);
});

test('an address opens its level and selects its node; an unknown level or node opens the overview with nothing selected', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example', { hash: '#B/Pack' });
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['B', 'Pack']);
  assert.equal(await text('.am-ex-current .am-ex-name'), '3Pack');
  assert.deepEqual(await ev(CRUMBS), [['button', 'AOrder path', null], ['span', 'BFulfilment', 'page']]);
  assert.ok(await shown('.am-ex-current g.am-node.am-ex-sel'));
  await load('example', { hash: '#B/Pick%20list' });
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['B', 'Pick list']);
  await load('example', { hash: '#A/Fulfilment' });
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['A', 'Fulfilment']);
  await load('example', { hash: '#B' });
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['B', null]);
  for (const hash of ['#Z', '#B/Nope', '#B/%E0%A4%A', '#panel-B', '#']) {
    await load('example', { hash });
    assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['A', null], hash);
  }
  await load('example');
  await ev("location.hash = '#B/Pack'");
  await wait(200);
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['B', 'Pack'], 'an address typed into the page follows too');
  await ev("location.hash = '#nowhere'");
  await wait(200);
  assert.deepEqual([await ev(LEVEL), await ev(SELECTED)], ['A', null]);
});

test('in the Document view the page leaves the address alone, and its anchors work', { skip: SKIP, timeout: 120000 }, async () => {
  await load('deep');
  await click(node('Billing'), 2);
  assert.equal(await ev(HASH), '#B');
  await ev("document.querySelector('[data-am=\"view\"]').click()");
  assert.equal(await ev(HASH), '#B');
  await ev("document.querySelector('.am-toc a[href=\"#panel-C\"]').click()");
  await wait(300);
  assert.equal(await ev('location.hash'), '#panel-C', 'the outline link keeps its own address');
  assert.equal(await ev(LEVEL), 'B', 'the explorer state is not touched');
  assert.ok(await ev("document.getElementById('panel-C').getBoundingClientRect().top < innerHeight"), 'and the page scrolled to the level');
  await ev("location.hash = '#D'");
  await wait(200);
  assert.equal(await ev(LEVEL), 'B', 'an address change is not followed in the Document view');
  await ev("document.querySelector('[data-am=\"view\"]').click()");
  assert.equal(await ev(HASH), '#B', 'back in the explorer view the address says where the page is');
});

test('on a right-to-left page the breadcrumb mirrors with the header', { skip: SKIP, timeout: 120000 }, async () => {
  await load('deepHebrew');
  await click(node('Billing'), 2);
  await click(node('Ledger'), 2);
  const at = await ev("[...document.querySelectorAll('.am-ex-crumbs li')].map((li) => { const r = li.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; })");
  assert.equal(at.length, 3);
  assert.ok(at[0][0] > at[1][0] && at[1][0] > at[2][0], `the first crumb is on the right: ${JSON.stringify(at)}`);
  assert.equal(await ev("getComputedStyle(document.querySelector('.am-ex-crumbs li + li'), '::before').content"), '"\u203A"', 'the left-to-right separator, which the bidi algorithm mirrors on a right-to-left page');
  assert.equal(await ev(LIVE), 'נפתחה רמה C: Ledger');
});

test('with reduced motion opening a level runs no transition, and Tab reaches every crumb and Open', { skip: SKIP, timeout: 120000 }, async () => {
  await load('deep', { reduced: true });
  await click(node('Billing'), 2);
  await click(node('Ledger'), 2);
  const moving = "[...document.querySelectorAll('.am-ex *')].filter((el) => getComputedStyle(el).transitionDuration.split(',').some((d) => parseFloat(d) > 0)).length";
  assert.equal(await ev(moving), 0);
  const focused = "(() => { const el = document.activeElement; return [el.className, el.textContent]; })()";
  await ev("document.querySelector('.am-ex-play').focus()");
  await key('Tab', 9);
  assert.deepEqual(await ev(focused), ['am-ex-crumb', 'AOverview']);
  await key('Tab', 9);
  assert.deepEqual(await ev(focused), ['am-ex-crumb', 'BBilling']);
  await ev("document.querySelector('.am-ex-crumbs li:nth-child(1) button').click()");
  await click(node('Billing'));
  await ev("document.querySelector('.am-ex-current .am-ex-back').focus()");
  await key('Tab', 9);
  assert.deepEqual(await ev(focused), ['am-ex-open am-btn', 'Open']);
});

test('an open image lightbox or Export menu takes Esc for itself: the level and the selection stay', { skip: SKIP, timeout: 120000 }, async () => {
  await load('lightbox');
  const open = "!document.querySelector('.am-image-lightbox').hidden";
  const menuOpen = "document.getElementById('am-export').matches(':popover-open')";
  const showImage = async () => {
    await ev("document.querySelector('.am-ex-current img').scrollIntoView({ block: 'center' })");
    await click('.am-ex-current img');
    assert.equal(await ev(open), true, 'the image opens in the lightbox');
  };
  await click(node('Gateway'));
  await showImage();
  await ESC();
  assert.equal(await ev(open), false, 'Esc closes the lightbox');
  assert.equal(await ev(SELECTED), 'Gateway', 'and the node stays selected');
  await click('.am-ex-tabs button:nth-child(2)');
  await showImage();
  await ESC();
  assert.equal(await ev(open), false);
  assert.deepEqual([await ev(LEVEL), await ev('location.hash')], ['B', '#B'], 'level B stays open');
  await click('[data-am="export"]');
  assert.equal(await ev(menuOpen), true, 'the Export menu opens');
  await ESC();
  assert.equal(await ev(menuOpen), false, 'Esc closes the menu');
  assert.equal(await ev(LEVEL), 'B', 'and level B stays open');
  await ESC();
  assert.equal(await ev(LEVEL), 'A', 'the next Esc opens the parent level');
});

test('Back stops Play, also when the address it restores is on the same level', { skip: SKIP, timeout: 120000 }, async () => {
  await load('example', { hash: '#A' });
  await ev("location.hash = '#A/Payments'");
  for (const until = Date.now() + 3000; (await ev(SELECTED)) !== 'Payments' && Date.now() < until; await wait(50));
  assert.equal(await ev(SELECTED), 'Payments');
  await click('.am-ex-play');
  assert.equal(await text('.am-ex-play'), 'Stop', 'Play runs');
  await ev('history.back()');
  for (const until = Date.now() + 3000; (await ev('location.hash')) !== '#A' && Date.now() < until; await wait(50));
  await wait(2000);
  assert.equal(await ev('location.hash'), '#A', 'no step of Play replaces the address that Back restored');
  assert.equal(await ev(SELECTED), null);
  assert.equal(await text('.am-ex-play'), 'Play', 'Play stopped');
});
