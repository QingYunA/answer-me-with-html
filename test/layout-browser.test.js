// Browser seam for the photo-wall layout (spec #50, ticket #52): render sheet pages with the CLI, open them in headless Chrome
// and check what a reader sees. Slow and needs Chrome, so it runs only with AM_E2E=1 (CI job `video`) and skips without Chrome.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connect, devtoolsUrl, findChrome } from '../src/video/export.js';
import { renderDoc } from '../src/render.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = findChrome();
const SKIP = process.env.AM_E2E !== '1'
  ? 'set AM_E2E=1 to run the browser layout tests'
  : !CHROME ? 'no Chrome found (set AM_CHROME)' : typeof WebSocket === 'undefined' ? 'needs Node 22 (built-in WebSocket)' : false;

const DESKTOP = 1440;
const TABLET = 1000;
const PHONE = 390;
const A4_PORTRAIT = 794; // CSS px: A4 at 96 dpi, before margins
const BAND_RATIO = 1.25; // diagrams on one page differ in scale by at most this (see BAND_RATIO in src/runtime/layout-plan.js)
const SCALE_TOLERANCE = 0.03; // the browser rounds widths to whole pixels
const BUDGET_MS = 1000; // generous: a re-layout takes well under 300 ms on a developer laptop
const RESIZE_DELAY_MS = 150; // the page script waits this long after the last resize before it lays out (RESIZE_DELAY in layout-dom.js)

const filler = (id, n) => `## ${id} 说明${n}\n这一段是普通文字，用来和其他面板排成一行，长度适中，换行后大约占四五行。这一段是普通文字，用来和其他面板排成一行。\n`;
const fillerEn = (id, n) => `## ${id} Note ${n}\nThis panel is plain text. It sits in a row with other panels and wraps to a few lines. It is here to give the planner something to balance.\n`;

const STRESS = {
  'wide-table.zh': `---
title: 宽表压力测试
cols: 3
---
## A 方案对比
| 方案 | 做法 | 适用场景 |
|---|---|---|
| 先拆分再合并 | 把大任务拆成多个小任务，各自完成之后再统一合并回主分支 | 团队人数较多，任务之间依赖较少，需要并行推进的项目 |
| 持续集成 | 每次提交都自动构建并运行全部测试，失败时立即通知提交者 | 代码变动频繁，需要尽早发现问题的项目 |
| 功能开关 | 新功能默认关闭，上线后逐步对部分用户开启，出问题时一键关闭 | 风险较高、需要灰度发布的功能 |

${filler('B', 1)}
${filler('C', 2)}
${filler('D', 3)}`,
  'wide-table.en': `---
title: Wide table stress test
cols: 3
lang: en
---
## A Options
| Option | How it works | When to use it |
|---|---|---|
| Split, then merge | Cut a large task into small tasks, finish each one, and merge them back into the main branch together | Large teams, tasks with few dependencies, work that must run in parallel |
| Continuous integration | Every commit builds and runs the whole test suite, and a failure tells the author at once | Code that changes often and must be checked early |
| Feature flags | A new feature starts switched off, opens for a few users after release, and one switch turns it off again | Risky features that need a staged release |

${fillerEn('B', 1)}
${fillerEn('C', 2)}
${fillerEn('D', 3)}`,
  'narrow-diagrams.zh': `---
title: 窄图压力测试
cols: 3
---
## A 握手
\`\`\`flow
客户端 -> 服务器: 请求
服务器 -> 客户端: 应答
\`\`\`

## B 挥手
\`\`\`flow
主动方 -> 被动方: 关闭
被动方 -> 主动方: 确认
\`\`\`

${filler('C', 1)}
${filler('D', 2)}
${filler('E', 3)}`,
  'narrow-diagrams.en': `---
title: Narrow diagram stress test
cols: 3
lang: en
---
## A Open
\`\`\`flow
Client -> Server: request
Server -> Client: reply
\`\`\`

## B Close
\`\`\`flow
Sender -> Receiver: close
Receiver -> Sender: confirm
\`\`\`

${fillerEn('C', 1)}
${fillerEn('D', 2)}
${fillerEn('E', 3)}`,
  'mixed-diagrams.en': `---
title: Mixed diagram sizes stress test
cols: 3
lang: en
---
## A Many actors
\`\`\`sequence
participants: Browser, Gateway, Auth service, Orders service, Database
Browser -> Gateway: POST /orders
Gateway -> Auth service: check the token
Auth service -> Gateway: token is valid
Gateway -> Orders service: create the order
Orders service -> Database: insert one row
Database -> Orders service: done
Orders service -> Gateway: order created
Gateway -> Browser: 201 Created
\`\`\`

## B Short
\`\`\`flow
Ask -> Reply: answer
\`\`\`

${fillerEn('C', 1)}
## D Small states
\`\`\`flow LR
(A) -> B: go
B -> *C: stop
\`\`\`

## E Handshake
\`\`\`flow
Client -> Server: request
Server -> Client: reply
\`\`\`

${fillerEn('F', 2)}
${fillerEn('G', 3)}`,
  // Short cells in four columns beside a key-value grid: the table used to get about 96 px a column, one word per line.
  'short-table.en': `---
title: Narrow table
cols: 3
lang: en
---
## A What was tested {bare}
\`\`\`kv 3
Dry-run model: z-ai/glm-5.3
Problems: 10 (7 proven optimal, 3 best known)
Harness checks: 68 + 82, all passing
\`\`\`

## B How we got here
- The decision: no UI first, check whether the process helps at all.
- Four dry runs on GLM 5.3, two runs of the second arm stopped halfway.
- The key returns 401, the key itself is invalid, not only the balance.

## C What the dry runs showed
| Problem | Arm | Result | State |
|---|---|---|---|
| golomb-12 | plain loop | length 85, known optimum | warn likely recalled |
| golomb-12 | branch search | stopped after 22 events | no did not finish |
| circle-packing-26 | plain loop | 1.4746, 56% of record | ok within budget |
| circle-packing-26 rerun | plain loop | 99.76% of record | warn no headroom |

## D What not to start
Do not build the three screens. The decision waits for the kill test, and the dry runs show an open problem.

## E Next step
A new API key, then a full run: 10 problems by 2 arms by 3 seeds.
`,
};

// Drafts where the server pads or widens a panel's span (row filling, wide tables and diagrams): the padding is no hint from the author,
// so these panels must share rows instead of each taking a whole row.
const PADDED = {
  'padded-text.zh': `---
title: 四个短面板
cols: 3
---
${filler('A', 1)}
${filler('B', 2)}
${filler('C', 3)}
${filler('D', 4)}`,
  'padded-table.zh': `---
title: 短面板加宽表
cols: 3
---
## A 说明
这一段是普通文字，用来和宽表排在同一行。

## B 对比
| 方案 | 做法 | 场景 | 成本 | 风险 |
|---|---|---|---|---|
| 拆分 | 拆成小任务 | 人多 | 中 | 低 |
| 集成 | 每次提交构建 | 变动多 | 低 | 低 |`,
  'padded-diagram.en': `---
title: Short panel and a flow diagram
cols: 3
lang: en
---
## A Note
This panel is plain text. It shares a row with the diagram.

## B Pipeline
\`\`\`flow LR
(Idea) -> spec: write it
spec -> tickets: split it
tickets -> code: build it
\`\`\``,
};

const SCALED = `---
title: Scale 1.25
cols: 3
lang: en
---
## A Table
| Option | Result |
|---|---|
| Page text | grows |
| Drawing text | stays put |
| Drawing box | grows |

${fillerEn('B', 1)}

## C Pipeline
\`\`\`flow LR
(Idea) -> spec: write it
spec -> tickets: split it
tickets -> code: build it
\`\`\`
`;

