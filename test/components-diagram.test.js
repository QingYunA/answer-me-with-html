import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMPONENTS, ComponentError } from '../src/components/index.js';
import { parseFlow } from '../src/components/flow.js';
import { parseEr, relationships } from '../src/components/er.js';
import { parseSequence } from '../src/components/sequence.js';
import { smoothPath } from '../src/svg/shapes.js';
import { measure } from '../src/svg/text.js';

const ctx = (args = '', dir) => ({ args, uid: () => 'u1', dir });
const render = (name, text, args, dir) => COMPONENTS.get(name).render(text, ctx(args, dir));
const throwsAt = (fn, line) =>
  assert.throws(fn, (e) => e instanceof ComponentError && e.line === line);
const viewBox = (svg) => svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).slice(1).map(Number);

// ── shapes ──
test('smoothPath: two points give a straight line, more give a smooth curve', () => {
  assert.equal(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 0 }]), 'M0,0 L10,0');
  assert.match(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]), /^M0,0 L5,0 Q10,0 10,5 L10,10$/);
});

// ── sequence ──
test('parseSequence: participants in order of appearance, solid/dashed lines, self-calls, notes', () => {
  const m = parseSequence('A -> B: 请求\nB --> A: 响应\nB -> B: 校验\nnote A, B: 建立连接');
  assert.deepEqual(m.participants, ['A', 'B']);
  assert.deepEqual(m.steps.map((s) => s.kind), ['msg', 'msg', 'msg', 'note']);
  assert.equal(m.steps[1].dashed, true);
  assert.equal(m.steps[2].from, m.steps[2].to);
  assert.deepEqual(m.steps[3].over, ['A', 'B']);
});

test('parseSequence: a participants line fixes the order', () => {
  const m = parseSequence('participants: Server, Client\nClient -> Server: SYN');
  assert.deepEqual(m.participants, ['Server', 'Client']);
});

test('sequence: outputs SVG with participant boxes, lifelines and arrow labels', () => {
  const svg = render('sequence', 'Client -> Server: SYN\nServer --> Client: SYN-ACK');
  assert.match(svg, /^<figure class="am-diagram am-seq">/);
  assert.equal((svg.match(/class="am-actor"/g) || []).length, 2);
  assert.equal((svg.match(/class="am-lifeline"/g) || []).length, 2);
  assert.match(svg, />SYN<\/text>/);
  assert.match(svg, /am-edge am-edge--dashed/);
  assert.match(svg, /marker-end="url\(#u1-arrow\)"/);
});

test('sequence: long message labels widen the gap between participants', () => {
  const short = viewBox(render('sequence', 'A -> B: x'))[0];
  const long = viewBox(render('sequence', 'A -> B: 这是一个非常非常长的消息标签需要更大的间距'))[0];
  assert.ok(long > short + 100, `short=${short} long=${long}`);
});

