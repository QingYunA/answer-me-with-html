// The two flow forms that work in every template: `Name | subtitle` (a smaller second line, the name stays the identity) and `A <-> B`
// (one edge with an arrowhead at each end, laid out as A -> B).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMPONENTS } from '../src/components/index.js';
import { renderDoc } from '../src/render.js';

const LRI = String.fromCharCode(0x2066);
const PDI = String.fromCharCode(0x2069);
const render = (text, args = '', extra = {}) => COMPONENTS.get('flow').render(text, { args, uid: () => 'u1', ...extra });
const doc = (flow, extra = '') => `---\ntitle: T\nlang: en\n---\n## A Panel\n\`\`\`flow\n${flow}\n\`\`\`\n${extra}`;
const warnings = (src) => renderDoc(src).stats.componentWarnings.filter((w) => w.component === 'flow');
const nodes = (svg) => svg.split('<g class="am-node ').slice(1);
const nodeOf = (svg, name) => nodes(svg).find((n) => n.includes(`data-key="${name}"`));
const subOf = (node) => [...node.matchAll(/<text [^>]*class="am-node-sub"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const nameOf = (node) => [...node.matchAll(/<text [^>]*class="am-node-text"[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
const y = (text) => Number(text.match(/ y="([\d.-]+)"/)[1]);
const shapeBox = (node) => {
  const m = node.match(/<rect class="am-node-shape" x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/);
  return { x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) };
};
const heads = (svg) => [...svg.matchAll(/<path class="am-edge[^"]*" d="[^"]*"([^>]*)\/>/g)].map((m) => m[1]);
const withoutStart = (svg) => svg.replace(/ marker-start="[^"]*"/g, '');

// ── Name | subtitle ──
test('subtitle: a node with a subtitle draws it as a second line under the name, in its own class', () => {
  const svg = render('Storefront | web app -> Checkout');
  const node = nodeOf(svg, 'Storefront');
  assert.deepEqual(nameOf(node), ['Storefront']);
  assert.deepEqual(subOf(node), ['web app']);
  const [name] = node.match(/<text [^>]*class="am-node-text"[^>]*>/);
  const [sub] = node.match(/<text [^>]*class="am-node-sub"[^>]*>/);
  assert.ok(y(sub) > y(name), 'the subtitle sits below the name');
  assert.deepEqual(subOf(nodeOf(svg, 'Checkout')), []);
  assert.match(svg, /aria-label="Flowchart: Storefront, Checkout"/);
});

test('subtitle: the subtitle makes the node taller and at least as wide as its text', () => {
  const plain = shapeBox(nodeOf(render('Storefront -> Checkout'), 'Storefront'));
  const tall = shapeBox(nodeOf(render('Storefront | web app -> Checkout'), 'Storefront'));
  assert.ok(tall.h > plain.h, `${tall.h} vs ${plain.h}`);
  const wide = shapeBox(nodeOf(render('A | a subtitle that is much wider than the name -> B'), 'A'));
  assert.ok(wide.w > plain.w);
});

test('subtitle: a long subtitle wraps instead of making one very wide node', () => {
  const svg = render(`A | ${'word '.repeat(30).trim()} -> B`);
  const node = nodeOf(svg, 'A');
  assert.ok(subOf(node).length > 1);
  assert.ok(shapeBox(node).w < 260);
});

test('subtitle: later lines use the name, and a later mention may leave the subtitle out', () => {
  const svg = render('Storefront | web app -> Checkout API | order rules\nCheckout API -> Storefront: confirm\nStorefront -> Payments');
  assert.deepEqual(nodes(svg).map((n) => n.match(/data-key="([^"]*)"/)[1]), ['Storefront', 'Checkout API', 'Payments']);
  assert.deepEqual(subOf(nodeOf(svg, 'Storefront')), ['web app']);
  assert.deepEqual(subOf(nodeOf(svg, 'Checkout API')), ['order rules']);
});

test('subtitle: the same subtitle written again is not a conflict', () => {
  assert.deepEqual(warnings(doc('A | one -> B\nB -> A | one')), []);
  assert.deepEqual(warnings(doc('A | one -> B\nB -> A')), []);
});

test('subtitle: a second, different subtitle is a warning with the draft line, and the first one stays', () => {
  const src = doc('A | first -> B\nB -> C\nC -> A | second');
  const found = warnings(src);
  assert.equal(found.length, 1);
  assert.equal(found[0].line, 9);
  assert.match(found[0].message, /"A".*"second".*"first" on line 7;/);
  const html = renderDoc(src).html;
  assert.deepEqual(subOf(nodeOf(html, 'A')), ['first']);
  assert.deepEqual(subOf(html), ['first']);
});

test('subtitle: the line of the first subtitle is a draft line, also when the flow is not at the top of the draft', () => {
  const src = `---\ntitle: T\nlang: en\n---\nAn intro paragraph.\n\nAnother one.\n\n## A Panel\nText before the diagram.\n\n\`\`\`flow\nA | first -> B\nB -> A | second\n\`\`\`\n`;
  const lines = src.split('\n');
  const first = lines.findIndex((l) => l.startsWith('A | first')) + 1;
  const second = lines.findIndex((l) => l.startsWith('B -> A | second')) + 1;
  const found = warnings(src);
  assert.equal(found.length, 1);
  assert.equal(found[0].line, second);
  assert.match(found[0].message, new RegExp(`"first" on line ${first};`));
});

test('subtitle: a component with no draft position says "an earlier line"', () => {
  const seen = [];
  COMPONENTS.get('flow').render('A | first -> B\nB -> A | second', { args: '', uid: () => 'u1', warn: (w) => seen.push(w) });
  assert.equal(seen.length, 1);
  assert.match(seen[0].message, /"first" on an earlier line;/);
});

test('subtitle: a subtitle first written on a later mention is the first one', () => {
  const found = warnings(doc('A -> B\nB -> A | late\nA -> C\nC -> A | later'));
  assert.equal(found.length, 1);
  assert.equal(found[0].line, 10);
});

test('subtitle: group and steps items use the name', () => {
  const src = doc(
    'Storefront | web app -> Checkout API | order rules\ngroup Edge: Storefront',
    '```steps\nStorefront: The shopper pays.\nCheckout API: Prices the order.\n```\n',
  );
  const { html } = renderDoc(src);
  assert.match(html, /<rect class="am-cluster"/);
  const node = nodeOf(html, 'Storefront');
  assert.match(node, /data-link="0"/);
  assert.deepEqual(subOf(node), ['web app']);
  assert.match(nodeOf(html, 'Checkout API'), /data-link="1"/);
});

test('subtitle: \\| in a group line names the node the same way as on a node line', () => {
  const svg = render('Pipe\\|Name -> B\ngroup Edge: Pipe\\|Name, B');
  assert.match(svg, /<rect class="am-cluster"/);
  assert.ok(nodeOf(svg, 'Pipe|Name'));
});

test('subtitle: the highlighted subtitle is not faded, so it keeps the contrast of the highlight colour', () => {
  assert.doesNotMatch(readFileSync(new URL('../src/themes/subtitle.css', import.meta.url), 'utf8'), /opacity/);
});

test('subtitle: a group may not name the node by its subtitle', () => {
  assert.throws(() => render('A | one -> B\ngroup G: A | one'), /do not exist/);
});

test('subtitle: \\| writes a literal bar in a name and in a subtitle', () => {
  const svg = render('A \\| B | a \\| b -> C');
  const node = nodeOf(svg, 'A | B');
  assert.deepEqual(nameOf(node), ['A | B']);
  assert.deepEqual(subOf(node), ['a | b']);
  const alone = render('x \\| y -> z');
  assert.deepEqual(nameOf(nodeOf(alone, 'x | y')), ['x | y']);
  assert.deepEqual(subOf(nodeOf(alone, 'x | y')), []);
});

test('subtitle: a bar without a space on each side stays part of the text', () => {
  for (const name of ['a|b', 'a |b', 'a| b']) {
    const node = nodeOf(render(`${name} -> c`), name);
    assert.deepEqual(nameOf(node), [name], name);
    assert.deepEqual(subOf(node), [], name);
  }
});

test('subtitle: only the first separator splits, so a subtitle may hold a bar between spaces', () => {
  const node = nodeOf(render('A | one | two -> B'), 'A');
  assert.deepEqual(subOf(node), ['one | two']);
});

test('subtitle: it works with every shape and with the highlight', () => {
  const svg = render('(Round | r) -> {Diamond | d} -> [(Base | b)] -> [Box | x] -> *Hot | h -> *[Hot box | hb]');
  const expected = { Round: 'r', Diamond: 'd', Base: 'b', Box: 'x', Hot: 'h', 'Hot box': 'hb' };
  for (const [name, sub] of Object.entries(expected)) assert.deepEqual(subOf(nodeOf(svg, name)), [sub], name);
  assert.match(nodeOf(svg, 'Round'), /am-node--round/);
  assert.match(nodeOf(svg, 'Diamond'), /am-node--diamond/);
  assert.match(nodeOf(svg, 'Base'), /am-node--db/);
  assert.match(nodeOf(svg, 'Hot'), /am-node--hi/);
  assert.match(nodeOf(svg, 'Hot box'), /am-node--hi/);
});

test('subtitle: a colon inside brackets stays in the subtitle', () => {
  assert.deepEqual(subOf(nodeOf(render('[Part 1 | rules: a, b] -> C'), 'Part 1')), ['rules: a, b']);
});

test('subtitle: it goes through the same right-to-left handling as the name', () => {
  const svg = render('Name | src/ -> Other', '', { dir: 'rtl' });
  assert.deepEqual(subOf(nodeOf(svg, 'Name')), [`${LRI}src/${PDI}`]);
  assert.deepEqual(subOf(nodeOf(render('Name | src/ -> Other'), 'Name')), ['src/']);
});

test('subtitle: the edge checks still see the taller nodes', () => {
  const THROUGH_NODE = 'Home -> Install\nHome -> Pricing\nHome -> Docs\nDocs -> Video\nDocs -> Settings\nDocs -> Checks';
  const tall = THROUGH_NODE.replace('Home -> Pricing', 'Home -> Pricing | the price list shown to every visitor');
  const found = warnings(doc(tall).replace('```flow', '```flow LR'));
  assert.ok(found.some((w) => /runs through the node "Pricing"/.test(w.message)), JSON.stringify(found));
});

test('subtitle: a page that uses it carries its style, and one that does not stays as it was', () => {
  const css = (src) => renderDoc(src).html.match(/<style[^>]*>([\s\S]*?)<\/style>/g).join('');
  assert.match(css(doc('A | one -> B')), /\.am-node-sub/);
  assert.doesNotMatch(css(doc('A -> B')), /am-node-sub/);
  assert.doesNotMatch(renderDoc(doc('A -> B')).html, /am-node-sub/);
});

// ── A <-> B ──
test('two-way: one edge with an arrowhead at each end', () => {
  const svg = render('A <-> B');
  assert.equal(heads(svg).length, 1);
  assert.match(heads(svg)[0], /marker-start="url\(#u1-arrow\)" marker-end="url\(#u1-arrow\)"/);
  assert.equal(heads(render('A -> B'))[0].includes('marker-start'), false);
});

test('two-way: it counts as A -> B for the layout, so every node sits where the one-way version puts it', () => {
  for (const [text, dir] of [['A <-> B', 'TB'], ['A <-> B -> C & D\nC -> A', 'LR'], ['X -> Y\nY <-> Z\nZ -> X', 'TB']]) {
    assert.equal(withoutStart(render(text, dir)), render(text.replaceAll('<->', '->'), dir), text);
  }
});

test('two-way: it takes a label, the dashed form stays one-way, and no spaces are needed', () => {
  const svg = render('A <-> B: sync');
  assert.match(svg, />sync<\/text>/);
  assert.match(heads(svg)[0], /marker-start/);
  assert.equal(nodes(render('A<->B')).length, 2);
  assert.deepEqual(nodes(render('A<->B')).map((n) => n.match(/data-key="([^"]*)"/)[1]), ['A', 'B']);
  assert.match(render('A --> B'), /am-edge am-edge--dashed/);
  assert.equal(heads(render('A --> B'))[0].includes('marker-start'), false);
});

test('two-way: a chain has the double arrow only where it was written', () => {
  const found = heads(render('A <-> B -> C <-> D'));
  assert.equal(found.length, 3);
  assert.deepEqual(found.map((h) => h.includes('marker-start')), [true, false, true]);
});

test('two-way: fan-out gives every target a two-way edge', () => {
  const found = heads(render('A <-> B & C & D'));
  assert.equal(found.length, 3);
  assert.ok(found.every((h) => h.includes('marker-start')));
  const left = heads(render('A & B <-> C'));
  assert.equal(left.length, 2);
  assert.ok(left.every((h) => h.includes('marker-start')));
});

test('two-way: the added and removed markers colour both arrowheads', () => {
  const added = render('A -> B\n+ B <-> C');
  assert.match(heads(added)[1], /marker-start="url\(#u1-arrow-added\)" marker-end="url\(#u1-arrow-added\)"/);
  assert.match(added, /<marker id="u1-arrow-added"/);
  const removed = render('A -> B\n- B <-> C');
  assert.match(heads(removed)[1], /marker-start="url\(#u1-arrow-removed\)" marker-end="url\(#u1-arrow-removed\)"/);
});

test('two-way: ~ on a line with an arrow is an error, as for ->', () => {
  assert.throws(() => render('A -> B\n~ B <-> C'), /~ marks a node, not a link/);
});

test('two-way: the same link written both unmarked and marked is an error, as for ->', () => {
  assert.throws(() => render('A <-> B\n+ A <-> B'), /unmarked on line 1/);
});

test('two-way: the crossing warning names the edge as it was written', () => {
  const src = doc('Home -> Install\nHome -> Pricing\nHome -> Docs\nDocs <-> Video\nDocs -> Settings\nDocs -> Checks').replace('```flow', '```flow LR');
  const found = warnings(src);
  assert.equal(found.length, 1);
  assert.match(found[0].message, /the edge "Docs <-> Video" runs through the node "Pricing"/);
});

test('two-way: a draft without the new forms draws what it drew before', () => {
  const svg = render('A -> B\nB --> C: x\n(D) -> {E}');
  assert.doesNotMatch(svg, /marker-start|am-node-sub/);
  assert.match(svg, /<path class="am-edge" d="[^"]*" marker-end="url\(#u1-arrow\)"\/>/);
});