// A plain page for the test whose grid width changes on every read, so the width the layout was planned for never holds.
// And a page with an image inside the grid, whose late load changes panel heights.
const UNSTABLE = {
  'unstable.en': `---
title: Unstable width
cols: 3
lang: en
---
${fillerEn('A', 1)}
${fillerEn('B', 2)}
${fillerEn('C', 3)}`,
  'image.en': `---
title: Image in a panel
cols: 3
lang: en
---
${fillerEn('A', 1)}
${fillerEn('B', 2)}
## C Image
\`\`\`html
<img alt="dot" width="20" height="20" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20'%3E%3Crect width='20' height='20'/%3E%3C/svg%3E">
\`\`\``,
  // Issue #474: a <style> fires load each time it is moved, and the layout moves panel G into a column (.am-col) at 1700 px.
  'style-in-column.en': `---
title: Style in a stacked panel
lang: en
---
## A chart
\`\`\`chart bar horizontal
       | s1 | s2 | s3
alpha  | 14 | 2 | 22
beta   | 20 | 1 | 19
gamma  | 4 | 3 | 2
delta  | 16 | 0 | 32
epsilon | 3 | 2 | 4
\`\`\`
- one
- two
- three

## B mapping
| item | source | relation |
|---|---|---|
| alpha | \`some_long_column_name_acc_m\`（149 列） | re-layout + columns |
| beta | none; \`chain_name\`, \`ENT_NAME\` filter | new board |
| gamma | growth / \`…growth_mode_category_fp\`（193 列） | rows to column groups |
| delta | item / \`task_pivot_base\`（long table） | pivot |
| epsilon | sku / \`sku_pivot_base\`（long table） | same |

## C wide table
| dimension | channel | cumulative | 1–12 | source column |
|---|---|---|---|---|
| item count | store | ok | no | \`offline_plus_o2o_project_cnt_acc_m\`；only two periods |
| item count | all / o2o | no | no | only store |
| sales | all / store | warn | ok | \`all_sales_amt_1-12m\`、\`offline_plus_o2o_sales_amt_1-12m\`，no cumulative |
| sales | offline / o2o | no | no | no absolute value; see \`offline/o2o_sales_amt\` |
| yoy | all / offline | ok | ok | \`*_growth_rate_yoy_acc_m\` + 1–12m |

## D wide table two
| group | cells | cumulative | monthly | source |
|---|---|---|---|---|
| sales ×4 channels | 8 | ok | ok | \`all/store/offline/o2o_sales_amt\` |
| yoy ×4 channels | 8 | ok | ok | same \`_growth_rate_yoy\` |
| contribution o2o | 2 | ok | ok | acc + 1–12 |
| contribution all / store | 4 | ok | no | only \`acc_m\` |
| contribution offline | 2 | no | no | none |

## E list
| sheet | column | verdict | note |
|---|---|---|---|
| item metric | status, rate, target | ok | pivot of long table |
| item metric | actual-2026 | no | only yoy rate stored |
| item metric | monthly average | warn | cumulative / months |

## F list
| sheet | format | derived | new |
|---|---|---|---|
| brief home | monthly sales | cumulative sales | cumulative yoy |
| brief mode | none | store cumulative | all channels |
| brief item | rate | status | none |

## G removed
\`\`\`html
<style>html{--zz:1}</style>
\`\`\`
- item one: distribution buckets.
- item two: similar-product yoy, 13 columns.
- item three: weights.

## H risks
- **Channel split changes the offline definition.**
- **Contribution denominator.** Formula is \`(cy−ly)/ly_all_mode\`.
- **Share denominator.** Platform total or category total.`,
};

// A status note that is one long word with no spaces, in a box narrower than the word. A table cell would grow to the word's width
// (the table wrapper then scrolls), so the box is a raw HTML block; the rule under test is on .am-status-text.
const LONG_STATUS = `---
title: Long status note
cols: 3
lang: en
---
## A Badge
\`\`\`html
<div id="narrow" style="width: 160px"><span class="am-status am-status--no"><span class="am-status-icon" aria-hidden="true">x</span><span class="am-status-text">https://example.com/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa</span></span></div>
\`\`\`

${fillerEn('B', 1)}
${fillerEn('C', 2)}
`;

const LONG_API = `---
title: Long API target
cols: 3
lang: en
---
## A Endpoint
\`\`\`api
GET /v1/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
response 200 User
  id string
\`\`\`

${fillerEn('B', 1)}
${fillerEn('C', 2)}
`;

// A forest of three trees whose labels hold long words (an IP, an email, a hash): the columns used to be narrower than the words.
const LONG_TREE = `---
title: Long tree labels
cols: 3
lang: en
---
## A Load
\`\`\`tree
Exit 1 · 216.36.88.169 | 2 pro100
  Home 2serein7z@163.com | pro100 · 7d 91% · schedulable
  Home 2 sriai666@163.com | pro100 · 7d 96% · schedulable
Exit 2 · 216.36.111.92 | 3 pro100
  3995719870@qq.com home 1 | pro100 · 7d 0% · schedulable
  732687813@qq.com | pro100 · 7d 31% · not schedulable
  token 0123456789abcdef0123456789abcdef0123456789abcdef | 0123456789abcdef0123456789abcdef0123456789abcdef
Exit 3 · 209.87.95.126 | 2 pro200
  cyanchan99@qq.com | pro200 · 7d 43% · schedulable
  cyanchan99@163.com | pro200 · 7d 47% · not schedulable
\`\`\`

${fillerEn('B', 1)}
${fillerEn('C', 2)}
`;

// `cols: 1` sheets: one panel, and three panels. Between the single-column and the two-column breakpoints they stay one column.
const ONE_COLUMN = {
  'one-column-single.en': `---
title: One column
cols: 1
lang: en
---
## A Panel
Some text.
`,
  'one-column-three.en': `---
title: One column, three panels
cols: 1
lang: en
---
${fillerEn('A', 1)}
${fillerEn('B', 2)}
${fillerEn('C', 3)}`,
};

// Everything the checks need, read in the page in one call. A "row" is the set of grid children with the same top edge.
const MEASURE = `(() => {
  const grid = document.querySelector('.am-grid');
  const box = (e) => e.getBoundingClientRect();
  const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
  const rows = [];
  for (const el of grid.children) {
    const r = box(el);
    let row = rows.find((x) => Math.abs(x.top - r.top) <= 1);
    if (!row) rows.push((row = { top: r.top, items: [] }));
    row.items.push({ width: r.width, bottom: r.bottom });
  }
  const clipped = [];
  for (const p of grid.querySelectorAll('.am-panel')) {
    if (p.scrollWidth > p.clientWidth + 1) clipped.push(p.id + ' (panel, wide)');
    if (p.scrollHeight > p.clientHeight + 1) clipped.push(p.id + ' (panel, tall)');
    for (const e of p.querySelectorAll('.am-table-wrap, .am-diagram, pre')) {
      if (e.scrollWidth > e.clientWidth + 1) clipped.push(p.id + ' (' + e.className + ' scrolls sideways)');
    }
  }
  const panels = [...grid.querySelectorAll('.am-panel')];
  const gridBox = box(grid);
  // Rendered scale of every panel that holds only a diagram (the planner controls those): rendered width / natural width.
  const diagramScales = panels.map((p) => {
    const body = p.querySelector(':scope > .am-panel-body');
    const svg = body && body.children.length === 1 ? body.querySelector(':scope > .am-diagram > svg') : null;
    return svg ? { id: p.id, scale: box(svg).width / Number(svg.getAttribute('width')) } : null;
  }).filter(Boolean);
  return {
    display: getComputedStyle(grid).display,
    gap,
    width: grid.clientWidth,
    rows,
    clipped,
    order: panels.map((p) => p.id),
    wrappers: [...grid.children].filter((e) => !e.classList.contains('am-panel')).length,
    panelWidths: panels.map((p) => box(p).width),
    pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    gridLeft: gridBox.left,
    diagramScales,
    gridOverflow: grid.scrollWidth - grid.clientWidth,
    // The justified layout is in place and fits the current container: every row adds up to the grid's width.
    settled: getComputedStyle(grid).display === 'flex' && rows.every((row) => Math.abs(row.items.reduce((sum, it) => sum + it.width, 0) + gap * (row.items.length - 1) - grid.clientWidth) <= 1),
  };
})()`;
const SETTLED = `(${MEASURE}).settled`;

let tmp;
let chrome;
let cdp;
let session;
const pages = [];
const special = {}; // drafts for the tests that need a page of their own, by name

