// The explorer template (#488), Document view: every level of the draft as one page like a doc page. Parsing of levels and details,
// every error and warning with its draft line, the markup the explorer view builds on, and that sheet and doc pages keep reading ### as a heading.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderDoc, RenderError } from '../src/render.js';
import { DraftErrors, ParseError } from '../src/parse.js';
import { readPage } from '../src/page.js';
import { renderVideo } from '../src/video/render.js';
import { main } from '../src/cli.js';
import { readFileSync } from 'node:fs';
import { LANGUAGES } from '../src/languages/registry.js';

const HEAD = '---\ntemplate: explorer\ntitle: Checkout service\nsubtitle: How an order goes from the cart to a parcel\nlang: en\nstyle: off\n---\n';
const INTRO = 'Every order in the web shop goes through the checkout service.\n\n';
const LEVEL_A = `## A Order path

The path of one order, from the shopper to the warehouse.

\`\`\`flow LR
(Shopper) -> Storefront -> *Checkout API
Checkout API -> Payments
Checkout API -> Fulfilment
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

### Payments

Cards and wallets only.
`;
const LEVEL_B = `## B Fulfilment

\`\`\`flow TB
Pick list -> Pick -> Pack -> Label -> Ship
Scanner -> Pack: scan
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
const EXAMPLE = `${HEAD}${INTRO}${LEVEL_A}\n${LEVEL_B}`;
const lineOf = (text, snippet, nth = 1) => text.split('\n').flatMap((l, i) => (l.includes(snippet) ? [i + 1] : []))[nth - 1];

function errorsOf(text, ...rest) {
  try {
    renderDoc(text, ...rest);
  } catch (err) {
    return err instanceof DraftErrors ? err.errors : [err];
  }
  return [];
}
const warningsOf = (text) => renderDoc(text, {}, {}).stats.componentWarnings;

// The markup of one level, from its opening tag to the next level (or the end of the page).
const levelHtml = (html, id) => {
  const start = html.indexOf(`<section class="am-panel" id="panel-${id}" data-level="${id}"`);
  assert.notEqual(start, -1, `level ${id} is on the page`);
  const next = html.indexOf('<section class="am-panel"', start + 1);
  return html.slice(start, next === -1 ? undefined : next);
};
// The list entries of a level: { attrs, html } for each <li> of the numbered list.
const entriesOf = (level) => [...level.matchAll(/<li((?: data-[a-z]+="[^"]*")*)>([\s\S]*?)<\/li>/g)]
  .filter(([, , inner]) => inner.includes('am-steps-entry'))
  .map(([, attrs, html]) => ({ attrs, html, item: attrs.match(/data-item="([^"]*)"/)?.[1], step: attrs.match(/data-step="([^"]*)"/)?.[1], group: attrs.match(/data-group="([^"]*)"/)?.[1] }));

test('explorer: the template is accepted and every ## panel is a level, in draft order', () => {
  const { html, meta } = renderDoc(EXAMPLE, {}, {});
  assert.equal(meta.template, 'explorer');
  assert.ok(html.indexOf('data-level="A"') < html.indexOf('data-level="B"'));
  assert.match(levelHtml(html, 'A'), /<span class="am-panel-id">A<\/span><h2>Order path<\/h2>/);
  assert.match(levelHtml(html, 'B'), /<span class="am-panel-id">B<\/span><h2>Fulfilment<\/h2>/);
  assert.match(html, /<h1>Checkout service<\/h1>/);
  assert.match(html, /Every order in the web shop goes through the checkout service\./);
});

test('explorer: a level reads heading, its own text, its diagram, then the numbered steps', () => {
  const level = levelHtml(renderDoc(EXAMPLE, {}, {}).html, 'A');
  const text = level.indexOf('The path of one order');
  const diagram = level.indexOf('<svg');
  const list = level.indexOf('<ol class="am-steps-list');
  assert.ok(level.indexOf('<h2>') < text && text < diagram && diagram < list);
  assert.match(level, /<div class="am-level-text">[\s\S]*The path of one order[\s\S]*<\/div>/);
  assert.doesNotMatch(level.slice(0, diagram), /Cards and wallets only/);
});

test('explorer: the diagram is stacked above the list and its items carry the step numbers', () => {
  const level = levelHtml(renderDoc(EXAMPLE, {}, {}).html, 'A');
  assert.match(level, /<div class="am-steps-pair"><div class="am-steps-diagram">[\s\S]*<\/svg><\/figure><\/div><ol class="am-steps-list am-steps-list--explain"/);
  assert.match(level, /data-mode="explain"/);
  const linked = [...level.matchAll(/<g class="am-node[^"]*" data-key="([^"]*)"[^>]*>/g)].map(([tag, key]) => [key, tag.match(/data-link="(\d+)"/)?.[1]]).filter(([, link]) => link !== undefined);
  assert.deepEqual(linked, [['Storefront', '0'], ['Checkout API', '1'], ['Payments', '2'], ['Fulfilment', '3']]);
  assert.deepEqual([...level.matchAll(/<g class="am-step-badge"[^>]*><circle r="8"\/><text[^>]*>(\d+)<\/text>/g)].map((m) => m[1]), ['1', '2', '3', '4']);
});

test('explorer: each entry has its bold n. item lead, its explanation, and the item, step and group it belongs to', () => {
  const entries = entriesOf(levelHtml(renderDoc(EXAMPLE, {}, {}).html, 'A'));
  assert.deepEqual(entries.map(({ item, step, group }) => [item, step, group]), [
    ['Storefront', '1', 'Edge'],
    ['Checkout API', '2', 'Core'],
    ['Payments', '3', 'Core'],
    ['Fulfilment', '4', undefined],
  ]);
  assert.match(entries[1].html, /<strong class="am-steps-lead">2\. <span class="am-steps-item">Checkout API<\/span><\/strong> <span class="am-steps-text">Checks the stock, prices the order, and asks for the payment\.<\/span>/);
});

test('explorer: the details of an item sit in their own element inside its entry, with any component', () => {
  const entries = entriesOf(levelHtml(renderDoc(EXAMPLE, {}, {}).html, 'A'));
  const [storefront, api, payments] = entries;
  assert.doesNotMatch(storefront.html, /am-steps-details/);
  assert.match(api.html, /<div class="am-steps-details">[\s\S]*Timeout[\s\S]*10 s for each call to Payments[\s\S]*<\/div>/);
  assert.match(payments.html, /<div class="am-steps-details">[\s\S]*Cards and wallets only\.[\s\S]*<\/div>/);
  assert.doesNotMatch(api.html, /Cards and wallets only/);
  assert.doesNotMatch(levelHtml(renderDoc(EXAMPLE, {}, {}).html, 'A').replace(/<ol[\s\S]*<\/ol>/, ''), /Timeout/);
});

test('explorer: a flow inside the details is part of the details, not the diagram of the level', () => {
  const text = `${HEAD}${LEVEL_A.replace('### Payments\n\nCards and wallets only.', '### Payments\n\n```flow LR\nCard -> Bank\n```')}`;
  const level = levelHtml(renderDoc(text, {}, {}).html, 'A');
  const entries = entriesOf(level);
  assert.match(entries[2].html, /am-steps-details[\s\S]*<svg/);
  assert.equal(level.match(/<div class="am-steps-diagram">/g).length, 1);
  assert.deepEqual([...level.matchAll(/<g class="am-step-badge"/g)].length, 4);
});

test('explorer: a level whose own flow is missing and whose only flow sits in a ### section has no diagram', () => {
  const text = `${HEAD}## A One\n\n\`\`\`steps\nX: x\n\`\`\`\n\n### X\n\n\`\`\`flow\nX -> Y\n\`\`\`\n`;
  const errors = errorsOf(text);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, lineOf(text, '### X'));
  assert.match(errors[0].message, /### X/);
  assert.match(errors[0].message, /flow/);
});