test('sequence: a note and a divider set their 12px size in a style, so the stylesheet cannot draw them at 13px', () => {
  const svg = render('sequence', 'A -> B: x\nnote A, B: hello\n== phase ==');
  assert.match(svg, /<text [^>]*style="font-size:12px"[^>]*>hello<\/text>/, 'the note text carries the measured size');
  assert.match(svg, /<text [^>]*class="am-actor-text" style="font-size:12px"[^>]*>phase<\/text>/, 'the divider text carries the measured size');
  assert.doesNotMatch(svg, /<text [^>]*font-size="/, 'no SVG font-size attribute is left on the text');
});

test('sequence: the num argument adds step numbers', () => {
  assert.match(render('sequence', 'A -> B: x', 'num'), /class="am-step"[^>]*>1<\/text>/);
});

test('sequence: a two-digit step number gets more room than a one-digit one, so it does not run into a centred label', () => {
  const msgs = (k) => Array.from({ length: k }, () => 'A -> B: x').join('\n');
  // Nine messages need no more room than one; the tenth widens the gap by the extra digit on both sides of the label.
  assert.equal(viewBox(render('sequence', msgs(9), 'num'))[0], viewBox(render('sequence', msgs(1), 'num'))[0]);
  const long = `A -> B: ${'x'.repeat(30)}`;
  assert.ok(viewBox(render('sequence', `${msgs(8)}\n${long}\nA -> B: x`, 'num'))[0] < viewBox(render('sequence', `${msgs(9)}\n${long}`, 'num'))[0]);
});

test('sequence: an unparseable line reports its line number', () => {
  throwsAt(() => render('sequence', 'A -> B: ok\nA => B'), 2);
});

// ── flow ──
test('parseFlow: chains, fan-out, shape markers, highlights, edge labels', () => {
  const m = parseFlow('(开始) -> 输入 -> {合法?}\n合法? -> 处理 & *[(数据库)]: 是\n合法? --> 报错: 否');
  const shape = Object.fromEntries([...m.nodes.values()].map((n) => [n.id, n.shape]));
  assert.deepEqual(shape, { 开始: 'round', 输入: 'rect', '合法?': 'diamond', 处理: 'rect', 数据库: 'db', 报错: 'rect' });
  assert.equal(m.nodes.get('数据库').hi, true);
  assert.equal(m.edges.length, 5);
  assert.deepEqual(m.edges.filter((e) => e.label === '是').map((e) => e.to), ['处理', '数据库']);
  assert.equal(m.edges.find((e) => e.to === '报错').dashed, true);
});

test('parseFlow: square brackets protect node text that contains a colon', () => {
  const m = parseFlow('[Part 1: rules] -> [Part 2: dict]: 引用');
  assert.ok(m.nodes.has('Part 1: rules'));
  assert.equal(m.edges[0].label, '引用');
});

test('parseFlow: group declares a group', () => {
  const m = parseFlow('网关 -> 鉴权\n网关 -> 业务\ngroup 后端: 鉴权, 业务');
  assert.deepEqual(m.groups, [{ name: '后端', members: ['鉴权', '业务'], line: 3 }]);
});

test('flow: outputs SVG with all nodes, edges, labels and groups', () => {
  const svg = render('flow', '用户 -> 网关: HTTPS\n网关 -> 鉴权\n网关 -> 业务\ngroup 后端: 鉴权, 业务');
  assert.match(svg, /^<figure class="am-diagram am-flow">/);
  assert.equal((svg.match(/class="am-node /g) || []).length, 4);
  assert.equal((svg.match(/class="am-edge"/g) || []).length, 3);
  assert.match(svg, /class="am-edge-label".*>HTTPS<\/text>/s);
  assert.match(svg, /class="am-cluster"/);
  assert.match(svg, />后端<\/text>/);
});

test('flow: LR is wider, TB is taller', () => {
  const src = 'A -> B -> C -> D';
  const [wTB, hTB] = viewBox(render('flow', src));
  const [wLR, hLR] = viewBox(render('flow', src, 'LR'));
  assert.ok(hTB > wTB && wLR > hLR);
});

test('flow: an edge routed around the outside keeps the margin inside the drawing', () => {
  // dagre sizes the drawing without edge points: the long edge from the first node to the last ran above the top at y = -1.2 and was cut off.
  const src = '共享目标 -> 看现场\n共享目标 -> 读源码\n共享目标 -> 查Call\n看现场 -> 读源码: 互相通信\n读源码 -> 查Call: 同步进展';
  for (const dir of ['LR', 'RL', 'TB', 'BT']) {
    const svg = render('flow', src, dir);
    const [w, h] = viewBox(svg);
    const points = [...svg.matchAll(/class="am-edge" d="([^"]+)"/g)].flatMap((m) => [...m[1].matchAll(/(-?[\d.]+),(-?[\d.]+)/g)]);
    assert.ok(points.length > 0);
    for (const [, x, y] of points) {
      assert.ok(x >= 14 && x <= w - 14 && y >= 14 && y <= h - 14, `${dir}: ${x},${y} outside ${w}x${h}`);
    }
  }
});

// How many pairs of drawn edges cross, read from the bends of their paths. Two edges that only touch at a shared node do not count.
const crossings = (svg, edges) => {
  const lines = [...svg.matchAll(/class="am-edge[^"]*" d="([^"]+)"/g)].map((m) => [...m[1].matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => [+x, +y]));
  assert.equal(lines.length, edges, 'drawn edges');
  const side = ([ax, ay], [bx, by], [cx, cy]) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  const cross = ([a, b], [c, d]) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  const segments = (line) => line.slice(1).map((p, i) => [line[i], p]);
  return lines.flatMap((a, i) => lines.slice(i + 1).filter((b) => segments(a).some((s) => segments(b).some((t) => cross(s, t))))).length;
};

test('flow: two edges from one node keep the order of the nodes they end at', () => {
  // dagre ties the edges from Q to M and to Y and keeps the order of the draft, so they crossed although nothing forces them to.
  const src = 'P -> M\nQ -> M\nP -> X\nQ -> Y\nX -> Z\nY -> Z';
  for (const dir of ['LR', 'RL', 'TB', 'BT']) assert.equal(crossings(render('flow', src, dir), 6), 0, dir);
});

test('flow: edges inside a group keep the order of the nodes they end at too', () => {
  // The order of these lines matters: dagre then leaves a crossing that one swap removes. Other orders can need two moves at once.
  const src = 'P -> X\nP -> M\nQ -> M\nQ -> Y\nY -> Z\nX -> Z\ngroup G: P, Q, M, X, Y, Z';
  for (const dir of ['LR', 'RL', 'TB', 'BT']) assert.equal(crossings(render('flow', src, dir), 6), 0, dir);
});

test('flow: a node at the end of a long edge changes places together with the points of that edge', () => {
  // B and E point at each other, so the edges from B to its other ends are two ranks long. The edge from F to E crossed the one
  // from B to G: no single swap removes that crossing, G and the middle point of its edge must both move.
  const src = 'A -> B\nB -> C\nC -> B\nB -> D\nB -> E\nF -> E\nE -> B\nB -> G';
  for (const dir of ['LR', 'RL', 'TB', 'BT']) assert.equal(crossings(render('flow', src, dir), 8), 0, dir);
});

test('flow: a flow of 21 edges still gets the order without crossings within the search limit', () => {
  // Sweeping a rank backwards after a forward sweep that moved nothing compares the same pairs again; doing it anyway used up
  // SEARCH_LIMIT one crossing short of this order.
  const src = [
    'Search9 -> Index6: step 0',
    'Store5 -> Api0: step 1',
    'Api0 -> Store5',
    'Worker4 -> Mail10: step 3',
    'Auth1 --> Cache2',
    'Store5 -> Auth1: step 5',
    'Queue3 --> Store5',
    'Worker4 -> Cache2',
    'Queue3 -> Index6: step 8',
    'Cache2 -> Queue3',
    'Index6 -> Cache2',
    'Mail10 --> Api0',
    'Store5 --> Billing8: step 12',
    'Search9 --> Mail10',
    'Store5 --> Index6',
    'Cache2 -> Store5: step 15',
    'Worker4 -> Api0: step 16',
    'Gateway7 -> Index6',
    'Index6 -> Billing8',
    'Billing8 -> Search9: step 19',
    'Cache2 -> Api0: step 20',
  ].join('\n');
  for (const dir of ['LR', 'TB']) assert.equal(crossings(render('flow', src, dir), 21), 0, dir);
});

test('flow: diamond nodes draw as a polygon, databases as a cylinder', () => {
  const svg = render('flow', '{判断?} -> [(DB)]');
  assert.match(svg, /<polygon class="am-node-shape"/);
  assert.match(svg, /am-node--db/);
});

test('flow: error on a group that references a missing node; error on an empty graph', () => {
  throwsAt(() => render('flow', 'A -> B\ngroup G: A, X'), 2);
  throwsAt(() => render('flow', '  '), 1);
});

test('flow: error on an unclosed shape bracket', () => {
  throwsAt(() => render('flow', 'A -> B\n(未闭合 -> C'), 2);
});

// ── flow: Mermaid node IDs (issue #291) ──
// flow has no node IDs: the text inside the brackets is the node's identity. A Mermaid draft writes `B{OK?}` and
// then `B -> C`, which splits one node into two; the check reports that split instead of drawing it.
const flowThrows = (text) => {
  try {
    parseFlow(text);
    return null;
  } catch (e) {
    return e;
  }
};

test('flow: a Mermaid node ID that is also a node is an error with the text to write', () => {
  const e = flowThrows('A[Start] -> B{OK?}\nB -> C: no');
  assert.ok(e instanceof ComponentError);
  assert.match(e.message, /"B" is a node on its own and also the ID of "B\{OK\?\}"/);
  assert.match(e.message, /write the text alone: \{OK\?\}$/);
  assert.equal(e.line, 1);
});

// The v2rayN draft from issue #291: Chinese is the input data, not prose of this repository.
const V2RAY = [
  'A[v2rayN 开 TUN] -> B{密码还在内存?}', // lang-ok: issue #291 fixture, Chinese node text
  'B -> C: 不在，弹出密码框', // lang-ok: issue #291 fixture, Chinese node text
  'B -> D: 在，先结束旧内核', // lang-ok: issue #291 fixture, Chinese node text
  'D -> E{旧内核杀干净?}', // lang-ok: issue #291 fixture, Chinese node text
  'E -> F: 没杀掉，10808 被占', // lang-ok: issue #291 fixture, Chinese node text
  'E -> G: 杀掉了，随机挑 utun0-98', // lang-ok: issue #291 fixture, Chinese node text
  'G -> H{名字被占用?}', // lang-ok: issue #291 fixture, Chinese node text
  'H -> F: 被占用', // lang-ok: issue #291 fixture, Chinese node text
  'H -> I: 空闲，TUN 成功', // lang-ok: issue #291 fixture, Chinese node text
].join('\n');

test('flow: the v2rayN draft from issue 291 is rejected at the split node', () => {
  const e = flowThrows(V2RAY);
  assert.ok(e instanceof ComponentError);
  assert.match(e.message, /"B" is a node on its own and also the ID of "B\{密码还在内存\?\}"/);
  assert.equal(e.line, 1);
});

test('flow: a Mermaid double circle is suggested as a round node', () => {
  const e = flowThrows('A((Circle)) -> A');
  assert.ok(e instanceof ComponentError);
  assert.match(e.message, /write the text alone: \(Circle\)$/);
  assert.equal(e.line, 1);
});

test('flow: a Mermaid stadium is suggested as a round node', () => {
  const e = flowThrows('A([Start]) -> A');
  assert.ok(e instanceof ComponentError);
  assert.match(e.message, /write the text alone: \(Start\)$/);
});

test('flow: text written in brackets is not read again as a Mermaid ID', () => {
  const m = parseFlow('(A[Start]) -> C\nA[Start] -> B\nA -> D');
  assert.deepEqual(m.warnings, []);
});

test('flow: a label written bare first and in brackets later is not read as a Mermaid ID', () => {
  const m = parseFlow('A[Start] -> B\n(A[Start]) -> C\nA -> D');
  assert.deepEqual(m.warnings, []);
});

test('flow: a Mermaid node ID cut by a colon is still reported', () => {
  const e = flowThrows('A[v2rayN: x] -> B\nA -> C');
  assert.ok(e instanceof ComponentError);
  assert.match(e.message, /write the text alone in brackets, colon included$/);
  assert.equal(e.line, 1);
});

test('flow: a change marker does not hide a Mermaid node ID', () => {
  const e = flowThrows('+ A[Start] -> B\n+ A -> C');
  assert.ok(e instanceof ComponentError);
  assert.match(e.message, /write the text alone: \[Start\]$/);
  assert.equal(e.line, 1);
});

test('flow: a split that only the Before view draws is an error', () => {
  const e = flowThrows('- A[Start] -> C\nA -> B');
  assert.ok(e instanceof ComponentError);
  assert.match(e.message, /write the text alone: \[Start\]$/);
});

test('flow: a split that no view draws is a warning, not an error', () => {
  const m = parseFlow('- A -> B\n+ A[Start] -> C');
  assert.deepEqual(m.warnings.map((w) => w.line), [2]);
  assert.match(m.warnings[0].message, /"A\[Start\]" looks like a Mermaid node ID with its text/);
});

test('flow: the error points at the first line of the bracketed node', () => {
  const e = flowThrows('C -> D\nA[Start] -> B\nA -> E');
  assert.ok(e instanceof ComponentError);
  assert.equal(e.line, 2);
});

test('flow: a space or a leading bracket keeps a label out of the Mermaid ID check', () => {
  for (const text of ['Gateway (HTTPS) -> Service', '(User) -> Gateway', '{Valid?} -> [(Database)]']) {
    assert.deepEqual(parseFlow(text).warnings, [], text);
  }
});

test('flow: empty brackets after a name are not a Mermaid node ID', () => {
  for (const text of ['init() -> render()', 'list[] -> obj{}']) {
    assert.deepEqual(parseFlow(text).warnings, [], text);
    assert.match(render('flow', text), /^<figure class="am-diagram am-flow">/, text);
  }
});

test('flow: a Mermaid node ID that is not also a node is a warning, not an error', () => {
  const m = parseFlow('A[Start] -> B[End]');
  assert.deepEqual(m.warnings.map((w) => w.line), [1, 1]);
  assert.match(m.warnings[0].message, /^"A\[Start\]" looks like a Mermaid node ID with its text/);
  assert.match(m.warnings[0].message, /the box shows "A\[Start\]"\. If you meant the text, write it alone: \[Start\]$/);
  assert.match(m.warnings[1].message, /If you meant the text, write it alone: \[End\]$/);
});

test('flow: a Mermaid node ID cut by a colon warns when it is the only occurrence', () => {
  const m = parseFlow('A[v2rayN: x] -> B');
  assert.deepEqual(m.warnings.map((w) => w.line), [1]);
  assert.match(m.warnings[0].message, /the box shows "A\[v2rayN"\. If you meant the text, write it alone in brackets, colon included$/);
  assert.match(render('flow', 'A[v2rayN: x] -> B'), /^<figure class="am-diagram am-flow">/);
});

test('flow: an array index label gets one warning and still renders', () => {
  const m = parseFlow('Gateway (HTTPS) -> array[0]');
  assert.equal(m.warnings.length, 1);
  assert.equal(m.warnings[0].line, 1);
  assert.match(render('flow', 'Gateway (HTTPS) -> array[0]'), /^<figure class="am-diagram am-flow">/);
});

test('flow: lays out nodes whose names equal dagre reserved ids or internal group ids', () => {
  assert.match(render('flow', '\u0000 -> B'), /<svg/);
  assert.match(render('flow', '__group0 -> B\ngroup G: B'), /am-cluster/);
  assert.match(render('flow', 'g0 -> n0\ngroup g0: n0'), /am-cluster/);
});

// A group name never sits on an edge, an edge label or a node, in any direction, on left-to-right and right-to-left pages.
// On a right-to-left page the text is anchored at its right end and set in the sans font, so its box extends left from x.
const NODE_BOX = /<rect class="am-node-shape" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g;
const EDGE_LABEL_BOX = /<g class="am-edge-label"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g;
const rectBoxes = (svg, re) => [...svg.matchAll(re)].map((m) => {
  const [x, y, w, h] = m.slice(1).map(Number);
  return [x, y, x + w, y + h];
});
const intersects = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

function labelClashes(svg, dir, which = 0) {
  const label = [...svg.matchAll(/<text class="am-cluster-label" x="([\d.]+)" y="([\d.]+)">([^<]*)<\/text>/g)][which];
  const [x, y] = [Number(label[1]), Number(label[2])];
  const w = measure(label[3].replace(/[\u2066-\u2069]/g, ''), 11, { mono: dir !== 'rtl' });
  const box = dir === 'rtl' ? [x - w, y - 11, x, y + 3] : [x, y - 11, x + w, y + 3];
  const inside = (p) => p[0] > box[0] && p[0] < box[2] && p[1] > box[1] && p[1] < box[3];
  const clashes = [];
  for (const [, d] of svg.matchAll(/class="am-edge[^"]*" d="([^"]+)"/g)) {
    const pts = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    for (let k = 1; k < pts.length; k++) {
      for (let t = 0; t <= 1; t += 0.02) {
        const p = [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t];
        if (inside(p)) clashes.push(`edge ${d}`);
      }
    }
  }
  for (const b of [...rectBoxes(svg, NODE_BOX), ...rectBoxes(svg, EDGE_LABEL_BOX)]) {
    if (intersects(box, b)) clashes.push(`box at ${b[0]},${b[1]}`);
  }
  return [...new Set(clashes)];
}

// An edge label lies on top of its own edge, so it only has to stay clear of the node boxes.
function edgeLabelNodeClashes(svg, which = 0) {
  const label = rectBoxes(svg, EDGE_LABEL_BOX)[which];
  assert.ok(label, `edge label ${which} exists`);
  return rectBoxes(svg, NODE_BOX).filter((node) => intersects(label, node)).map(([x, y]) => `node at ${x},${y}`);
}

const CROWDED = {
  TB: 'Source PDF -> pdf_to_text.py: text in reading order\npdf_to_text.py -> Index: build\nIndex -> Search\ngroup Preparation (one time): pdf_to_text.py, Index',
  BT: 'Source file -> Convert: text in reading order\nConvert -> Index: build\nIndex -> Search\ngroup Preparation (one time only): Convert, Index',
  LR: 'Top -> Worker\nClient -> Gateway: HTTPS\nGateway -> Worker\nWorker -> DB\ngroup A very long backend group name here: Gateway, Worker',
  RL: 'Top -> Worker\nClient -> Gateway: HTTPS\nGateway -> Worker\nWorker -> DB\ngroup A very long backend group name here: Gateway, Worker',
};
// The right-to-left TB case is written in Hebrew, so the name is measured and anchored as on a real page.
const CROWDED_HE_TB = 'קובץ PDF -> pdf_to_text.py: טקסט בסדר קריאה\npdf_to_text.py -> אינדקס: brainrag index\nאינדקס -> חיפוש\ngroup הכנה (פעם אחת): pdf_to_text.py, אינדקס';

for (const [rankdir, text] of Object.entries(CROWDED)) {
  for (const dir of ['ltr', 'rtl']) {
    test(`flow: a group name stays clear of edges and nodes (${rankdir}, ${dir})`, () => {
      const svg = render('flow', dir === 'rtl' && rankdir === 'TB' ? CROWDED_HE_TB : text, rankdir, dir);
      assert.deepEqual(labelClashes(svg, dir), []);
      // The name stays inside its box.
      const [bx, , bw] = svg.match(/<rect class="am-cluster" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/).slice(1).map(Number);
      const x = Number(svg.match(/<text class="am-cluster-label" x="([\d.]+)"/)[1]);
      assert.ok(x >= bx && x <= bx + bw);
    });
  }
}

for (const dir of ['ltr', 'rtl']) {
  test(`flow: two crowded groups side by side both find a clear place (${dir})`, () => {
    const svg = render('flow', 'A -> B\nA -> C\nB -> D\nC -> D\ngroup Left side group label: B\ngroup Right side group label: C', 'TB', dir);
    const labels = [...svg.matchAll(/<text class="am-cluster-label"[^>]*>/g)];
    assert.equal(labels.length, 2);
    for (const which of [0, 1]) assert.deepEqual(labelClashes(svg, dir, which), []);
  });
}

test('flow: a group name that is already clear stays in the top left corner', () => {
  const svg = render('flow', 'A -> B\nB -> C\ngroup G: B, C');
  const [bx, by] = svg.match(/<rect class="am-cluster" x="([\d.]+)" y="([\d.]+)"/).slice(1).map(Number);
  const [lx, ly] = svg.match(/<text class="am-cluster-label" x="([\d.]+)" y="([\d.]+)"/).slice(1).map(Number);
  assert.deepEqual([Math.round(lx - bx), Math.round(ly - by)], [8, 14]);
});

test('flow: on a right-to-left page a group name that is already clear stays in the top right corner', () => {
  const svg = render('flow', 'A -> B\nB -> C\ngroup G: B, C', 'TB', 'rtl');
  const [bx, by, bw] = svg.match(/<rect class="am-cluster" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/).slice(1).map(Number);
  const [lx, ly] = svg.match(/<text class="am-cluster-label" x="([\d.]+)" y="([\d.]+)"/).slice(1).map(Number);
  assert.deepEqual([Math.round(bx + bw - lx), Math.round(ly - by)], [8, 14]);
});

// Wrapping by script (issue #85): a Korean label breaks at its spaces, and a Thai one inside the node budget, which is 150 for flow.
const textLines = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

test('flow: a Korean label breaks at a space, not inside a word', () => {
  assert.deepEqual(textLines(render('flow', '데이터베이스 연결을 확인하고 재시도합니다')), ['데이터베이스 연결을', '확인하고 재시도합니다']);
});

test('flow: a Thai label wraps inside the node budget instead of one wide line', () => {
  const lines = textLines(render('flow', 'ตรวจสอบการเชื่อมต่อฐานข้อมูลแล้วลองอีกครั้ง'));
  assert.ok(lines.length > 1);
  for (const l of lines) assert.ok(measure(l, 13) <= 150, `line too wide: ${l}`);
});

// ── flow: a literal \n forces a line break (issue #347) ──
// Mermaid-trained agents write `[Scan job\nAutoSignUpScanJob]`; the backslash and the n were drawn as text.
const BR = '\\n';

test('flow: a literal \\n in a node label draws one line per part in every shape', () => {
  const cases = {
    rect: `[Scan job${BR}AutoSignUpScanJob]`,
    round: `(Scan job${BR}AutoSignUpScanJob)`,
    diamond: `{Scan job${BR}AutoSignUpScanJob}`,
    db: `[(Scan job${BR}AutoSignUpScanJob)]`,
    bare: `Scan job${BR}AutoSignUpScanJob`,
  };
  for (const [shape, node] of Object.entries(cases)) {
    const svg = render('flow', `${node} -> Done`);
    const lines = textLines(svg);
    assert.deepEqual(lines.slice(0, 2), ['Scan job', 'AutoSignUpScanJob'], shape);
    assert.ok(!lines.some((line) => line.includes(BR)), `${shape}: no literal backslash-n in the text`);
    assert.match(svg, new RegExp(`am-node--${shape === 'bare' ? 'rect' : shape}`), shape);
  }
});

test('flow: a literal \\n in an edge label draws one line per part', () => {
  const svg = render('flow', `A -> B: first line${BR}second line`);
  const lines = textLines(svg);
  assert.deepEqual(lines, ['first line', 'second line', 'A', 'B']);
  assert.ok(!lines.some((line) => line.includes(BR)), 'no literal backslash-n in the text');
  assert.ok(Number(svg.match(/<g class="am-edge-label"><rect[^>]*height="([\d.]+)"/)[1]) > 18, 'the label box holds both lines');
});

test('flow: a long forced edge-label part wraps inside the 240px budget', () => {
  const svg = render('flow', `A -> B: ${'long '.repeat(40).trim()}${BR}Short`);
  const width = Number(svg.match(/<g class="am-edge-label"><rect[^>]*width="([\d.]+)"/)[1]);
  assert.ok(width <= 250, `edge label width ${width} exceeds the 240px wrap limit plus 10px padding`);
});

test('flow: a multiline edge label stays clear of every node', () => {
  const svg = render('flow', `A -> B: first line${BR}second line${BR}third line\nB -> C\ngroup G: A, B`, 'LR');
  assert.deepEqual(edgeLabelNodeClashes(svg), []);
});

test('flow: each forced line still wraps by width, and the node grows by the extra lines', () => {
  const long = 'long '.repeat(40).trim();
  const lines = textLines(render('flow', `[${long}${BR}Short] -> Done`));
  const wrapped = lines.slice(0, lines.indexOf('Short'));
  assert.ok(wrapped.length > 1);
  for (const line of wrapped) assert.ok(measure(line, 13) <= 150, `line too wide: ${line}`);
  const height = (svg) => Number(svg.match(/<rect class="am-node-shape"[^>]*height="([\d.]+)"/)[1]);
  assert.ok(height(render('flow', `[Short${BR}Short] -> Done`)) > height(render('flow', 'Short -> Done')));
});

test('flow: the same \\n node text on two lines is one node', () => {
  const label = `Scan job${BR}AutoSignUpScanJob`;
  const source = `[${label}] -> First\n[${label}] -> Second`;
  const model = parseFlow(source);
  assert.deepEqual([...model.nodes.keys()], [label, 'First', 'Second']);
  const svg = render('flow', source);
  assert.equal((svg.match(/class="am-node /g) || []).length, 3);
});

test('sequence: Korean and Thai messages wrap the same way', () => {
  assert.deepEqual(textLines(render('sequence', 'A -> B: 데이터베이스 연결을 확인하고 재시도합니다')), ['A', 'B', '데이터베이스 연결을 확인하고', '재시도합니다']);
  const thai = textLines(render('sequence', 'A -> B: ตรวจสอบการเชื่อมต่อฐานข้อมูลแล้วลองอีกครั้ง'));
  for (const l of thai) assert.ok(measure(l, 13) <= 240, `line too wide: ${l}`);
});

// ── er ──
const ER = '*User\n  id PK\n  email string UK\nOrder\n  id PK\n  user_id FK -> User\nUser 1--* Order: places';
const erThrows = (text) => {
  try {
    parseEr(text);
    return null;
  } catch (e) {
    return e;
  }
};
const endGroups = (svg) => [...svg.matchAll(/<g class="am-er-end[^"]*">([\s\S]*?)<\/g>/g)].map((m) => m[1]);

test('parseEr: entities, fields with an optional type and key, both relationship forms', () => {
  const m = parseEr(ER);
  assert.deepEqual([...m.entities.keys()], ['User', 'Order']);
  assert.equal(m.entities.get('User').hi, true);
  assert.equal(m.entities.get('Order').hi, false);
  assert.deepEqual(m.entities.get('User').fields, [
    { name: 'id', type: '', marker: 'PK', ref: null, line: 2 },
    { name: 'email', type: 'string', marker: 'UK', ref: null, line: 3 },
  ]);
  assert.deepEqual(m.entities.get('Order').fields[1], { name: 'user_id', type: '', marker: 'FK', ref: 'User', line: 6 });
  assert.deepEqual(m.written, [{ from: 'User', fromCard: '1', to: 'Order', toCard: '*', label: 'places', line: 7 }]);
});

test('er: a FK field implies the many-to-one relationship, and a written line replaces it', () => {
  const implied = relationships(parseEr('Order\n  id PK\n  user_id FK -> User\nUser\n  id PK'));
  assert.deepEqual(implied.map((r) => [r.from, r.fromCard, r.to, r.toCard]), [['Order', '*', 'User', '1']]);
  const replaced = relationships(parseEr('Order\n  user_id FK -> User\nUser\n  id PK\nUser 1--* Order: places'));
  assert.equal(replaced.length, 1);
  assert.deepEqual([replaced[0].from, replaced[0].to, replaced[0].label], ['User', 'Order', 'places']);
});

test('er: two relationships from one entity keep the order of the entities they end at', () => {
  const src = 'P\nQ\nM\nX\nY\nZ\nP 1--* M\nQ 1--* M\nP 1--* X\nQ 1--* Y\nX 1--* Z\nY 1--* Z';
  for (const dir of ['LR', 'RL', 'TB', 'BT']) assert.equal(crossings(render('er', src, dir), 6), 0, dir);
});

test('er: draws a box per entity with its fields, and an end per cardinality', () => {
  const svg = render('er', ER);
  assert.match(svg, /^<figure class="am-diagram am-er">/);
  assert.equal((svg.match(/class="am-node am-node--er/g) || []).length, 2);
  assert.match(svg, /class="am-node am-node--er am-node--hi" data-key="User"/);
  assert.match(svg, />email string</);
  assert.equal((svg.match(/class="am-er-key[^"]*"/g) || []).length, 4);
  assert.equal((endGroups(svg).length), 2);
  assert.match(svg, /class="am-edge-label"[\s\S]*>places</);
});

test('er: each cardinality draws its own end', () => {
  const end = (card) => endGroups(render('er', `A\nB\nA ${card}--1 B`))[1];
  assert.equal((end('1').match(/<line/g) || []).length, 1);
  assert.equal((end('0..1').match(/<circle/g) || []).length, 1);
  assert.equal((end('*').match(/<line/g) || []).length, 3);
  assert.equal((end('1..*').match(/<line/g) || []).length, 4);
});

test('er: a Mermaid relationship, a field before any entity and a bad FK are errors', () => {
  assert.match(erThrows('  id PK').message, /must follow an entity/);
  assert.match(erThrows('User\n  id PK -> Order').message, /only a FK field/);
  assert.match(erThrows('User\n  x -> Order').message, /only a FK field/);
  assert.match(erThrows('User\n  id FK ->').message, /write the entity a field points at/);
  assert.match(erThrows('User\n  id PK int').message, /must be the last word before/);
  assert.match(erThrows('User\nUser').message, /written twice/);
  assert.equal(erThrows('   ').message, 'an entity relationship diagram needs at least one entity (a line at column 0)');
});

test('er: a name a field or a relationship does not name is an error, not a broken drawing', () => {
  const fk = erThrows('Order\n  user_id FK -> Usr');
  assert.match(fk.message, /no entity "Usr"; write it at column 0/);
  assert.equal(fk.line, 2);
  assert.match(erThrows('User\nOrder\nUser 1--* Ordr').message, /no entity "Ordr"; write it at column 0/);
  assert.equal(erThrows('Order\n  user_id FK -> User\nUser\n  id PK\nUser 1--* Order'), null, 'a name that exists parses');
});

test('er: a Mermaid line is an error that shows the line to write instead', () => {
  assert.match(erThrows('USER ||--o{ ORDER : places').message, /is Mermaid syntax; write USER 1--\* ORDER: places/);
  assert.match(erThrows('USER }|..|{ ORDER').message, /write USER 1\.\.\*--1\.\.\* ORDER/);
  assert.match(erThrows('USER |o--|| ORDER').message, /write USER 0\.\.1--1 ORDER/);
  assert.match(erThrows('USER {').message, /is not an entity of this component/);
  assert.match(erThrows('}').message, /is not an entity of this component/);
});

test('er: two FK fields to one entity draw two relationships, and a written line replaces both', () => {
  const body = 'Order\n  billing_id FK -> Address\n  shipping_id FK -> Address\nAddress\n  id PK';
  assert.deepEqual(relationships(parseEr(body)).map((rel) => [rel.from, rel.to, rel.line]), [['Order', 'Address', 2], ['Order', 'Address', 3]]);
  assert.equal((render('er', body).match(/<path class="am-edge"/g) || []).length, 2);
  const written = relationships(parseEr(`${body}\nOrder *--1 Address: billed`));
  assert.equal(written.length, 1);
  assert.equal(written[0].label, 'billed');
});

test('er: a field that points at its own entity draws a loop that stays inside the drawing', () => {
  const svg = render('er', 'Employee\n  id PK\n  manager_id FK -> Employee');
  assert.doesNotMatch(svg, /NaN/);
  const [, left, width] = svg.match(/class="am-node-shape" x="([\d.-]+)" y="[\d.-]+" width="([\d.-]+)"/).map(Number);
  const right = left + width;
  const loop = svg.match(/<path class="am-edge" d="M([\d.]+),([\d.]+) C([\d.]+),[\d.]+ ([\d.]+),[\d.]+ ([\d.]+),([\d.]+)"/).map(Number);
  const view = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
  assert.ok(Math.abs(loop[1] - right) < 0.2, 'the loop starts on the right edge of the box');
  assert.ok(loop[3] > right, 'and bulges outside it');
  assert.ok(loop[3] === loop[4], 'out and back with the same control point');
  assert.ok(view[1] >= loop[3] + 6, 'the drawing is wide enough to hold the loop');
  assert.equal((svg.match(/class="am-er-end/g) || []).length, 2, 'both ends of the self-reference are drawn');
  // Two self-references of one entity take their own distance, so both stay visible.
  const both = render('er', 'Employee\n  manager_id FK -> Employee\n  mentor_id FK -> Employee');
  const outs = [...both.matchAll(/<path class="am-edge" d="M[\d.]+,[\d.]+ C([\d.]+),/g)].map((m) => Number(m[1]));
  assert.equal(outs.length, 2);
  assert.ok(outs[1] > outs[0], 'the second loop goes farther out');
});

test('er: a box fits its widest field at the size the field renders, and a highlighted one is measured bold', () => {
  const field = 'shipping_address_reference bigint';
  const svg = render('er', `*Address\n  ${field} UK\nPlain\n  ${field} UK`);
  const boxes = [...svg.matchAll(/class="am-node-shape" x="([\d.-]+)" y="[\d.-]+" width="([\d.-]+)"/g)].map((m) => Number(m[2]));
  assert.equal(boxes.length, 2);
  // 11px of padding on each side, then the 12px gap the FK/UK marker leaves; the fields render at 12px because the size
  // is set in the style attribute, which the stylesheet cannot override.
  const fits = (width, bold) => 11 + measure('shipping_address_reference', 12, { bold }) + 12 + measure('UK', 11, { mono: true, bold }) <= width - 11;
  assert.match(svg, /class="am-er-field am-node-text" style="font-size:12px"/);
  assert.ok(fits(boxes[0], true), 'the highlighted entity is measured with bold text');
  assert.ok(fits(boxes[1], false));
  assert.ok(boxes[0] > boxes[1], 'bold text needs a wider box');
});

test('er: the canvas is finite and holds what is drawn, parallel edges and their labels included', () => {
  const bodies = [
    'Order\n  billing_id FK -> Address\n  shipping_id FK -> Address\nAddress\n  id PK',
    'A\nB\nA 0..1--* B: many',
    'Employee\n  manager_id FK -> Employee\n  mentor_id FK -> Employee',
    'A\n  id PK\n  self_id FK -> A\nA 1--1..* A: again',
  ];
  for (const body of bodies) {
    const svg = render('er', body);
    assert.doesNotMatch(svg, /NaN/, body);
    const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
    assert.ok(Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0, `a finite canvas: ${w}x${h}`);
    // The drawing may carry a shift that keeps the origin at 0; every point still has to land inside the canvas.
    const shift = svg.match(/transform="translate\(([\d.-]+),([\d.-]+)\)"/);
    const [dx, dy] = shift ? [Number(shift[1]), Number(shift[2])] : [0, 0];
    for (const m of svg.matchAll(/<path class="am-edge" d="M([\d.]+),([\d.]+)/g)) {
      const [x, y] = [Number(m[1]) + dx, Number(m[2]) + dy];
      assert.ok(x >= 0 && x <= w && y >= 0 && y <= h, `a path starts inside the canvas: ${x},${y} of ${w}x${h}`);
    }
    for (const m of svg.matchAll(/<rect class="am-node-shape" x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g)) {
      const [, x, y, bw, bh] = m.map(Number);
      assert.ok(x + dx >= 0 && y + dy >= 0 && x + bw + dx <= w && y + bh + dy <= h, 'a box is inside the canvas');
    }
    for (const m of svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="18"/g)) {
      const [, x, y, bw] = m.map(Number);
      assert.ok(x + dx >= 0 && x + bw + dx <= w, 'an edge label is inside the canvas');
    }
  }
});

test('er: video mode gives every entity and relationship its own step', () => {
  const svg = COMPONENTS.get('er').render(ER, { args: '', uid: () => 'u1', video: true });
  assert.match(svg, /class="am-node am-node--er am-node--hi" data-key="User" data-step="0"/);
  assert.match(svg, /class="am-node am-node--er" data-key="Order" data-step="1"/);
  assert.match(svg, /<g data-step="2">/);
});

// ── er on a right-to-left page ──
const erDir = (text, args, dir) => COMPONENTS.get('er').render(text, { args, uid: () => 'u1', ui: {}, dir });
const boxes = (svg) => [...svg.matchAll(/class="am-node-shape" x="([\d.-]+)" y="[\d.-]+" width="([\d.-]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
// The x of the text with this content, ignoring the left-to-right isolate marks (U+2066, U+2069) svgLine adds.
const textX = (svg, content) => Number(svg.match(new RegExp(`<text [^>]*? x="([\\d.-]+)"[^>]*>(?:\\u2066)?${content}(?:\\u2069)?</text>`))[1]);

test('er: a right-to-left page draws the mirror image, with direction="rtl" on the svg', () => {
  const ltr = erDir(ER, 'LR', 'ltr');
  const rtl = erDir(ER, 'LR', 'rtl');
  assert.equal(erDir(ER, 'LR', undefined), ltr, 'no page direction renders as before');
  assert.doesNotMatch(ltr, /direction=/);
  assert.match(rtl, /<svg [^>]*direction="rtl"/);
  const [a, b] = [boxes(ltr), boxes(rtl)];
  const [w] = viewBox(rtl);
  assert.equal(b.length, a.length);
  a.forEach(([x, width], i) => {
    assert.equal(b[i][1], width, 'the box keeps its width');
    // The viewBox rounds the drawing width up, so the mirror image is within one pixel.
    assert.ok(Math.abs(b[i][0] + width - (w - x)) <= 1, `box ${i} is the mirror image`);
  });
  assert.ok(a[0][0] < a[1][0] && b[0][0] > b[1][0], 'LR runs right to left');
});

test('er: on a right-to-left page a field name sits at the right edge of its box and the key marker at the left one', () => {
  const body = 'משתמש\n  id PK\nהזמנה\n  user_id FK -> משתמש';
  const ltr = erDir(body, '', 'ltr');
  const rtl = erDir(body, '', 'rtl');
  assert.deepEqual(boxes(rtl).map(([, width]) => width), boxes(ltr).map(([, width]) => width), 'the box width does not depend on the direction');
  const [left, width] = boxes(rtl)[1];
  // The svg's direction turns text-anchor "start" into the right end of the text: the name runs left from the right edge,
  // the marker (anchor "end") runs right from the left edge.
  assert.equal(textX(rtl, 'user_id'), left + width - 11);
  assert.equal(textX(rtl, 'FK'), left + 11);
  assert.equal(textX(rtl, 'הזמנה'), left + width - 11);
  assert.match(rtl, /\u2066user_id\u2069/, 'a Latin field name is isolated left to right so it stays inside the box');
  const [l, w] = boxes(ltr)[1];
  assert.equal(textX(ltr, 'user_id'), l + 11);
  assert.equal(textX(ltr, 'FK'), l + w - 11);
});

test('er: on a right-to-left page a self-reference loops out of the left side and stays inside the drawing', () => {
  const body = 'Employee\n  id PK\n  manager_id FK -> Employee\nEmployee 0..1--* Employee: reports to';
  const rtl = erDir(body, '', 'rtl');
  assert.doesNotMatch(rtl, /NaN/);
  const [left] = boxes(rtl)[0];
  const loop = rtl.match(/<path class="am-edge" d="M([\d.-]+),([\d.-]+) C([\d.-]+),[\d.-]+ ([\d.-]+),[\d.-]+ ([\d.-]+),([\d.-]+)"/).map(Number);
  assert.ok(Math.abs(loop[1] - left) < 0.2, 'the loop starts on the left edge of the box');
  assert.ok(loop[3] < left, 'and bulges outside it');
  assert.equal(loop[3], loop[4], 'out and back with the same control point');
  const label = rtl.match(/<g class="am-edge-label"><rect x="([\d.-]+)" y="[\d.-]+" width="([\d.-]+)"/).slice(1).map(Number);
  // The drawing is shifted so that its leftmost point lands on the margin.
  const shift = Number(rtl.match(/<g transform="translate\(([\d.-]+),/)?.[1] ?? 0);
  assert.ok(label[0] + shift >= 0, 'the drawing is wide enough to hold the loop and its label');
  assert.ok(label[0] + label[1] < loop[3], 'the label lies beyond the loop');
  assert.ok(left + boxes(rtl)[0][1] + shift <= viewBox(rtl)[0], 'and the box fits on the right');
  // The end marks are drawn outside the left border.
  const ends = [...rtl.matchAll(/<g class="am-er-end am-edge">(.*?)<\/g>/g)];
  assert.equal(ends.length, 2);
  for (const [, marks] of ends) for (const m of marks.matchAll(/(?:x1|x2|cx)="([\d.-]+)"/g)) assert.ok(Number(m[1]) <= left + 0.01);
});

test('er: in LR and RL a self-reference loops below its box, clear of the edge to the next entity and its label', () => {
  const body = '*Employee\n  id PK\n  manager_id FK -> Employee\n  mentor_id FK -> Employee\nOrder\n  id PK\n  employee_id FK -> Employee\nEmployee 1--* Order: places\nEmployee 0..1--* Employee: reports to\nEmployee *--1 Employee: mentored by';
  const num = (list) => list.map(Number);
  for (const [args, dir] of [['LR', 'ltr'], ['LR', 'rtl'], ['RL', 'ltr']]) {
    const svg = erDir(body, args, dir);
    assert.doesNotMatch(svg, /NaN/);
    const [, sx, sy] = svg.match(/<g transform="translate\(([\d.-]+),([\d.-]+)\)"/) ?? [0, 0, 0];
    const [w, h] = viewBox(svg);
    const box = svg.match(/data-key="Employee"[^>]*><rect class="am-node-shape" x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/).slice(1).map(Number);
    const bottom = box[1] + box[3];
    const loops = [...svg.matchAll(/<path class="am-edge" d="M([\d.-]+),([\d.-]+) C([\d.-]+),([\d.-]+) ([\d.-]+),([\d.-]+) ([\d.-]+),([\d.-]+)"/g)].map((m) => num(m.slice(1)));
    assert.equal(loops.length, 2, `${args} ${dir}: both self-references are drawn`);
    for (const [x1, y1, cx1, cy1, cx2, cy2, x2, y2] of loops) {
      assert.ok([y1, cy1, cy2, y2].every((y) => y >= bottom - 0.01), `${args} ${dir}: the loop lies below the box`);
      assert.ok(Math.abs(y1 - bottom) < 0.2 && Math.abs(y2 - bottom) < 0.2, 'with both ends on the bottom edge');
      assert.ok([x1, cx1, cx2, x2].every((x) => x >= box[0] && x <= box[0] + box[2]), 'under the box');
      assert.ok(cy1 + Number(sy) <= h && x1 + Number(sx) >= 0 && x2 + Number(sx) <= w, 'and inside the viewBox');
    }
    assert.ok(loops[1][3] > loops[0][3] + 18, 'the second loop goes farther down, below the first one\'s label');
    const labels = [...svg.matchAll(/<g class="am-edge-label"><rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g)].map((m) => num(m.slice(1)));
    assert.equal(labels.length, 3);
    labels.forEach(([x, y, lw, lh]) => assert.ok(y + Number(sy) >= 0 && y + lh + Number(sy) <= h && x + Number(sx) >= 0 && x + lw + Number(sx) <= w, 'a label lies inside the viewBox'));
    labels.forEach((a, i) => labels.slice(i + 1).forEach((b, j) => {
      const apart = a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1];
      assert.ok(apart, `${args} ${dir}: labels ${i} and ${i + j + 1} do not overlap`);
    }));
  }
});

test('er: in LR the room under a box for its loops keeps them clear of the other entities, and edges still end on the box', () => {
  const body = 'Customer\n  id PK\nEmployee\n  id PK\n  manager_id FK -> Employee\nInvoice\n  id PK\nOrder\n  id PK\n  customer_id FK -> Customer\n  employee_id FK -> Employee\n  invoice_id FK -> Invoice\nEmployee 0..1--* Employee: reports to';
  for (const dir of ['ltr', 'rtl']) {
    const svg = erDir(body, 'LR', dir);
    assert.doesNotMatch(svg, /NaN/);
    const all = Object.fromEntries([...svg.matchAll(/data-key="(\w+)"[^>]*><rect class="am-node-shape" x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g)].map((m) => [m[1], m.slice(2).map(Number)]));
    const [x, y, w, h] = all.Employee;
    const others = Object.entries(all).filter(([name]) => name !== 'Employee').map(([, box]) => box);
    const apart = (a, b) => a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1];
    // What the loop draws: its path, its two end marks and the label, as one bounding box under the Employee box.
    const loop = svg.match(/<path class="am-edge" d="M([\d.-]+),([\d.-]+) C([\d.-]+),([\d.-]+) ([\d.-]+),([\d.-]+) ([\d.-]+),([\d.-]+)"/).slice(1).map(Number);
    assert.ok(loop[3] > y + h, `${dir}: the loop lies below the Employee box`);
    const label = svg.match(/<g class="am-edge-label"><rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/).slice(1).map(Number);
    const hang = [Math.min(label[0], x), y + h, Math.max(label[0] + label[2], x + w) - Math.min(label[0], x), label[1] + label[3] - (y + h)];
    assert.ok(hang[3] > 0);
    for (const box of others) assert.ok(apart(hang, box), `${dir}: the loop and its label do not touch another entity`);
    // Every end of an edge between two entities lies on the border of a drawn box, within 1px.
    const onBorder = ([px, py]) => Object.values(all).some(([bx, by, bw, bh]) => {
      const inside = px >= bx - 1 && px <= bx + bw + 1 && py >= by - 1 && py <= by + bh + 1;
      const inner = px > bx + 1 && px < bx + bw - 1 && py > by + 1 && py < by + bh - 1;
      return inside && !inner;
    });
    const edges = [...svg.matchAll(/<path class="am-edge" d="(M[^"]*L[^"C]*)"/g)].map((m) => m[1].match(/[\d.-]+,[\d.-]+/g).map((p) => p.split(',').map(Number)));
    assert.equal(edges.length, 3);
    for (const points of edges) assert.ok(onBorder(points[0]) && onBorder(points.at(-1)), `${dir}: an edge ends on a box border`);
  }
});