const page = (method, params) => cdp.send(method, params, session);
const evaluate = async (expression) => {
  const r = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`page script error: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};
const setWidth = (width) => page('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
const waitFor = async (condition, what, timeout = 4000) => {
  const t0 = Date.now();
  for (;;) {
    const value = await evaluate(condition);
    if (value) return value;
    if (Date.now() - t0 > timeout) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
};
const open = async (file, width) => {
  await setWidth(width);
  const loaded = cdp.once('Page.loadEventFired');
  await page('Page.navigate', { url: pathToFileURL(file).href });
  await loaded;
  await evaluate('document.fonts.ready.then(() => true)');
};
const measure = () => evaluate(MEASURE);

before(() => {
  if (SKIP) return;
  tmp = mkdtempSync(join(tmpdir(), 'am-layout-'));
  const render = (src, name) => {
    const out = join(tmp, `${name}.html`);
    execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', src, '-o', out, '--no-open'], {
      env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: join(tmp, 'home') }, stdio: 'pipe',
    });
    const html = readFileSync(out, 'utf8');
    return { name, file: out, ids: [...html.matchAll(/<section class="am-panel[^"]*" id="(panel-[^"]+)"/g)].map((m) => m[1]) };
  };
  const examples = readdirSync(join(ROOT, 'examples'))
    .filter((f) => f.endsWith('.md') && !f.startsWith('video-') && !/^template: (doc|explorer)/m.test(readFileSync(join(ROOT, 'examples', f), 'utf8')))
    .map((f) => render(join(ROOT, 'examples', f), f.replace(/\.md$/, '')));
  mkdirSync(join(tmp, 'drafts'));
  const stress = Object.entries({ ...STRESS, ...PADDED }).map(([name, text]) => {
    const src = join(tmp, 'drafts', `${name}.md`);
    writeFileSync(src, text);
    return render(src, name);
  });
  pages.push(...examples, ...stress);
  for (const [name, text] of Object.entries(UNSTABLE)) {
    const src = join(tmp, 'drafts', `${name}.md`);
    writeFileSync(src, text);
    special[name] = render(src, name);
  }
  // A page rendered while the config asks for a larger text scale.
  const scaleConfig = join(tmp, 'home', 'config.json');
  mkdirSync(join(tmp, 'home'), { recursive: true });
  writeFileSync(scaleConfig, JSON.stringify({ scale: 1.25 }));
  const scaled = join(tmp, 'drafts', 'scale.en.md');
  writeFileSync(scaled, SCALED);
  special['scale.en'] = render(scaled, 'scale.en');
  rmSync(scaleConfig, { force: true });
  const longStatus = join(tmp, 'drafts', 'long-status.en.md');
  writeFileSync(longStatus, LONG_STATUS);
  special['long-status.en'] = render(longStatus, 'long-status.en');
  const longApi = join(tmp, 'drafts', 'long-api.en.md');
  writeFileSync(longApi, LONG_API);
  special['long-api.en'] = render(longApi, 'long-api.en');
  const longTree = join(tmp, 'drafts', 'long-tree.en.md');
  writeFileSync(longTree, LONG_TREE);
  special['long-tree.en'] = render(longTree, 'long-tree.en');
  for (const [name, text] of Object.entries(ONE_COLUMN)) {
    const src = join(tmp, 'drafts', `${name}.md`);
    writeFileSync(src, text);
    special[name] = render(src, name);
  }
});

const launch = async () => {
  chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(tmp, 'profile')}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
    '--force-device-scale-factor=1', `--window-size=${DESKTOP},900`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  cdp = await connect(await devtoolsUrl(chrome));
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId: session } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
  await page('Page.enable');
};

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
    // A leftover temp directory is not a test failure.
    console.warn(`Could not remove ${tmp}: ${e.message}`);
  }
});

// The laid-out page, as a reader sees it, must keep these invariants at any width above the single-column breakpoint.
function assertJustified(name, width, m, ids) {
  const where = `${name} @${width}px`;
  assert.equal(m.display, 'flex', `${where}: the grid is a flex container`);
  assert.deepEqual(m.order, ids, `${where}: panel order is unchanged`);
  assert.ok(m.rows.length >= 1);
  m.rows.forEach((row, i) => {
    const sum = row.items.reduce((s, it) => s + it.width, 0) + m.gap * (row.items.length - 1);
    assert.ok(Math.abs(sum - m.width) <= 1, `${where}: row ${i + 1} widths add up to ${m.width}px, got ${sum}px`);
    const bottoms = row.items.map((it) => it.bottom);
    assert.ok(Math.max(...bottoms) - Math.min(...bottoms) <= 1, `${where}: row ${i + 1} shares a bottom edge, got ${bottoms.join(', ')}`);
  });
  assert.deepEqual(m.clipped, [], `${where}: nothing overflows or is clipped`);
  assert.ok(m.pageOverflow <= 0, `${where}: the page does not scroll sideways`);
  assertScaleBand(where, m);
}

// Diagram-only panels on one page stay in one scale band.
function assertScaleBand(where, m) {
  if (m.diagramScales.length < 2) return;
  const scales = m.diagramScales.map((d) => d.scale);
  const ratio = Math.max(...scales) / Math.min(...scales);
  assert.ok(ratio <= BAND_RATIO + SCALE_TOLERANCE, `${where}: diagram scales ${scales.map((x) => x.toFixed(2)).join(', ')} differ by ${ratio.toFixed(2)}x (limit ${BAND_RATIO}x)`);
}

test('e2e: sheet pages lay out as justified rows at 1440 px, and a re-layout after a resize finishes within budget', { skip: SKIP, timeout: 180000 }, async () => {
  await launch();
  assert.ok(pages.length >= 6, 'examples and stress drafts rendered');
  for (const p of pages) {
    await open(p.file, DESKTOP);
    await waitFor(SETTLED, `${p.name} to lay out`);
    const m = await measure();
    assertJustified(p.name, DESKTOP, m, p.ids);
    // Time a forced resize: the script waits for the resize to settle, then plans and applies the new layout.
    const t0 = Date.now();
    await setWidth(DESKTOP - 120);
    await waitFor(`document.querySelector('.am-grid').clientWidth !== ${m.width} && ${SETTLED}`, `${p.name} to re-lay out`);
    const took = Date.now() - t0 - RESIZE_DELAY_MS;
    assertJustified(p.name, DESKTOP - 120, await measure(), p.ids);
    assert.ok(took < BUDGET_MS, `${p.name}: re-layout took about ${took} ms (budget ${BUDGET_MS} ms)`);
    console.log(`  re-layout ${p.name}: about ${took} ms, ${m.rows.length} rows, ${m.order.length} panels`);
  }
});

// Panels that sit alone in a row are only right when the author asked for it (these drafts have no span).
const itemsPerRow = (m) => m.rows.map((r) => r.items.length);

test('e2e: panels padded by the server share rows: four short panels, a short panel with a wide table or a diagram', { skip: SKIP, timeout: 120000 }, async () => {
  if (!cdp) await launch();
  const cases = [['padded-text.zh', DESKTOP], ['padded-table.zh', DESKTOP], ['padded-diagram.en', DESKTOP], ['padded-diagram.en', TABLET]];
  const alone = [];
  for (const [name, width] of cases) {
    const p = pages.find((x) => x.name === name);
    await open(p.file, width);
    await waitFor("document.querySelector('.am-grid').style.display === 'flex'", `${name} to lay out`);
    const m = await measure();
    assertJustified(name, width, m, p.ids);
    if (!itemsPerRow(m).every((n) => n >= 2)) alone.push(`${name} @${width}px: panels per row ${itemsPerRow(m).join(', ')} (widths ${m.panelWidths.map(Math.round).join(', ')})`);
  }
  assert.deepEqual(alone, [], 'every row has at least two panels');
});

test('e2e: resizing re-lays out the page, and a phone width restores one column', { skip: SKIP, timeout: 120000 }, async () => {
  if (!cdp) await launch();
  for (const name of ['tcp', 'wide-table.zh', 'narrow-diagrams.en']) {
    const p = pages.find((x) => x.name === name);
    assert.ok(p, `${name} page`);
    await open(p.file, DESKTOP);
    await waitFor(SETTLED, `${name} to lay out`);
    const wide = await measure();
    assertJustified(name, DESKTOP, wide, p.ids);

    await setWidth(TABLET);
    await waitFor(`document.querySelector('.am-grid').clientWidth !== ${wide.width} && ${SETTLED}`, `${name} to re-lay out at ${TABLET}px`);
    const tablet = await measure();
    assertJustified(name, TABLET, tablet, p.ids);

    await setWidth(PHONE);
    await waitFor("getComputedStyle(document.querySelector('.am-grid')).display === 'grid'", `${name} to restore the grid at ${PHONE}px`);
    const phone = await measure();
    assert.equal(phone.wrappers, 0, `${name}: no column wrappers on a phone`);
    assert.deepEqual(phone.order, p.ids);
    assert.ok(phone.panelWidths.every((w) => Math.abs(w - phone.width) <= 1), `${name}: one column on a phone, widths ${phone.panelWidths.join(', ')} in ${phone.width}px`);
    assert.ok(phone.rows.every((r) => r.items.length === 1), `${name}: one panel per row on a phone`);
    assert.ok(phone.pageOverflow <= 0, `${name}: the phone page does not scroll sideways`);

    await setWidth(DESKTOP);
    await waitFor("document.querySelector('.am-grid').style.display === 'flex'", `${name} to lay out again at ${DESKTOP}px`);
    assertJustified(name, DESKTOP, await measure(), p.ids);
  }
});

test('e2e: scale 1.25 grows page text, keeps the toolbar fixed, and no panel overflows', { skip: SKIP, timeout: 120000 }, async () => {
  if (!cdp) await launch();
  const p = special['scale.en'];
  assert.ok(p, 'the scaled page rendered');
  for (const width of [DESKTOP, TABLET, PHONE]) {
    await open(p.file, width);
    if (width > 760) await waitFor(SETTLED, `the scaled page to lay out at ${width}px`);
    const m = await measure();
    const fonts = await evaluate(`(() => ({
      body: getComputedStyle(document.body).fontSize,
      th: getComputedStyle(document.querySelector('.am-md th')).fontSize,
      toolbar: getComputedStyle(document.querySelector('.am-toolbar .am-btn')).fontSize,
    }))()`);
    assert.equal(fonts.body, '17.5px', `body text at ${width}px`);
    assert.equal(fonts.th, '13.75px', `th at ${width}px`);
    assert.equal(fonts.toolbar, '12px', `toolbar button at ${width}px`);
    const diagram = await evaluate(`(() => {
      const svg = document.querySelector('.am-diagram > svg[role="img"]'); // the drawing, not the expand button's icon
      const { width: w, height: h } = svg.viewBox.baseVal; // not a regex: in this template string a regex escape would lose its backslash
      return { width: Number(svg.getAttribute('width')), height: Number(svg.getAttribute('height')), w, h };
    })()`);
    assert.equal(diagram.width, Math.ceil(diagram.w * 1.25), `diagram width at ${width}px`);
    assert.equal(diagram.height, Math.ceil(diagram.h * 1.25), `diagram height at ${width}px`);
    assert.deepEqual(m.clipped.filter((x) => x.includes('(panel, wide)')), [], `no panel overflows at ${width}px`);
    assert.ok(m.pageOverflow <= 0, `the page does not scroll sideways at ${width}px`);
  }
});

// Print: the justified widths are tied to the screen width, so printing falls back to the plain grid (never a mix of both).
// Emulating print media tests the layout; Page.printToPDF checks that real printing goes through the same path.
const assertPrintLayout = (where, m, ids) => {
  assert.equal(m.display, 'grid', `${where}: the print layout is the plain grid`);
  assert.equal(m.wrappers, 0, `${where}: no column wrappers in print`);
  assert.deepEqual(m.order, ids, `${where}: panel order is unchanged in print`);
  assert.deepEqual(m.clipped, [], `${where}: no panel is clipped or overflows in print`);
  assert.ok(m.gridOverflow <= 0, `${where}: the grid does not overflow its box in print`);
  assert.ok(m.pageOverflow <= 0, `${where}: the printed page does not scroll sideways`);
  assert.ok(m.panelWidths.every((w) => w <= m.width + 1), `${where}: every panel fits the printed width ${m.width}px`);
};

test('e2e: printing restores the plain grid with complete panels, and screen layout comes back afterwards', { skip: SKIP, timeout: 180000 }, async () => {
  if (!cdp) await launch();
  for (const p of pages) {
    await open(p.file, DESKTOP);
    await waitFor(SETTLED, `${p.name} to lay out`);
    const wide = await measure();
    assertJustified(p.name, DESKTOP, wide, p.ids);

    await page('Emulation.setEmulatedMedia', { media: 'print' });
    await setWidth(A4_PORTRAIT);
    await waitFor("getComputedStyle(document.querySelector('.am-grid')).display === 'grid'", `${p.name} to switch to the print layout`);
    assertPrintLayout(`${p.name} (print, ${A4_PORTRAIT}px)`, await measure(), p.ids);

    await page('Emulation.setEmulatedMedia', { media: '' });
    await setWidth(DESKTOP);
    // Not just display: flex: a re-layout still pending from the print width can run once the media is screen again but before the
    // viewport is back, and leave flex rows planned for the A4 width until the resize lays the page out again.
    await waitFor(`document.querySelector('.am-grid').clientWidth === ${wide.width} && ${SETTLED}`, `${p.name} to lay out again after print`);
    assertJustified(p.name, DESKTOP, await measure(), p.ids);
  }

  // Real printing: Chrome prints the page (A4 portrait, 10 mm margins) and the script goes through its print path.
  for (const name of ['tcp', 'wide-table.zh', 'narrow-diagrams.en']) {
    const p = pages.find((x) => x.name === name);
    await open(p.file, DESKTOP);
    await waitFor(SETTLED, `${name} to lay out`);
    // This listener is added after the page script's own, so it runs after it: it records what the script left for the printer.
    await evaluate("window.__gridAtBeforePrint = []; addEventListener('beforeprint', () => window.__gridAtBeforePrint.push(getComputedStyle(document.querySelector('.am-grid')).display))");
    const { data } = await page('Page.printToPDF', { paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.4, marginBottom: 0.4, marginLeft: 0.4, marginRight: 0.4, printBackground: true });
    assert.equal(Buffer.from(data, 'base64').subarray(0, 5).toString(), '%PDF-', `${name}: Chrome produced a PDF`);
    assert.deepEqual(await evaluate('window.__gridAtBeforePrint'), ['grid'], `${name}: the page script had restored the grid when printing began`);
    await waitFor("document.querySelector('.am-grid').style.display === 'flex'", `${name} to lay out again after printing`);
    assertJustified(name, DESKTOP, await measure(), p.ids);
  }
});

// A cell of two or more words shown one word per line is the defect: a table panel needs the width its columns read well at.
const STACKED_CELLS = `[...document.querySelectorAll('.am-md td')].filter((td) => {
  const words = td.textContent.trim().split(/\\s+/).length;
  // Lines of text only: a box in the cell (the status badge is an inline flex box) starts above the text on its line,
  // and a glyph from a fallback font (the badge icon) may sit a pixel or two off the text beside it.
  const tops = [];
  const walker = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) if (r.width > 0) tops.push(Math.round(r.top));
  }
  const lines = tops.sort((a, b) => a - b).filter((top, i) => i === 0 || top - tops[i - 1] > 4).length;
  return words >= 2 && lines >= words;
}).map((td) => td.textContent.trim())`;

test('e2e: a table with short cells keeps its words together on wide screens, and print leaves no hole beside a wide panel', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  for (const name of ['short-table.en', 'wide-table.en']) {
    const p = pages.find((x) => x.name === name);
    for (const width of [DESKTOP, 1300]) {
      await open(p.file, width);
      await waitFor(SETTLED, `${name} to lay out`);
      assert.deepEqual(await evaluate(STACKED_CELLS), [], `${name} @${width}px: no cell shows one word per line`);
    }
  }
  const p = pages.find((x) => x.name === 'short-table.en');
  await open(p.file, DESKTOP);
  await waitFor(SETTLED, 'short-table.en to lay out');
  await page('Emulation.setEmulatedMedia', { media: 'print' });
  await setWidth(A4_PORTRAIT);
  await waitFor("getComputedStyle(document.querySelector('.am-grid')).display === 'grid'", 'the print layout');
  const widths = await evaluate("[...document.querySelectorAll('.am-grid > .am-panel')].map((el) => Math.round(el.getBoundingClientRect().width))");
  const grid = await evaluate("Math.round(document.querySelector('.am-grid').getBoundingClientRect().width)");
  assert.ok(widths.every((w) => Math.abs(w - grid) <= 1), `print: every panel takes the full row, got ${widths.join(', ')} of ${grid}`);
  await page('Emulation.setEmulatedMedia', { media: '' });
});

test('e2e: one long unbroken status note wraps inside its badge instead of sticking out', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const p = special['long-status.en'];
  for (const width of [DESKTOP, PHONE]) {
    await open(p.file, width);
    if (width > 760) await waitFor(SETTLED, `long-status.en to lay out at ${width}px`);
    const box = await evaluate(`(() => {
      const narrow = document.getElementById('narrow').getBoundingClientRect();
      const text = document.querySelector('.am-status-text').getBoundingClientRect();
      return { right: text.right - narrow.right, lines: Math.round(text.height / parseFloat(getComputedStyle(document.body).lineHeight)) };
    })()`);
    assert.ok(box.right <= 1, `@${width}px: the note ends inside its box, ${box.right}px past it`);
    assert.ok(box.lines >= 2, `@${width}px: the note wrapped onto more than one line`);
  }
});

test('e2e: a long API target wraps inside its panel instead of sticking out', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const p = special['long-api.en'];
  for (const width of [DESKTOP, PHONE]) {
    await open(p.file, width);
    if (width > 760) await waitFor(SETTLED, `long-api.en to lay out at ${width}px`);
    const box = await evaluate(`(() => {
      const panel = document.querySelector('.am-api-endpoint').closest('.am-panel');
      const target = document.querySelector('.am-api-endpoint > code').getBoundingClientRect();
      return { right: target.right - panel.getBoundingClientRect().right, overflow: panel.scrollWidth - panel.clientWidth };
    })()`);
    assert.ok(box.right <= 1, `@${width}px: the target ends inside its panel, ${box.right}px past it`);
    assert.equal(box.overflow, 0, `@${width}px: the panel does not scroll sideways`);
  }
});

test('e2e: long words in a tree wrap inside their box and column instead of running into the next one', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const p = special['long-tree.en'];
  for (const width of [PHONE, 880, DESKTOP]) {
    await open(p.file, width);
    if (width > 760) await waitFor(SETTLED, `long-tree.en to lay out at ${width}px`);
    // The text of every box, list item and note, measured as the text itself: a box's own rectangle does not grow with text that sticks out.
    const out = await evaluate(`(() => {
      const out = [];
      const walker = document.createTreeWalker(document.querySelector('.am-tree'), NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        const holder = node.parentElement.closest('.am-tree-box, .am-tree-list li');
        const range = document.createRange();
        range.selectNodeContents(node);
        const past = Math.max(...[...range.getClientRects()].map((r) => r.right)) - holder.getBoundingClientRect().right;
        if (past > 1) out.push(node.textContent.trim() + ' (' + Math.round(past) + 'px)');
      }
      const panel = document.querySelector('.am-tree').closest('.am-panel');
      return { out, panelOverflow: panel.scrollWidth - panel.clientWidth };
    })()`);
    assert.deepEqual(out.out, [], `@${width}px: text ends inside its box or list item`);
    assert.equal(out.panelOverflow, 0, `@${width}px: the panel does not scroll sideways`);
  }
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nColumns = "getComputedStyle(document.querySelector('.am-grid')).gridTemplateColumns.split(' ').length";
const plainGrid = (where, m, columns) => {
  assert.equal(m.display, 'grid', `${where}: the grid is the plain CSS grid`);
  assert.equal(m.wrappers, 0, `${where}: no column wrappers`);
  assert.equal(columns, 3, `${where}: three grid tracks`);
};

test('e2e: with JavaScript off the sheet keeps its CSS grid', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  await page('Emulation.setScriptExecutionDisabled', { value: true });
  try {
    for (const name of ['padded-text.zh', 'tcp']) {
      const p = pages.find((x) => x.name === name);
      await open(p.file, DESKTOP);
      await sleep(300); // longer than the script's resize delay, in case anything still ran
      const m = await measure();
      plainGrid(`${name} (no JavaScript)`, m, await evaluate(nColumns));
      // The server's row filling is what shows: the fourth short panel is padded to a full row.
      if (name === 'padded-text.zh') assert.deepEqual(itemsPerRow(m), [3, 1], `${name}: the server's rows`);
      assert.equal(await evaluate('document.querySelectorAll(".am-panel[style*=width], .am-panel[style*=flex]").length'), 0, `${name}: no widths from the layout script`);
      assert.deepEqual(m.order, p.ids, `${name}: panel order`);
    }
  } finally {
    await page('Emulation.setScriptExecutionDisabled', { value: false });
  }
});

