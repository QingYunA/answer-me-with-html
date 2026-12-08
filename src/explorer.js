// The explorer template (#488): every ## panel of the draft is a level with one flow, one steps block and, after a ### line, the details
// of a step. parseExplorer turns the panels into one record; renderLevel writes a level as the Document view: its text, its diagram
// with the step numbers on its items, and the numbered list of steps, each entry with its details. The explorer view of a later pull
// request lays the same elements out as a canvas and a sidebar, so the hooks (data-level, data-item, data-step, data-group) are its.
// A level's steps are always in explain mode (src/steps-panel.js links the same way); every problem is a RenderError at its draft line.
import { ComponentError } from './components/error.js';
import { parseFlow } from './components/flow.js';
import { parseSteps, makeLink, stepsBlock, explainList, groupSvg, normalize } from './steps.js';
import { checkSteps } from './steps-panel.js';
import { frontmatterLine } from './parse.js';
import { esc } from './svg/text.js';

const isFence = (b, lang) => b.type === 'fence' && b.lang === lang;
const DETAILS_HEADING = /^###\s+(.+?)(?:\s+#+)?\s*$/;

export const EXPLORER_EXAMPLE = '```flow LR\nShopper -> Storefront -> Checkout API\n```\n\n```steps\nStorefront: The shopper fills the cart.\nCheckout API: Prices the order.\n```\n\n### Checkout API\n\nThe details of this step.';

// In an explorer level a ### line starts the details of the step it names, up to the next ### line or the end of the panel. A fenced
// block belongs to the section it stands in. What comes before the first ### line is the level's own.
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
    block.text.split('\n').forEach((text, k) => {
      const heading = text.match(DETAILS_HEADING);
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

// The record of a draft: { intro, levels }. A level is { id, title, line, attrs, text, flow, steps, details }: text is its blocks outside
// its flow, steps block and ### sections; steps is the parsed list ({ item, note, line }); details maps each step's item to its blocks.
// problem(message, line) reports one error; the level then keeps what it has, so one run finds every error of the draft.
export function parseExplorer({ intro, panels }, problem) {
  const first = new Map();
  const levels = panels.map((panel) => {
    const title = normalize(panel.title);
    if (first.has(title)) problem(`level ${panel.id} "${panel.title}" has the same title as level ${first.get(title).id} (L${first.get(title).line}); a node opens a level by its title, so give each level its own title`, panel.line);
    else first.set(title, panel);

    const { own, sections } = splitDetails(panel.blocks);
    const [flow, ...moreFlows] = own.filter((b) => isFence(b, 'flow'));
    const [stepsFence, ...moreSteps] = own.filter((b) => isFence(b, 'steps'));
    if (!flow) problem(`level ${panel.id} "${panel.title}" needs a flow: draw the level with one flow block`, panel.line);
    for (const b of moreFlows) problem('explorer: one flow per level; put a second diagram under a ### section of the step it explains, or in its own level', b.line);
    if (!stepsFence) problem(`level ${panel.id} "${panel.title}" needs a steps block: one line for each item, written as <item>: <explanation>`, panel.line);
    for (const b of moreSteps) problem('explorer: one steps block per level', b.line);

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
    return { id: panel.id, title: panel.title, line: panel.line, attrs: panel.attrs, text, flow: flow ?? null, steps, stepsFence: stepsFence ?? null, details, sections, extra: [...moreFlows, ...moreSteps] };
  });
  return { intro, levels };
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
  const plain = () => [text, renderBlocks([...level.sections.flatMap((s) => s.blocks), ...level.extra, ...(level.flow ? [level.flow] : [])], ctx)].filter(Boolean).join('\n');
  if (!level.flow || !level.stepsFence || !level.steps.length) return plain();
  ctx.stats.components.steps = (ctx.stats.components.steps ?? 0) + 1;

  const link = makeLink(level.steps, ctx.ui);
  let diagram;
  try {
    diagram = renderBlock({ ...level.flow, link }, ctx);
  } catch (err) {
    if (!(err instanceof RenderError) || !ctx.errors) throw err;
    ctx.errors.push(err);
    return plain();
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