test('explorer: three or more levels get the outline rail, and outline: sets its side', () => {
  const three = `${EXAMPLE}\n${LEVEL_B.replace('B Fulfilment', 'C Shipping').replace(/Pick list/g, 'List').replace(/Pick\b/g, 'Take')}`;
  const right = renderDoc(three, {}, {}).html;
  assert.match(right, /<nav class="am-toc"[^>]*data-side="end"/);
  assert.match(right, /am-doc-layout--rail-end/);
  assert.match(renderDoc(three.replace('template: explorer', 'template: explorer\noutline: left'), {}, {}).html, /data-side="start"/);
  assert.doesNotMatch(renderDoc(EXAMPLE, {}, {}).html, /class="am-toc"/);
});

test('explorer: the page keeps the header, Reply, Remark and Export of a doc page', () => {
  const { html } = renderDoc(EXAMPLE, {}, {});
  for (const part of ['data-am="reply"', 'data-am="remark"', 'data-am="export"', 'class="am-head"', 'id="panel-A"', 'id="panel-B"']) assert.ok(html.includes(part), part);
});

test('explorer: a page patched or rebuilt from its HTML keeps the template', () => {
  assert.equal(readPage(renderDoc(EXAMPLE, {}, {}).html).template, 'explorer');
  assert.equal(readPage(renderDoc(EXAMPLE.replace('template: explorer', 'template: doc'), {}, {}).html).template, 'doc');
});