test('e2e: a cols: 1 sheet stays one column at tablet widths, with and without JavaScript', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const wrong = [];
  for (const scripts of [true, false]) {
    await page('Emulation.setScriptExecutionDisabled', { value: !scripts });
    try {
      for (const name of Object.keys(ONE_COLUMN)) {
        for (const width of [TABLET, 800]) {
          await open(special[name].file, width);
          await sleep(300); // longer than the script's resize delay, so a layout pass has run
          const m = await measure();
          if (!m.panelWidths.every((w) => Math.abs(w - m.width) <= 1)) {
            wrong.push(`${name} @${width}px (${scripts ? 'script' : 'no script'}): panel widths ${m.panelWidths.map(Math.round).join(', ')} in a ${m.width}px grid`);
          }
        }
      }
    } finally {
      await page('Emulation.setScriptExecutionDisabled', { value: false });
    }
  }
  assert.deepEqual(wrong, [], 'every panel takes the full grid width');
});

test('e2e: a late resize or media change cannot lay the page out again between beforeprint and afterprint', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const p = pages.find((x) => x.name === 'tcp');
  await open(p.file, DESKTOP);
  await waitFor(SETTLED, 'tcp to lay out');
  await evaluate("window.dispatchEvent(new Event('beforeprint'))");
  assert.equal((await measure()).display, 'grid', 'beforeprint restores the grid at once');
  await setWidth(DESKTOP - 140); // a late resize: the debounced layout fires while the print layout is meant to stand
  await sleep(RESIZE_DELAY_MS * 3);
  const during = await measure();
  assert.equal(during.display, 'grid', 'the grid is still plain after the late resize');
  assert.equal(during.wrappers, 0, 'no column wrappers appeared');
  assert.equal(await evaluate('document.querySelectorAll(".am-panel[style*=width]").length'), 0, 'no flex widths were applied');
  await evaluate("window.dispatchEvent(new Event('afterprint'))");
  await waitFor(`${SETTLED}`, 'the screen layout to come back after afterprint');
  assertJustified('tcp', DESKTOP - 140, await measure(), p.ids);
});

