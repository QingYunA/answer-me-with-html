// The explorer template (#488): every ## panel of the draft is a level with one flow, one steps block and, after a ### line, the details
// of a step. parseExplorer turns the panels into one record; renderLevel writes a level as the Document view: its text, its diagram
// with the step numbers on its items, and the numbered list of steps, each entry with its details. The explorer view (src/runtime/explorer-view.js)
// lays the same elements out as a canvas and a sidebar, so the hooks (data-level, data-parent, data-item, data-step, data-group, data-drill) are its.
// A level's steps are always in explain mode (src/steps-panel.js links the same way); every problem is a RenderError at its draft line.
import { ComponentError } from './components/error.js';
import { parseFlow } from './components/flow.js';
import { parseSteps, makeLink, stepsBlock, explainList, groupSvg, normalize } from './steps.js';
import { checkSteps } from './steps-panel.js';
import { frontmatterLine, INDENTED_FENCE } from './parse.js';
import { esc } from './svg/text.js';

const isFence = (b, lang) => b.type === 'fence' && b.lang === lang;
const DETAILS_HEADING = /^###\s+(.+?)(?:\s+#+)?\s*$/;

export const EXPLORER_EXAMPLE = '```flow LR\nShopper -> Storefront -> Checkout API\n```\n\n```steps\nStorefront: The shopper fills the cart.\nCheckout API: Prices the order.\n```\n\n### Checkout API\n\nThe details of this step.';

// In an explorer level a ### line starts the details of the step it names, up to the next ### line or the end of the panel. A fenced
// block belongs to the section it stands in, and a ### line inside a fence indented one to three spaces is text. What comes before the first ### line is the level's own.
function splitDetails(blocks) {
  const own = [];
  const sections = [];
  let section = null;
  for (const block of blocks) {
    if (block.type !== 'md') {
      (section?.blocks ?? own).push(block);
      continue;
    }
    let buffer = [];
    let from = block.line;
    const flush = () => {
      if (buffer.some((l) => l.trim())) (section?.blocks ?? own).push({ ...block, text: buffer.join('\n'), line: from });
      buffer = [];
    };
    let fence = null;
    block.text.split('\n').forEach((text, k) => {
      const mark = text.match(INDENTED_FENCE)?.[1];
      const inside = fence !== null;
      if (inside) {
        if (mark && mark[0] === fence[0] && mark.length >= fence.length && !text.trim().slice(mark.length)) fence = null;
      } else if (mark) {
        fence = mark;
      }
      const heading = inside ? null : text.match(DETAILS_HEADING);
      if (!heading) {
        if (!buffer.length) from = block.line + k;
        buffer.push(text);
        return;
      }
      flush();
      section = { item: heading[1], line: block.line + k, blocks: [] };
      sections.push(section);
    });
    flush();
  }
  return { own, sections };
}