test('explorer: the steps of a level are always an explanation list, even with a code block in the level', () => {
  const text = `${HEAD}## A One\n\n\`\`\`js\nconst a = 1;\n\`\`\`\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX: first\nY: second\n\`\`\`\n`;
  const level = levelHtml(renderDoc(text, {}, {}).html, 'A');
  assert.match(level, /data-mode="explain"/);
  assert.match(level, /const a = 1;|am-codeblock|am-code/);
  assert.equal(entriesOf(level).length, 2);
});

test('### is an ordinary heading on sheet and doc pages', () => {
  for (const template of ['sheet', 'doc']) {
    const text = `---\ntemplate: ${template}\nlang: en\nstyle: off\n---\n## A One\n\n### Small heading\n\nText.\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX: first\nY: second\n\`\`\`\n`;
    const { html } = renderDoc(text, {}, {});
    assert.match(html, /<h3[^>]*>Small heading<\/h3>/);
    assert.doesNotMatch(html, /am-steps-details|data-level/);
  }
});

test('error: a level without a flow, or with a second flow outside its ### sections', () => {
  const none = `${HEAD}## A One\n\n\`\`\`steps\nX: x\n\`\`\`\n`;
  const [noFlow] = errorsOf(none);
  assert.ok(noFlow instanceof RenderError);
  assert.equal(noFlow.line, lineOf(none, '## A One'));
  assert.match(noFlow.message, /A One|level A/);
  assert.match(noFlow.message, /flow/);

  const two = `${HEAD}## A One\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`flow\nP -> Q\n\`\`\`\n\n\`\`\`steps\nX: x\n\`\`\`\n`;
  const errors = errorsOf(two);
  assert.deepEqual(errors.map((e) => e.line), [lineOf(two, '```flow', 2)]);
  assert.match(errors[0].message, /second flow|one flow/);
});

test('error: a level without a steps block, or with a second one', () => {
  const none = `${HEAD}## A One\n\n\`\`\`flow\nX -> Y\n\`\`\`\n`;
  const [noSteps] = errorsOf(none);
  assert.equal(noSteps.line, lineOf(none, '## A One'));
  assert.match(noSteps.message, /steps/);

  const two = `${HEAD}## A One\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX: x\n\`\`\`\n\n\`\`\`steps\nY: y\n\`\`\`\n`;
  const errors = errorsOf(two);
  assert.deepEqual(errors.map((e) => e.line), [lineOf(two, '```steps', 2)]);
});