test('e2e: when the width keeps changing under the layout, the page falls back to the grid instead of oversized columns', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const p = special['unstable.en'];
  // The grid comes out 10 px narrower on every read, as if each layout pass moved it again.
  const { identifier } = await page('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const rect = Element.prototype.getBoundingClientRect;
    let reads = 0;
    Element.prototype.getBoundingClientRect = function () {
      const r = rect.call(this);
      return this.classList.contains('am-grid') ? new DOMRect(r.x, r.y, r.width - 10 * ++reads, r.height) : r;
    };
  }` });
  try {
    await open(p.file, DESKTOP);
    await sleep(RESIZE_DELAY_MS * 2);
    plainGrid('unstable.en', await measure(), await evaluate(nColumns));
    assert.equal(await evaluate('document.querySelectorAll(".am-panel[style*=width], .am-panel[style*=flex]").length'), 0, 'no widths from the layout script');
  } finally {
    await page('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
});

// Counts changes to the grid's attributes and children, which is what a layout pass does (it restores the markup first).
const WATCH = `(() => {
  window.__layoutPasses = 0;
  new MutationObserver((records) => { window.__layoutPasses += records.length; }).observe(document.querySelector('.am-grid'), { attributes: true, childList: true });
})()`;

test('e2e: a late image load or a late font load lays the page out again', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const p = special['image.en'];

  await open(p.file, DESKTOP);
  await waitFor(SETTLED, 'image.en to lay out');
  await evaluate(WATCH);
  await evaluate("document.querySelector('.am-grid img').dispatchEvent(new Event('load'))");
  await sleep(RESIZE_DELAY_MS * 3);
  assert.ok(await evaluate('window.__layoutPasses') > 0, 'an image load inside the grid scheduled a layout');
  assert.ok(await evaluate(SETTLED), 'and the page is laid out again');

  // The page waits for document.fonts.ready; hand it a promise the test settles later.
  const { identifier } = await page('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(document.fonts, 'ready', { get: () => (window.__fonts ??= new Promise((r) => { window.__fontsDone = r; })) })" });
  try {
    await setWidth(DESKTOP);
    const loaded = cdp.once('Page.loadEventFired');
    await page('Page.navigate', { url: pathToFileURL(p.file).href });
    await loaded;
    await waitFor(SETTLED, 'image.en to lay out with fonts pending');
    await evaluate(WATCH);
    await evaluate('window.__fontsDone()');
    await sleep(RESIZE_DELAY_MS * 3);
    assert.ok(await evaluate('window.__layoutPasses') > 0, 'document.fonts.ready scheduled a layout');
    assert.ok(await evaluate(SETTLED), 'and the page is laid out again');
  } finally {
    await page('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
});

test('e2e: a <style> in a panel that the layout moves into a column does not lay the page out again and again', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const p = special['style-in-column.en'];

  await open(p.file, 1700);
  await waitFor(SETTLED, 'style-in-column.en to lay out');
  assert.ok(await evaluate("!!document.querySelector('.am-col style')"), 'the panel with the <style> sits in a column, as in the issue');
  await sleep(RESIZE_DELAY_MS * 3);
  await evaluate(WATCH);
  await evaluate('window.scrollTo(0, 300)');
  await sleep(RESIZE_DELAY_MS * 6);
  assert.equal(await evaluate('window.__layoutPasses'), 0, 'no layout pass after the page settled');
  assert.equal(await evaluate('Math.round(scrollY)'), 300, 'the scroll position stays where the reader put it');
});

test('e2e: doc pages have no sheet grid and stay untouched', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const src = join(tmp, 'drafts', 'doc.md');
  writeFileSync(src, '---\ntemplate: doc\ntitle: Doc\n---\n## A One\nText.\n\n## B Two\nMore text.\n');
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', src, '-o', join(tmp, 'doc.html'), '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: join(tmp, 'home') }, stdio: 'pipe',
  });
  await open(join(tmp, 'doc.html'), DESKTOP);
  assert.equal(await evaluate('document.querySelector(".am-grid")'), null);
  assert.equal(await evaluate('document.querySelectorAll(".am-panel[style*=width]").length'), 0);
});

test('e2e: diagram expand button opens lightbox and Escape closes it', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const tcp = pages.find((x) => x.name === 'tcp');
  assert.ok(tcp, 'tcp page with diagram');
  await open(tcp.file, DESKTOP);
  await waitFor(SETTLED, 'tcp to lay out');

  const diagramCount = await evaluate('document.querySelectorAll(".am-grid .am-diagram, .am-doc .am-diagram").length');
  assert.equal(await evaluate('document.querySelectorAll(".am-diagram-expand").length'), diagramCount, 'exactly one expand button per diagram');
  assert.equal(await evaluate('document.querySelector(".am-lightbox-canvas .am-diagram-expand")'), null, 'canvas has no expand button');
  assert.equal(await evaluate('document.querySelector(".am-lightbox").hasAttribute("hidden")'), true, 'lightbox starts hidden');

  await evaluate('document.querySelector(".am-diagram-expand").click()');
  assert.equal(await evaluate('document.querySelector(".am-lightbox").hasAttribute("hidden")'), false, 'lightbox opens after clicking expand');
  assert.equal(await evaluate('document.activeElement.classList.contains("am-lightbox-close")'), true, 'close button is focused');
  assert.equal(await evaluate('document.querySelector(".am-lightbox-canvas svg").getAttribute("viewBox") === document.querySelector(".am-diagram > svg").getAttribute("viewBox")'), true, 'lightbox shows the diagram, not the button icon');

  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  assert.equal(await evaluate('document.querySelector(".am-lightbox").hasAttribute("hidden")'), true, 'lightbox closes on Escape');
});

test('e2e: the lightbox diagram is drawn sharp at the zoom the reader chose (#430)', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const tcp = pages.find((x) => x.name === 'tcp');
  assert.ok(tcp, 'tcp page with diagram');
  await open(tcp.file, DESKTOP);
  await waitFor(SETTLED, 'tcp to lay out');
  await evaluate('document.querySelector(".am-diagram-expand").click()');
  // Zoom in to the maximum the way a wheel does, then let the compositor settle.
  await evaluate(`(async () => {
    const stage = document.querySelector('.am-lightbox-stage');
    const r = stage.getBoundingClientRect();
    for (let i = 0; i < 40; i++) {
      stage.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }));
      await new Promise((res) => setTimeout(res, 20));
    }
    await new Promise((res) => setTimeout(res, 500));
  })()`);
  assert.ok(await evaluate('new DOMMatrix(getComputedStyle(document.querySelector(".am-lightbox-canvas")).transform).a') > 4, 'the viewer is zoomed in');
  const shot = async () => (await page('Page.captureScreenshot', { format: 'png' })).data;
  const asShown = await shot();
  // A will-change layer keeps the bitmap it drew at the first scale and stretches it; "auto" makes Chrome draw the SVG again at the current scale.
  await evaluate(`document.querySelector('.am-lightbox-canvas').style.willChange = 'auto'; new Promise((res) => setTimeout(res, 500))`);
  const redrawn = await shot();
  const meanDiff = await evaluate(`(async () => {
    const pixels = async (b64) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    };
    const a = await pixels(${JSON.stringify(asShown)});
    const b = await pixels(${JSON.stringify(redrawn)});
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
    return sum / a.length;
  })()`);
  assert.ok(meanDiff < 0.5, `the zoomed diagram is already as sharp as a fresh drawing (mean pixel difference ${meanDiff.toFixed(2)})`);
});

test('e2e: the expand button stays in view when a wide diagram scrolls sideways', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const tcp = pages.find((x) => x.name === 'tcp');
  assert.ok(tcp, 'tcp page with diagram');
  await open(tcp.file, PHONE);
  await waitFor("getComputedStyle(document.querySelector('.am-grid')).display === 'grid'", `tcp to use the grid at ${PHONE}px`);

  const inView = `(() => {
    const d = [...document.querySelectorAll('.am-diagram')].find((el) => el.scrollWidth > el.clientWidth);
    if (!d) return null;
    d.scrollLeft = d.scrollWidth;
    const b = d.querySelector('.am-diagram-expand').getBoundingClientRect();
    const r = d.getBoundingClientRect();
    return b.left >= r.left && b.right <= r.right;
  })()`;
  assert.equal(await evaluate(inView), true, 'expand button stays inside the visible part of a scrolled diagram');
});

test('e2e: long ids in a table break inside their cells, so a prose column is not left one word per line', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const table = '| Change | Author | Landed | Vehicle | Live? | Verdict | Evidence |\n|---|---|---|---|---|---|---|\n'
    + '| 1001 End a stuck lease | alice | 10-21 | web_command_1051211795 | only_in_job_58546795927693416 | NOT_EXERCISED | job_1051223399_log_ends_at_plugin_install |\n'
    + '| 1002 Skip crash with no build | bob | 10-21 | async_tier_1051211796 | unverified | NOT_EXERCISED | key_field_missing_in_check_27030090071 |\n';
  const { html } = renderDoc(`---\ntitle: Ids in a table\nlang: en\ncols: 3\n---\n## A Wide table {span=2}\n${table}\n## B Neighbour\nShort text.\n`);
  const file = join(tmp, 'table-ids.html');
  writeFileSync(file, html);
  await open(file, 1000);
  await waitFor(SETTLED, 'the table page to lay out');
  const state = await evaluate(`(() => {
    const wrap = document.querySelector('.am-table-wrap');
    const change = wrap.querySelector('tbody tr td');
    return { scrolls: wrap.scrollWidth > wrap.clientWidth + 1, fit: wrap.querySelector('table').classList.contains('am-table-fit'), changeWide: change.getBoundingClientRect().width >= 100 };
  })()`);
  assert.deepEqual(state, { scrolls: false, fit: true, changeWide: true });
});