// The record of a draft: { intro, levels }. A level is { id, title, line, attrs, text, flow, steps, details, drills, parent }: text is its blocks outside
// its flow, steps block and ### sections; steps is the parsed list ({ item, note, line }); details maps each step's item to its blocks;
// drills maps the name of each node that opens another level to that level's ID; parent is the ID of the level the page leaves for (null at the overview).
// problem(message, line) reports one error; the level then keeps what it has, so one run finds every error of the draft.
export function parseExplorer({ intro, panels }, problem) {
  const first = new Map();
  const levels = panels.map((panel) => {
    const title = normalize(panel.title);
    if (first.has(title)) problem(`level ${panel.id} "${panel.title}" has the same title as level ${first.get(title).id} (L${first.get(title).line}); a node opens a level by its title, so give each level its own title`, panel.line);
    else first.set(title, panel);

    const split = splitDetails(panel.blocks);
    const { own } = split;
    const sections = split.sections.map((s) => ({ ...s, blocks: s.blocks.filter((b) => !isFence(b, 'steps')) }));
    const holding = (lang) => split.sections.find((s) => s.blocks.some((b) => isFence(b, lang)));
    const [flow, ...moreFlows] = own.filter((b) => isFence(b, 'flow'));
    const [stepsFence, ...moreSteps] = own.filter((b) => isFence(b, 'steps'));
    const name = `level ${panel.id} "${panel.title}"`;
    const under = (s) => `"### ${s.item}" (L${s.line}), which reads as the details of a step`;
    const lost = [!flow && holding('flow'), !stepsFence && holding('steps')];
    if (lost[0] && lost[0] === lost[1]) {
      problem(`${name} has its flow and steps block under ${under(lost[0])}; put the level's flow and steps before its first ### line`, lost[0].line);
    } else {
      if (!flow && lost[0]) problem(`${name} has its flow under ${under(lost[0])}; put the level's flow before its first ### line`, lost[0].line);
      else if (!flow) problem(`${name} needs a flow: draw the level with one flow block`, panel.line);
      if (!stepsFence && lost[1]) problem(`${name} has its steps block under ${under(lost[1])}; put the level's steps block before its first ### line`, lost[1].line);
      else if (!stepsFence) problem(`${name} needs a steps block: one line for each item, written as <item>: <explanation>`, panel.line);
    }
    for (const b of moreFlows) problem('explorer: one flow per level; put a second diagram under a ### section of the step it explains, or in its own level', b.line);
    for (const b of moreSteps) problem('explorer: one steps block per level', b.line);
    if (stepsFence) {
      for (const s of split.sections) {
        for (const b of s.blocks.filter((x) => isFence(x, 'steps'))) problem(`explorer: a steps block belongs to the level, before its first ### line, not under "### ${s.item}"; one steps block per level`, b.line);
      }
    }

    let steps = [];
    if (stepsFence) {
      try {
        steps = parseSteps(stepsFence.text, 'explain');
      } catch (err) {
        if (!(err instanceof ComponentError)) throw err;
        problem(err.message, stepsFence.line + (err.line || 0));
      }
    }
    const details = new Map();
    for (const section of sections) {
      const step = steps.find((s) => normalize(s.item) === normalize(section.item));
      if (!step && stepsFence) {
        const named = steps.map((s) => s.item).slice(0, 8).join(', ');
        problem(`explorer: "### ${section.item}" is not a step of level ${panel.id}; a ### section holds the details of a step, written as the step is${named ? ` (${named})` : ''}`, section.line);
      } else if (step && details.has(step.item)) {
        problem(`explorer: "### ${section.item}" is a second section for the step "${step.item}"; put all its details under one ### line`, section.line);
      } else if (step) {
        details.set(step.item, section.blocks);
      }
    }
    const text = own.filter((b) => b !== flow && b !== stepsFence && !moreFlows.includes(b) && !moreSteps.includes(b));
    return { id: panel.id, title: panel.title, line: panel.line, attrs: panel.attrs, text, flow: flow ?? null, steps, stepsFence: stepsFence ?? null, details, sections, extra: [...moreFlows, ...moreSteps], drills: new Map(), parent: null };
  });
  linkLevels(levels);
  return { intro, levels };
}

function linkLevels(levels) {
  const byTitle = new Map();
  for (const level of levels) if (!byTitle.has(normalize(level.title))) byTitle.set(normalize(level.title), level);
  for (const level of levels) {
    if (!level.flow) continue;
    let model;
    try {
      model = parseFlow(level.flow.text);
    } catch (err) {
      if (!(err instanceof ComponentError)) throw err;
      continue;
    }
    for (const node of model.nodes.values()) {
      const target = byTitle.get(normalize(node.label));
      if (target && target !== level) level.drills.set(node.label, target.id);
    }
  }
  if (!levels.length) return;
  const reached = new Set([levels[0]]);
  const queue = [levels[0]];
  for (const level of queue) {
    const next = levels.filter((l) => !reached.has(l) && [...level.drills.values()].includes(l.id));
    for (const child of next) {
      child.parent = level.id;
      reached.add(child);
      queue.push(child);
    }
  }
  for (const level of levels) if (!reached.has(level)) level.parent = levels[0].id;
}

// An explorer page is one column of levels, so the settings that shape a grid of panels do nothing. The draft keeps working, and each
// setting says so at its draft line.
export function explorerWarnings({ panels }, source, warn) {
  const cols = frontmatterLine(source, 'cols');
  if (cols) warn({ line: cols, message: 'cols has no effect in an explorer draft: the levels are one column' });
  for (const panel of panels) {
    for (const key of ['span', 'rows', 'bare']) {
      if (key in panel.attrs) warn({ line: panel.line, message: `${key} has no effect in an explorer draft: a level is not a panel of a grid` });
    }
  }
}

// The group box a step's item is in, by the flow's own groups: the first group that names the node.
function groupOf(model, item) {
  const node = [...model.nodes.values()].find((n) => normalize(n.label) === normalize(item));
  return node ? model.groups.find((g) => g.members.includes(node.id))?.name : undefined;
}