test('error: a ### section that names no step, and a second section for the same item', () => {
  const base = `${HEAD}## A One\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX: x\nY: y\n\`\`\`\n`;
  const unknown = `${base}\n### Z\n\nNothing.\n`;
  const [err] = errorsOf(unknown);
  assert.equal(err.line, lineOf(unknown, '### Z'));
  assert.match(err.message, /### Z/);
  assert.match(err.message, /step/);

  const twice = `${base}\n### X\n\nOne.\n\n### Y\n\nTwo.\n\n### X\n\nAgain.\n`;
  const errors = errorsOf(twice);
  assert.deepEqual(errors.map((e) => e.line), [lineOf(twice, '### X', 2)]);
  assert.match(errors[0].message, /### X/);
});

test('error: two levels with the same title', () => {
  const text = `${HEAD}${LEVEL_A}\n${LEVEL_B.replace('B Fulfilment', 'B Order path')}`;
  const errors = errorsOf(text);
  assert.deepEqual(errors.map((e) => e.line), [lineOf(text, '## B Order path')]);
  assert.match(errors[0].message, /Order path/);
  assert.match(errors[0].message, new RegExp(`L${lineOf(text, '## A Order path')}`));
});

test('error: a step with line numbers is reported as an item with no line numbers', () => {
  const text = `${HEAD}## A One\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX 3-4: x\nY: y\n\`\`\`\n`;
  const [err] = errorsOf(text);
  assert.equal(err.line, lineOf(text, 'X 3-4'));
  assert.match(err.message, /no line numbers/);
});

test('error: the steps errors of other pages still apply, and one run finds every error of the draft', () => {
  const text = `${HEAD}## A One\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX: x\nNope: y\n\`\`\`\n\n## B Two\n\n\`\`\`steps\nQ: q\n\`\`\`\n`;
  const errors = errorsOf(text);
  assert.deepEqual(errors.map((e) => e.line), [lineOf(text, 'Nope: y'), lineOf(text, '## B Two')]);
  assert.match(errors[0].message, /not an item of the diagram/);
});

test('error: an explorer draft given to am video names the template line', async () => {
  await assert.rejects(renderVideo(`${HEAD}## A One\n\n> Narration.\n`), (e) => e instanceof ParseError && e.line === 2 && /explorer/.test(e.message) && /am render/.test(e.message));
});

test('warning: cols, span, rows and bare have no effect in an explorer draft', () => {
  const text = EXAMPLE
    .replace('template: explorer', 'template: explorer\ncols: 2')
    .replace('## A Order path', '## A Order path {span=2 rows=2}')
    .replace('## B Fulfilment', '## B Fulfilment {bare}');
  const notes = warningsOf(text);
  const byLine = Object.fromEntries(notes.map((w) => [w.line, w.message]));
  assert.match(byLine[lineOf(text, 'cols: 2')], /cols/);
  const heading = lineOf(text, '## A Order path');
  assert.deepEqual(notes.filter((w) => w.line === heading).map((w) => w.message.match(/span|rows/)[0]).sort(), ['rows', 'span']);
  assert.match(byLine[lineOf(text, '## B Fulfilment')], /bare/);
  assert.ok(notes.every((w) => /no effect/.test(w.message)));
  assert.deepEqual(warningsOf(EXAMPLE), []);
});

test('sheet and doc pages with the same attributes raise no explorer warning', () => {
  const text = '---\ncols: 2\nlang: en\nstyle: off\n---\n## A One {span=2 bare}\n\nText.\n';
  assert.deepEqual(warningsOf(text), []);
});

test('error: a flow and steps under a ### line are named, with where to put them', () => {
  const text = `${HEAD}## A One\n\nIntro.\n\n### Details\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX: x\nY: y\n\`\`\`\n`;
  const errors = errorsOf(text);
  assert.ok(errors.length >= 1);
  const message = errors.map((e) => e.message).join('\n');
  assert.match(message, /### Details/);
  assert.match(message, /before its first ### line/);
  assert.doesNotMatch(message, /needs a flow|needs a steps block|ask option/);
  assert.equal(errors[0].line, lineOf(text, '### Details'));
});

test('error: a doc draft with ### subheadings rendered as an explorer page does not mention ask options', () => {
  const text = '---\ntemplate: doc\nlang: en\nstyle: off\n---\n## A One\n\n### Part\n\n```flow\nX -> Y\n```\n\n```steps\nX: x\nY: y\n```\n';
  const message = errorsOf(text, { template: 'explorer' }).map((e) => e.message).join('\n');
  assert.match(message, /### Part/);
  assert.doesNotMatch(message, /ask option/);
});

test('error: a steps block inside details is an explorer error at its own line', () => {
  const base = `${HEAD}## A One\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX: x\nY: y\n\`\`\`\n\n### X\n\n\`\`\`steps\nY: again\n\`\`\`\n`;
  const errors = errorsOf(base);
  assert.deepEqual(errors.map((e) => e.line), [lineOf(base, '```steps', 2)]);
  assert.match(errors[0].message, /### X/);
  assert.doesNotMatch(errors[0].message, /ask option/);
});

test('error: a flow error in a level is reported once', () => {
  const text = `${HEAD}## A One\n\n\`\`\`flow\n\`\`\`\n\n\`\`\`steps\nX: x\n\`\`\`\n`;
  const errors = errorsOf(text);
  assert.equal(errors.filter((e) => /flow/.test(e.message)).length, 1);
  assert.equal(errors.length, 1);
});

test('a ### line inside an indented code fence is text, not the start of details', () => {
  const text = `${HEAD}## A One\n\nExample:\n\n   \`\`\`md\n### Not a section\n   \`\`\`\n\n\`\`\`flow\nX -> Y\n\`\`\`\n\n\`\`\`steps\nX: x\nY: y\n\`\`\`\n`;
  assert.deepEqual(errorsOf(text), []);
  const level = levelHtml(renderDoc(text, {}, {}).html, 'A');
  assert.match(level.slice(0, level.indexOf('<svg')), /Not a section/);
  assert.doesNotMatch(level, /class="am-steps-details"/);
});

test('a level heading keeps {meta="..."} as a doc page does, and span, rows and bare stay ignored', () => {
  const text = EXAMPLE.replace('## A Order path', '## A Order path {meta="v1" bare span=2}');
  const level = levelHtml(renderDoc(text, {}, {}).html, 'A');
  assert.match(level, /<span class="am-panel-meta">v1<\/span>/);
  assert.match(level, /<h2>Order path<\/h2>/);
  assert.doesNotMatch(level, /am-panel--bare|am-span-wide/);
});

test('error: an explorer draft with no ## level', () => {
  const text = `${HEAD}Just an intro.\n`;
  const errors = errorsOf(text);
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /at least one ## level/);
  assert.equal(errors[0].line, lineOf(text, 'template: explorer'));
});

test('am help explorer prints the rules and an example that renders', async () => {
  const out = [];
  const code = await main(['help', 'explorer'], { stdout: { write: (s) => out.push(s) }, stderr: { write: () => {} }, env: { AM_NO_OPEN: '1' }, cwd: '.' });
  const text = out.join('');
  assert.equal(code, 0);
  for (const part of ['template: explorer', '##', '###', 'flow', 'steps']) assert.ok(text.includes(part), part);
  const example = text.match(/````md\n([\s\S]*?)\n````/)?.[1];
  assert.ok(example, 'the help shows an example draft in a ````md block');
  assert.deepEqual(errorsOf(example), []);
  assert.match(text, /A node whose name equals the title of another level opens that level/);
  assert.match(text, /page\.html#B\/Pack/);
  assert.match(renderDoc(example, {}, {}).html, /data-key="Fulfilment"[^>]*data-drill="B"/);
});

const readCss = (name) => readFileSync(new URL(`../src/themes/${name}`, import.meta.url), 'utf8');
const SMALL = '---\ntemplate: explorer\nlang: en\nstyle: off\n---\n## A One\n\n```flow\nX -> Y | note\nY <-> Z\n```\n\n```steps\nX: first\nY: second\n```\n';

test('explorer view: the script, its labels and the extra markup are in explorer pages only', () => {
  const html = renderDoc(SMALL, {}, {}).html;
  for (const part of ['am-ex-play', 'am-ex-tabs', 'am-ex-resizer', 'data-ex="', 'data-from="X" data-to="Y"', 'data-from="Y" data-to="Z"']) assert.ok(html.includes(part), part);
  const labels = JSON.parse(/<main class="am-doc am-explorer"[^>]* data-ex="([^"]*)"/.exec(html)[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
  assert.equal(labels.play, 'Play');
  assert.equal(typeof labels.levels, 'string');
  const sheet = renderDoc('---\ntemplate: sheet\nlang: en\nstyle: off\n---\n## A\n\n```flow\nX -> Y\n```\n', {}, {}).html;
  const doc = renderDoc(SMALL.replace('template: explorer', 'template: doc'), {}, {}).html;
  for (const [name, page] of [['sheet', sheet], ['doc', doc]]) {
    for (const part of ['am-ex-', 'data-ex=', 'data-from=']) assert.ok(!page.includes(part), `${name} page has ${part}`);
  }
});

test('explorer view: every language has a non-empty label for each control, and the selection label takes the name', () => {
  for (const entry of LANGUAGES) {
    for (const [key, value] of Object.entries(entry.ui.explorer)) assert.ok(typeof value === 'string' && value.length > 0, `${entry.id}: ${key}`);
    assert.ok(entry.ui.explorer.selected.includes('{name}'), `${entry.id}: selected`);
  }
});

test('explorer view: its styles use only color, font and size tokens the page already has', () => {
  const used = (css) => new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]).filter((t) => !t.startsWith('--ex-')));
  const known = new Set([...used(readCss('base.css')), ...used(readCss('steps.css'))]);
  const unknown = [...used(readCss('explorer.css'))].filter((t) => !known.has(t));
  assert.deepEqual(unknown, []);
});

const nodeTag = (html, name) => html.match(new RegExp(`<g class="am-node[^"]*" data-key="${name}"[^>]*>`))?.[0];
const parentsOf = (text) => Object.fromEntries([...renderDoc(text, {}, {}).html.matchAll(/<section class="am-panel" id="panel-(\w)" data-level="\w"( data-parent="(\w)")?>/g)].map((m) => [m[1], m[3] ?? null]));
const levelDraft = (id, title, nodes) => `## ${id} ${title}\n\n\`\`\`flow\n${nodes.join(' -> ')}\n\`\`\`\n\n\`\`\`steps\n${nodes[0]}: first\n\`\`\`\n`;

test('explorer: a node named like another level opens it, a node never opens its own level, and a sheet page marks nothing', () => {
  const { html } = renderDoc(EXAMPLE, {}, {});
  const a = levelHtml(html, 'A');
  assert.match(nodeTag(a, 'Fulfilment'), / data-drill="B"/);
  assert.equal(a.match(/data-drill=/g).length, 1);
  assert.match(a, /<g class="am-node am-node--rect" data-key="Fulfilment"[^>]*><rect class="am-node-stack"/);
  assert.doesNotMatch(levelHtml(html, 'B'), /data-drill=|am-node-stack/);
  const own = renderDoc(EXAMPLE.replace('Ship --> Pick list: next order', 'Ship --> Fulfilment'), {}, {}).html;
  assert.doesNotMatch(levelHtml(own, 'B'), /data-drill=/);
  const sheet = renderDoc(EXAMPLE.replace('template: explorer', 'template: sheet'), {}, {}).html;
  assert.doesNotMatch(sheet, /data-drill=|am-node-stack/);
});

test('explorer: a level is opened from the level the walk over the drill links reaches it from first; a cycle and an unlinked level keep the tree', () => {
  const draft = [
    HEAD,
    levelDraft('A', 'Overview', ['Start', 'Billing', 'Shipping']),
    levelDraft('B', 'Billing', ['Invoice', 'Ledger']),
    levelDraft('C', 'Shipping', ['Parcel', 'Ledger', 'Billing']),
    levelDraft('D', 'Ledger', ['Entry', 'Billing', 'Overview']),
    levelDraft('E', 'Elsewhere', ['Nothing']),
  ].join('\n');
  assert.deepEqual(parentsOf(draft), { A: null, B: 'A', C: 'A', D: 'B', E: 'A' });
  const loop = [HEAD, levelDraft('A', 'One', ['Go', 'Two']), levelDraft('B', 'Two', ['Back', 'One'])].join('\n');
  assert.deepEqual(parentsOf(loop), { A: null, B: 'A' });
});

test('explorer: a node opens a level only when its name is the title', () => {
  const draft = [HEAD, levelDraft('A', 'One', ['Go', 'two']), levelDraft('B', 'Two', ['Here', 'There'])].join('\n');
  assert.doesNotMatch(renderDoc(draft, {}, {}).html, /data-drill=/);
});

test('explorer: the diagram keeps the source text of its subtitles and edge labels, and a sheet page does not', () => {
  const text = `${HEAD}## A One\n\n\`\`\`flow LR\nAPI | 网关 and the 缓存 layer -> Store | one line\\ntwo lines: 写入 to disk\nStore --> Disk: slow\n\`\`\`\n\n\`\`\`steps\nAPI: first\n\`\`\`\n`;
  const { html } = renderDoc(text, {}, {});
  assert.match(nodeTag(html, 'API'), / data-sub="网关 and the 缓存 layer"/);
  assert.match(nodeTag(html, 'Store'), / data-sub="one line\\ntwo lines"/);
  assert.doesNotMatch(nodeTag(html, 'Disk'), /data-sub/);
  assert.match(html, / data-from="API" data-to="Store" data-label="写入 to disk">/);
  assert.match(html, / data-from="Store" data-to="Disk" data-label="slow">/);
  const sheet = renderDoc(text.replace('template: explorer', 'template: sheet'), {}, {}).html;
  assert.doesNotMatch(sheet, /data-sub|data-label/);
});

const rowsOf = (html) => Object.fromEntries([...html.matchAll(/<g class="am-node[^>]*data-key="([^"]+)"[^>]*>(?:<[^>]*am-node-stack[^>]*>)*<(?:rect|path|polygon) class="am-node-shape" (?:x="[\d.-]+" y="([\d.-]+)"|d="M[\d.-]+,([\d.-]+))/g)].map((m) => [m[1], Number(m[2] ?? m[3])]));
const FLOW_B = 'Pick list -> Pick -> Pack -> Label -> Ship\nScanner -> Pack: scan\nShip --> Pick list: next order';

test('explorer: a loop keeps the chain that is written first in reading order, and a sheet page lays the same flow out as before', () => {
  const rows = rowsOf(levelHtml(renderDoc(EXAMPLE, {}, {}).html, 'B'));
  const chain = ['Pick list', 'Pick', 'Pack', 'Label', 'Ship'].map((k) => rows[k]);
  assert.ok(chain.every((y, i) => i === 0 || y > chain[i - 1]), `top to bottom: ${chain}`);
  const sheet = rowsOf(renderDoc(`---\ntemplate: sheet\nlang: en\nstyle: off\n---\n## A One\n\n\`\`\`flow TB\n${FLOW_B}\n\`\`\`\n`, {}, {}).html);
  assert.ok(sheet['Pick list'] > sheet.Ship, 'sheet: the loop turns the chain upside down');
});

test('explorer: a loop edge is drawn from its start to its end, against the direction of the diagram', () => {
  const b = levelHtml(renderDoc(EXAMPLE, {}, {}).html, 'B');
  const edge = b.match(/data-from="Ship" data-to="Pick list"[^>]*><path class="am-edge[^"]*" d="M([\d.-]+),([\d.-]+)/);
  assert.ok(edge, 'the Ship to Pick list edge is drawn');
  const rows = rowsOf(b);
  assert.ok(Math.abs(Number(edge[2]) - rows.Ship) < Math.abs(Number(edge[2]) - rows['Pick list']), 'it starts nearer Ship');
});