test('e2e: a table whose unbroken words do not fit breaks them, also when its capped widths fit (two columns, wide screens, code)', { skip: SKIP, timeout: 180000 }, async () => {
  if (!cdp) await launch();
  const ids = '| Change | Author | Landed | Vehicle | Live? | Verdict | Evidence |\n|---|---|---|---|---|---|---|\n'
    + '| 1001 End a stuck lease | alice | 10-21 | web_command_1051211795 | only_in_job_58546795927693416 | NOT_EXERCISED | job_1051223399_log_ends_at_plugin_install |\n'
    + '| 1002 Skip crash with no build | bob | 10-21 | async_tier_1051211796 | unverified | NOT_EXERCISED | key_field_missing_in_check_27030090071 |\n';
  const code = ids.replace(/(job_\w+|key_field_\w+)/g, '`$1`');
  const huge = `| Name | Id |\n|---|---|\n| A short prose cell that reads normally | ${'W'.repeat(120)} |\n`;
  const { html } = renderDoc(`---\ntitle: Ids that do not fit\nlang: en\ncols: 3\n---\n## A Ids {span=2}\n${ids}\n## B Neighbour\nShort text.\n\n## C Two columns {span=3}\n${huge}\n## D Ids in code {span=2}\n${code}\n## E Neighbour\nShort text.\n`);
  const file = join(tmp, 'table-ids-fit.html');
  writeFileSync(file, html);
  // 1485 to 1550 px: the panels get their comfortable widths, but the long ids are wider than their columns' share, so the columns
  // grow past the panel unless the words break.
  for (const width of [DESKTOP, TABLET, 1485, 1500, 1520, 1535, 1550, 1600]) {
    await open(file, width);
    await waitFor(SETTLED, `the table page to lay out at ${width}px`);
    const scrolls = await evaluate(`[...document.querySelectorAll('.am-table-wrap')].map((w) => [w.closest('.am-panel').id, w.scrollWidth - w.clientWidth])`);
    for (const [panel, px] of scrolls) assert.ok(px <= 1, `@${width}px: the table in ${panel} fits its panel, it scrolls ${px}px`);
  }
});