// The Document view of one level. host: { renderBlocks, renderBlock, RenderError } from src/render.js.
export function renderLevel(level, ctx, host, problem) {
  const { renderBlocks, renderBlock, RenderError } = host;
  const text = level.text.length ? `<div class="am-level-text">${renderBlocks(level.text, ctx)}</div>` : '';
  const plain = (withFlow = true) => [text, renderBlocks([...level.sections.flatMap((s) => s.blocks), ...level.extra, ...(withFlow && level.flow ? [level.flow] : [])], ctx)].filter(Boolean).join('\n');
  if (!level.flow || !level.stepsFence || !level.steps.length) return plain();
  ctx.stats.components.steps = (ctx.stats.components.steps ?? 0) + 1;

  const link = makeLink(level.steps, ctx.ui, { explorer: { drills: level.drills } });
  let diagram;
  try {
    diagram = renderBlock({ ...level.flow, link }, ctx);
  } catch (err) {
    if (!(err instanceof RenderError) || !ctx.errors) throw err;
    ctx.errors.push(err);
    return plain(false);
  }
  checkSteps(level.steps, { link, hasDiagram: true, codeHtml: null }, (message, step) => problem(message, level.stepsFence.line + step.line, 'steps'));

  const model = parseFlow(level.flow.text);
  const entries = level.steps.map((step, i) => {
    const group = groupOf(model, step.item);
    const blocks = level.details.get(step.item);
    return {
      attrs: ` data-item="${esc(step.item)}" data-step="${i + 1}"${group ? ` data-group="${esc(group)}"` : ''}`,
      details: blocks ? `<div class="am-steps-details">${renderBlocks(blocks, ctx)}</div>` : '',
    };
  });
  const pair = `<div class="am-steps-diagram">${groupSvg(diagram)}</div>${explainList(level.steps, ctx.ui, entries)}`;
  return [text, stepsBlock(pair, level.steps, ctx.ui, 'explain')].filter(Boolean).join('\n');
}

export const EXPLORER_HELP = `explorer — render a draft as an interactive architecture viewer (template: explorer)

Rules:
- Every ## panel is a level; the first level is the overview. A level holds one flow and one steps block, before its first ### line.
- The steps block (<item>: <explanation>, one line per item) sets the order of the list and gives each item a one-line summary. Each item is a node of the flow, written as the node is.
- A ### <item> line starts the details of that item, up to the next ### line or the end of the level. Details can hold any component: kv, a smaller flow, a table, a list, a code block.
- A node whose name equals the title of another level opens that level: in the example, the node Fulfilment of level A opens level B.

With JavaScript the page opens in the explorer view: a canvas with the diagram of one level, a sidebar, and the levels as tabs. A node that opens a level has a second outline behind it. A double-click on it, or Open in the sidebar, opens the level; the breadcrumb shows where you are, and a click on a level above opens it; Esc clears the selection, then opens the parent level. The address follows the page: page.html#B opens level B and page.html#B/Pack selects Pack in it.
Print, export and a page without JavaScript show the Document view instead: one column with every level, diagram and detail. cols, span, rows and bare have no effect. An explorer draft is not a video: am video refuses it.

am render reports, with the draft line: a level without a flow or a steps block, or with a second one; a ### section that names no step, or a second one for the same step; two levels with the same title; a step written with line numbers; a draft with no ## level.

Example:
\`\`\`\`md
---
template: explorer
title: Checkout service
---
Every order goes through the checkout service.

## A Order path

\`\`\`flow LR
Shopper -> Storefront -> Checkout API
Checkout API -> Payments
Checkout API -> Fulfilment
\`\`\`

\`\`\`steps
Storefront: The shopper fills the cart and presses Pay.
Checkout API: Prices the order and asks for the payment.
Payments: Authorizes the card.
Fulfilment: Picks, packs and ships the parcel.
\`\`\`

### Checkout API

\`\`\`kv
Input: cart, shipping address
Timeout: 10 s for each call to Payments
\`\`\`

## B Fulfilment

\`\`\`flow TB
Pick -> Pack -> Ship
\`\`\`

\`\`\`steps
Pick: A picker collects the items.
Pack: The packer boxes them.
Ship: The carrier collects the box.
\`\`\`
\`\`\`\``;
