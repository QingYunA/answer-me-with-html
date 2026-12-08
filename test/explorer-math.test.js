// The numbers of the explorer view (#488): zoom limits, fit, zoom about a point, panning a node into view, the order of the item list and the
// neighbours of a node. Plain functions; test/explorer-browser.test.js runs the same code in a page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZOOM_MIN, ZOOM_MAX, TEXT_MIN, clampZoom, fitView, zoomAt, panInto, listOrder, neighbours, litNodes, joinLines } from '../src/runtime/explorer-math.js';

test('zoom stays between 0.2 and 6', () => {
  assert.equal(ZOOM_MIN, 0.2);
  assert.equal(ZOOM_MAX, 6);
  assert.equal(clampZoom(0.01), 0.2);
  assert.equal(clampZoom(99), 6);
  assert.equal(clampZoom(1.5), 1.5);
});

test('fit: a diagram that fits is shown whole at scale 1 or less, centred', () => {
  const small = fitView({ vw: 400, vh: 200, w: 1000, h: 600, pad: 28, text: 13 });
  assert.deepEqual(small, { scale: 1, x: 300, y: 200 });
  const tight = fitView({ vw: 1000, vh: 200, w: 1000, h: 600, pad: 28, text: 13 });
  assert.ok(Math.abs(tight.scale - 0.944) < 1e-9, 'shrunk to fit, text still above the floor');
  assert.ok(tight.scale * 13 > TEXT_MIN);
  assert.ok(Math.abs(tight.x - 28) < 1e-9);
});

test('fit: the text floor wins over showing everything, and the diagram then starts at the pad on the start side', () => {
  const view = fitView({ vw: 3000, vh: 800, w: 400, h: 600, pad: 28, text: 13 });
  assert.ok(Math.abs(view.scale - TEXT_MIN / 13) < 1e-9);
  assert.equal(view.x, 28);
  assert.equal(view.y, 28);
  assert.equal(fitView({ vw: 3000, vh: 800, w: 400, h: 600, pad: 28, text: 13, rtl: true }).x, 400 - 28 - 3000 * view.scale);
});

test('fit: never below the minimum zoom, even for a huge diagram with tiny text', () => {
  assert.equal(fitView({ vw: 90000, vh: 90000, w: 400, h: 400, pad: 28, text: 100 }).scale, ZOOM_MIN);
});

test('zoomAt keeps the point under the pointer where it is and respects the limits', () => {
  const view = { scale: 1, x: 10, y: 20 };
  const zoomed = zoomAt(view, 2, 110, 120);
  assert.deepEqual(zoomed, { scale: 2, x: -90, y: -80 });
  assert.equal((110 - zoomed.x) / zoomed.scale, (110 - view.x) / view.scale);
  assert.equal(zoomAt(view, 100, 0, 0).scale, ZOOM_MAX);
  assert.equal(zoomAt(view, 0, 0, 0).scale, ZOOM_MIN);
});

test('panInto moves the view the least that brings a box inside the inset', () => {
  const frame = { w: 800, h: 600 };
  const inset = { left: 24, top: 24, right: 24, bottom: 64 };
  const view = { scale: 1, x: 0, y: 0 };
  assert.deepEqual(panInto(view, { left: 100, top: 100, right: 200, bottom: 160 }, frame, inset), view, 'a box that is inside stays');
  assert.deepEqual(panInto(view, { left: 900, top: 100, right: 1000, bottom: 160 }, frame, inset), { scale: 1, x: -224, y: 0 });
  assert.deepEqual(panInto(view, { left: -50, top: -30, right: 50, bottom: 30 }, frame, inset), { scale: 1, x: 74, y: 54 });
  assert.deepEqual(panInto(view, { left: 100, top: 500, right: 200, bottom: 560 }, frame, inset), { scale: 1, x: 0, y: -24 });
  assert.deepEqual(panInto(view, { left: 100, top: 100, right: 2000, bottom: 160 }, frame, inset), { scale: 1, x: -76, y: 0 }, 'a box wider than the room lines up with its near edge');
});

test('listOrder: groups come in the order of their first step, steps keep their order, steps outside every group come last', () => {
  const plan = listOrder(['Back', 'Front', 'Back', undefined, 'Front']);
  const rows = [
    ...plan.headings.map((h) => [h.order, `heading ${h.name}`]),
    ...plan.order.map((order, i) => [order, `step ${i + 1}`]),
  ].sort((a, b) => a[0] - b[0]).map((r) => r[1]);
  assert.deepEqual(rows, ['heading Back', 'step 1', 'step 3', 'heading Front', 'step 2', 'step 5', 'step 4']);
  assert.equal(plan.split, 3, 'the step that opens the part outside every group');
});

test('listOrder: no groups means no headings and no split', () => {
  const plan = listOrder([undefined, undefined]);
  assert.deepEqual(plan.headings, []);
  assert.equal(plan.split, -1);
  assert.deepEqual(plan.order, [1, 2]);
  assert.equal(listOrder(['G', 'G']).split, -1, 'every step is in a group');
});

const EDGES = [
  { from: 'A', to: 'B', both: false, label: '' },
  { from: 'B', to: 'C', both: true, label: 'sync' },
  { from: 'D', to: 'B', both: false, label: 'push' },
  { from: 'B', to: 'B', both: false, label: '' },
];

test('neighbours: the direction is from the point of view of the node, a two-way edge is both, a loop is none', () => {
  assert.deepEqual(neighbours(EDGES, 'B'), [
    { key: 'A', dir: 'in', label: '' },
    { key: 'C', dir: 'both', label: 'sync' },
    { key: 'D', dir: 'in', label: 'push' },
  ]);
  assert.deepEqual(neighbours(EDGES, 'A'), [{ key: 'B', dir: 'out', label: '' }]);
  assert.deepEqual(neighbours(EDGES, 'C'), [{ key: 'B', dir: 'both', label: 'sync' }]);
  assert.deepEqual(neighbours(EDGES, 'Z'), []);
});

test('litNodes: the node and its neighbours', () => {
  assert.deepEqual([...litNodes(EDGES, 'B')].sort(), ['A', 'B', 'C', 'D']);
  assert.deepEqual([...litNodes(EDGES, 'A')].sort(), ['A', 'B']);
  assert.deepEqual([...litNodes(EDGES, 'Z')], ['Z']);
});

test('joinLines: wrapped lines come back as one label, with a space at a space break and none next to Han or Kana', () => {
  assert.equal(joinLines(['a rather long', 'subtitle that wraps']), 'a rather long subtitle that wraps');
  assert.equal(joinLines(['这是一个相当长的副标题', '需要换成好几行']), '这是一个相当长的副标题需要换成好几行');
  assert.equal(joinLines(['これは長い', 'サブタイトルです']), 'これは長いサブタイトルです');
  assert.equal(joinLines(['API', '网关']), 'API网关');
  assert.equal(joinLines(['网关', 'API gateway']), '网关API gateway');
  assert.equal(joinLines(['한국어 부제목이', '여러 줄로 나뉩니다']), '한국어 부제목이 여러 줄로 나뉩니다', 'Korean keeps the space between its words');
  assert.equal(joinLines(['\uF900', '\uF901']), '\uF900\uF901', 'compatibility ideographs join like Han');
  assert.equal(joinLines(['one line']), 'one line');
  assert.equal(joinLines([]), '');
});