test('e2e: the data table of a chart breaks a long label when it is short of room, like a table in text', { skip: SKIP, timeout: 120000 }, async () => {
  if (!cdp) await launch();
  const rows = ['job_1051223399_log_ends_at_plugin_install_and_keeps_going_until_the_nightly_run_stops', 'key_field_missing_in_check_27030090071_of_the_nightly_run_on_the_main_branch_today', 'async_tier_1051211796_web_command_1051211795_only_in_job_58546795927693416_retry']
    .map((id, i) => `${id} | ${10 + i} | ${20 + i} | ${30 + i} | ${40 + i} | ${50 + i}`).join('\n');
  // The data table opens on a click; render it open, so the layout measures it at load and the check does not depend on timing.
  const html = renderDoc(`---\ntitle: Chart ids\nlang: en\ncols: 3\n---\n## A Chart {span=2}\n\`\`\`chart bar\n | p50 | p75 | p90 | p95 | p99\n${rows}\n\`\`\`\n\n## B Neighbour\nShort text.\n`).html
    .replace('<details class="am-ch-data"', '<details open class="am-ch-data"');
  const file = join(tmp, 'chart-ids.html');
  writeFileSync(file, html);
  await open(file, 900);
  await waitFor(SETTLED, 'the chart page to lay out');
  const state = await evaluate(`(() => { const w = document.querySelector('.am-ch-data .am-table-wrap'); return { scrolls: w.scrollWidth - w.clientWidth, fit: w.querySelector('table').classList.contains('am-table-fit') }; })()`);
  assert.equal(state.fit, true, 'the chart data table is short of room');
  assert.ok(state.scrolls <= 1, `the chart data table fits its panel, it scrolls ${state.scrolls}px`);
});

// Shorter ids fit in a sum of longest words, but the number columns hold their share above their own longest word, so at 840 to
// 900 px the table came out wider than its panel unless the ids broke.
test('e2e: the data table of a chart with shorter ids fits its panel at the widths where its number columns hold their share', { skip: SKIP, timeout: 120000 }, async () => {
  if (!cdp) await launch();
  const rows = ['job_1051223399_log_ends_at_plugin_install_and_keeps_going', 'key_field_missing_in_check_27030090071_of_the_nightly_run', 'async_tier_1051211796_web_command_1051211795_only_in_job_5']
    .map((id, i) => `${id} | ${10 + i} | ${20 + i} | ${30 + i} | ${40 + i} | ${50 + i}`).join('\n');
  const html = renderDoc(`---\ntitle: Chart ids\nlang: en\ncols: 3\n---\n## A Chart {span=2}\n\`\`\`chart bar\n | p50 | p75 | p90 | p95 | p99\n${rows}\n\`\`\`\n\n## B Neighbour\nShort text.\n`).html
    .replace('<details class="am-ch-data"', '<details open class="am-ch-data"');
  const file = join(tmp, 'chart-short-ids.html');
  writeFileSync(file, html);
  for (const width of [840, 860, 880, 900]) {
    await open(file, width);
    await waitFor(SETTLED, `the chart page to lay out at ${width}px`);
    const scrolls = await evaluate(`(() => { const w = document.querySelector('.am-ch-data .am-table-wrap'); return w.scrollWidth - w.clientWidth; })()`);
    assert.ok(scrolls <= 1, `@${width}px: the chart data table fits its panel, it scrolls ${scrolls}px`);
  }
});

test('e2e: the expand button does not cover a node at the right edge of the drawing', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const { html } = renderDoc('---\ntitle: Expand overlap\nlang: en\ntheme: blueprint\n---\n## A Flow plan {span=2}\n```flow LR\nClient -> Gateway\nGateway -> [(Cache)]: lookup\nCache -> Service: miss\nGateway -> Service\n*Service\n```\n');
  const file = join(tmp, 'expand-overlap.html');
  writeFileSync(file, html);
  await open(file, PHONE);
  const clear = `(() => {
    const d = document.querySelector('.am-diagram');
    const b = d.querySelector('.am-diagram-expand').getBoundingClientRect();
    const s = d.querySelector(':scope > svg').getBoundingClientRect();
    return b.bottom <= s.top;
  })()`;
  assert.equal(await evaluate(clear), true, 'expand button sits above the drawing, not on it');
});

// A horizontal timeline is a row of centered columns joined by a line. On a phone it reads like timeline v instead:
// one item per row, the dots and the line on the left, the text on the right.
test('e2e: a horizontal timeline turns vertical on a phone and stays horizontal on a desktop', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const { html } = renderDoc('---\ntitle: Timeline\nlang: en\n---\n## A Plan\n```timeline\n2026-09 | Private beta | Ten design partners try the agent on real work\n2026-10 | Public beta\n*2026-11 | Paid plans | Pro and Team plans open with higher limits\n2027-Q1 | Mobile app\n```\n');
  const file = join(tmp, 'timeline.html');
  writeFileSync(file, html);
  const shape = `(() => {
    const items = [...document.querySelector('.am-timeline--h').children].map((li) => ({
      top: li.getBoundingClientRect().top,
      dotLeftOfTitle: li.querySelector('.am-tl-dot').getBoundingClientRect().right <= li.querySelector('.am-tl-title').getBoundingClientRect().left,
      // The axis is drawn from each dot to both edges of its item (base.css), and the first and last items leave out their outer half.
      lineAcross: ['::before', '::after'].some((p) => getComputedStyle(li.querySelector('.am-tl-dot'), p).content !== 'none'),
    }));
    return {
      stacked: items.every((it, i) => i === 0 || it.top > items[i - 1].top),
      oneRow: items.every((it) => it.top === items[0].top),
      dotsLeft: items.every((it) => it.dotLeftOfTitle),
      linesAcross: items.filter((it) => it.lineAcross).length,
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  })()`;

  await open(file, PHONE);
  const phone = await evaluate(shape);
  assert.equal(phone.stacked, true, `one item per row at ${PHONE}px`);
  assert.equal(phone.dotsLeft, true, `every dot is left of its title at ${PHONE}px`);
  assert.equal(phone.linesAcross, 0, `no horizontal line at ${PHONE}px`);
  assert.ok(phone.pageOverflow <= 0, `the page does not scroll sideways at ${PHONE}px`);

  await open(file, DESKTOP);
  const desktop = await evaluate(shape);
  assert.equal(desktop.oneRow, true, `all items in one row at ${DESKTOP}px`);
  assert.equal(desktop.linesAcross, 4, `every item has its part of the horizontal line at ${DESKTOP}px`);
});

// The switch to the vertical layout follows the width the timeline has, not the window: a sheet puts panels two per row at 768 px,
// and a five-item timeline in one of them got about 58 px a column, so its dates wrapped and the dots covered them.
test('e2e: a horizontal timeline turns vertical in a narrow panel and stays horizontal in a wide one', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const tl = '```timeline\n2026-09 | Private beta | Ten design partners try the agent on real work\n2026-10 | Public beta | Anyone can sign up\n*2026-11 | Paid plans | Pro and Team plans open\n2027-Q1 | Mobile app | The phone app reaches parity\n2027-Q2 | Enterprise | Single sign-on and audit log\n```\n';
  const { html } = renderDoc(`---\ntitle: Narrow timeline\nlang: en\n---\n## A Release plan\n${tl}\n## B History\n${tl}`);
  const file = join(tmp, 'timeline-narrow.html');
  writeFileSync(file, html);
  const rows = `(() => [...document.querySelectorAll('.am-timeline--h')].map((ol) => {
    const tops = [...ol.children].map((li) => li.getBoundingClientRect().top);
    return { oneRow: tops.every((t) => t === tops[0]), panelWidth: Math.round(ol.getBoundingClientRect().width) };
  }))()`;

  await open(file, 768);
  const narrow = await evaluate(rows);
  assert.equal(narrow.length, 2);
  assert.ok(narrow.every((t) => t.panelWidth < 400), `the panels sit two per row at 768 px (${JSON.stringify(narrow)})`);
  assert.ok(narrow.every((t) => !t.oneRow), 'a timeline in a half-width panel lists its items one per row');

  await open(file, DESKTOP);
  const wide = await evaluate(rows);
  assert.ok(wide.every((t) => t.panelWidth >= 400), `the panels are wider at ${DESKTOP}px (${JSON.stringify(wide)})`);
});

// A host that serves the page inside its own document drops the page's <html> tag, so the real root has none of the page's settings.
const inHost = (html, rootAttrs = '') => `<!doctype html><html${rootAttrs}><body>${html.replace(/<!doctype[^>]*>\s*/i, '').replace(/<html[^>]*>/i, '').replace(/<\/html>/i, '')}`;
const ROOT_ATTRS = "[...['lang','data-theme','data-mode','data-style']].map((a) => document.documentElement.getAttribute(a))";

test('e2e: a page inside a host document gets its theme, mode, style and language back on the root', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const { html } = renderDoc('---\ntemplate: doc\nlang: ja\ntheme: blueprint\nmode: dark\nstyle: off\n---\n## A Note\nText.\n');
  const bare = join(tmp, 'host-bare.html');
  writeFileSync(bare, inHost(html));
  await open(bare, DESKTOP);
  assert.deepEqual(await evaluate(ROOT_ATTRS), ['ja', 'blueprint', 'dark', 'off']);
  assert.equal(await evaluate("document.querySelector('select[data-am=theme]').value"), 'blueprint');
  assert.equal(await evaluate("document.querySelector('select[data-am=mode]').value"), 'dark');
  assert.notEqual(await evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()"), '', 'theme variables resolve');
  // A value the host root already has, even an empty one, is not replaced.
  const own = join(tmp, 'host-own.html');
  writeFileSync(own, inHost(html, ' lang="fr" data-theme=""'));
  await open(own, DESKTOP);
  assert.deepEqual(await evaluate(ROOT_ATTRS), ['fr', '', 'dark', 'off']);
});

// The Claude desktop app's root has its own data-theme for its light/dark look (#407). A host value that no toolbar option names
// is not a page setting: the page's own theme and mode replace it. A host value that is a real option is kept.
test('e2e: a host root theme or mode that no toolbar option names gives way to the page setting', { skip: SKIP, timeout: 60000 }, async () => {
  if (!cdp) await launch();
  const { html } = renderDoc('---\nlang: en\ntheme: shadcn\nmode: dark\n---\n## A Note\nText.\n');
  const selects = "['theme','mode'].map((n) => document.querySelector(`select[data-am=${n}]`).value)";
  const foreign = join(tmp, 'host-foreign.html');
  writeFileSync(foreign, inHost(html, ' data-theme="dark" data-mode="night"'));
  await open(foreign, DESKTOP);
  assert.deepEqual(await evaluate("['data-theme','data-mode'].map((a) => document.documentElement.getAttribute(a))"), ['shadcn', 'dark']);
  assert.deepEqual(await evaluate(selects), ['shadcn', 'dark']);
  assert.notEqual(await evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()"), '', 'theme variables resolve');
  const option = join(tmp, 'host-option.html');
  writeFileSync(option, inHost(html, ' data-theme="paper"'));
  await open(option, DESKTOP);
  assert.deepEqual(await evaluate(selects), ['paper', 'dark']);
});

// An annot block on a right-to-left page: the sentence reads from the right, each note starts at the right edge of its span, and notes that
// share a row do not run into each other (the rows are chosen from widths estimated for the sans font the sentence is set in).
const ANNOT_DRAFT = (lang, sentences, head) => `---\nlang: ${lang}\n---\n## A Annot\n\`\`\`annot\n${head}\n${sentences.join('\n')}\n\`\`\`\n`;
const ANNOT_ROWS = `(() => [...document.querySelectorAll('.am-annot-line')].map((line) => {
  const edge = (r) => ({ left: Math.round(r.left * 10) / 10, right: Math.round(r.right * 10) / 10 });
  const notes = [...line.querySelectorAll('.am-seg-n')].map((n) => ({
    row: n.style.getPropertyValue('--row'), note: edge(n.getBoundingClientRect()), seg: edge(n.parentElement.getBoundingClientRect()),
  }));
  const head = line.closest('.am-annot').querySelector('.am-annot-head');
  return {
    font: getComputedStyle(line).fontFamily, body: getComputedStyle(document.body).fontFamily, notes,
    title: edge(head.firstElementChild.getBoundingClientRect()), meta: head.children[1] ? edge(head.children[1].getBoundingClientRect()) : null,
  };
}))()`;

for (const [lang, sentences, head] of [
  ['he', [
    'ודאו שה[מאגר ההידראולי]{השם הטכני המלא} [מלא]{!לא "מוחלף"} לפני שמתחילים לעבוד עם [Redis]{שם המוצר בלבד} בסביבה.',
    'ערכו את [src/]{נתיב התיקייה} ואת [המטמון]{רכיב} [ידנית]{!לא אוטומטית אף פעם} היום.',
  ], '# משפט | 13 מילים'],
  ['en', [
    'Make sure that [the hydraulic reservoir]{The full technical name} is [full]{!Not "replenished"} before you work with [Redis]{Product name only}.',
    'Edit [src/]{The folder path} and [the cache]{A component} [by hand]{!Never automatic at all} today.',
  ], '# Sentence | 13 words'],
]) {
  test(`e2e: annot on a ${lang} page keeps its notes at the start edge of their span, with no two notes of a row overlapping`, { skip: SKIP, timeout: 60000 }, async () => {
    if (!cdp) await launch();
    const file = join(tmp, `annot-${lang}.html`);
    writeFileSync(file, renderDoc(ANNOT_DRAFT(lang, sentences, head)).html);
    await open(file, DESKTOP);
    const lines = await evaluate(ANNOT_ROWS);
    assert.equal(lines.length, 2);
    const rtl = lang === 'he';
    for (const l of lines) {
      assert.ok(l.notes.length >= 3, 'the notes are drawn');
      for (const n of l.notes) {
        // A note starts at the start edge of its span: the right edge on a right-to-left page.
        assert.ok(Math.abs((rtl ? n.note.right - n.seg.right : n.note.left - n.seg.left)) <= 1, `${lang}: note ${JSON.stringify(n)} starts at its span`);
      }
      for (const [i, a] of l.notes.entries()) {
        for (const b of l.notes.slice(i + 1).filter((x) => x.row === a.row)) {
          assert.ok(a.note.right <= b.note.left + 0.5 || b.note.right <= a.note.left + 0.5, `${lang}: notes ${JSON.stringify(a)} and ${JSON.stringify(b)} share a row and overlap`);
        }
      }
      // The title is on the start side of the head, the meta on the other.
      if (l.meta) assert.ok(rtl ? l.title.left > l.meta.left : l.title.left < l.meta.left, `${lang}: head order`);
      // No monospace font on a right-to-left page; the sentence takes the font of the page.
      if (rtl) assert.equal(l.font, l.body);
      else assert.notEqual(l.font, l.body);
    }
  });
}

// The toolbar is fixed at the top corner and as wide as its controls (about 540 px, wider with the new-version button). The first line of the
// header (the colophon, or the title when there is no colophon) must stay clear of it at every width, while a title below the toolbar keeps the
// full header width. The first line is measured as text (a Range), since its element spans the whole header.
const BAR_UPDATE = { latest: '0.9.0', current: '0.5.0', command: 'npx skills update answer-me-with-html -y' };
const LONG_TITLE = 'Account tiers and the load on every exit across the whole fleet this week, what changed since last week, and what to do next about it';
const FIRST_LINE = `(() => {
  const bar = document.querySelector('.am-toolbar').getBoundingClientRect();
  const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter((x) => x.width > 0); };
  const first = document.querySelector('.am-colophon') ?? document.querySelector('.am-head h1');
  const title = lines(document.querySelector('.am-head h1'));
  const head = document.querySelector('.am-head').getBoundingClientRect();
  return {
    hits: lines(first).filter((r) => r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top).map((r) => [r.left, r.right, r.top, r.bottom].map(Math.round)),
    bar: [bar.left, bar.right, bar.top, bar.bottom].map(Math.round),
    headWidth: head.width,
    widest: Math.max(...title.map((r) => r.width)),
    titleTop: Math.min(...title.map((r) => r.top)),
    barBottom: bar.bottom,
  };
})()`;
const nextFrames = () => evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');

for (const [name, front, options] of [
  ['a sheet page', 'lang: en\n', { update: BAR_UPDATE }],
  ['a doc page', 'lang: en\ntemplate: doc\n', { update: BAR_UPDATE }],
  ['a right-to-left page', 'lang: he\n', { update: BAR_UPDATE }],
  ['a page without the update button', 'lang: en\n', {}],
  ['a page with the colophon off', 'lang: en\n', { colophon: false }],
]) {
  test(`e2e: the header's first line stays clear of the toolbar at every width (${name})`, { skip: SKIP, timeout: 90000 }, async () => {
    if (!cdp) await launch();
    const { html } = renderDoc(`---\ntitle: ${LONG_TITLE}\n${front}---\n## A Note\nText.\n## B Note\nText.\n## C Note\nText.\n`, {}, {}, options);
    const file = join(tmp, `toolbar-${name.replace(/\W+/g, '-')}.html`);
    writeFileSync(file, html);
    for (const width of [390, 760, 761, 800, 900, 1000, 1100, 1440]) {
      await open(file, width);
      if (options.update) await waitFor("!document.querySelector('[data-am=update]').hidden", 'the update button');
      await nextFrames();
      const m = await evaluate(FIRST_LINE);
      assert.deepEqual(m.hits, [], `@${width}px: the first line meets the toolbar ${m.bar}`);
      // With a colophon the title sits below the toolbar and may use the whole header, not the space left of the toolbar.
      if (options.colophon !== false && width > 760) {
        assert.ok(m.titleTop >= m.barBottom, `@${width}px: the title starts below the toolbar (${m.titleTop} vs ${m.barBottom})`);
        assert.ok(m.widest >= m.headWidth - 170, `@${width}px: the title keeps the header width, its widest line is ${Math.round(m.widest)} of ${Math.round(m.headWidth)}`);
      }
    }
  });
}
