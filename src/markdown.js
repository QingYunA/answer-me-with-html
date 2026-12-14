// Markdown → HTML (GFM). Extras: $…$ and $$ math (math.js); tables get a horizontally scrolling wrapper and opt in to sort / filter
// with a following {table ...} line; status words in cells render as badges; an image on its own line becomes a captioned figure;
// raw HTML is filtered (see raw-html.js): a placeholder such as <host> shows as text, tags that break the page are escaped, event handlers and javascript: links are removed.

import { Marked, Lexer } from 'marked';
import { filterBlocks, filterInline } from './raw-html.js';
import { mathExtension } from './math.js';
import { parseAttrs } from './attrs.js';
import { esc } from './svg/text.js';

// What the raw-HTML filter changed while collectHtmlNotes is running. Rendering is synchronous, so nothing leaks between calls.
let sink = null;
const note = (at, message) => sink?.push({ at, message });

// Whether $ starts a formula (src/math.js). A video draft turns it off: scenes have no math styles.
let mathOn = true;

// Runs render() and returns its result with the notes about the raw HTML it changed: [{ at, message }], at being the tag as the draft wrote it.
// A formula that Temml cannot read adds a note too, { at, message, math: true }, at being the formula as the draft wrote it.
export function collectHtmlNotes(render, { math = true } = {}) {
  const outer = sink;
  const outerMath = mathOn;
  const notes = [];
  sink = notes;
  mathOn = math;
  try {
    return { result: render(), notes };
  } finally {
    sink = outer;
    mathOn = outerMath;
  }
}

const marked = new Marked({ gfm: true });
// parseInline reads one run of inline text and hands the hook inline tokens, so it gets its own parser.
const inline = new Marked({ gfm: true });

const TABLE_ATTR = /^\{table\s+([^{}]*)\}$/;
const TABLE_FLAGS = ['sort', 'filter'];
const TABLE_HINT = 'unrecognized table option; use {table sort}, {table filter}, {table widths="1,3,1"} or a combination such as {table sort filter}';
const COLUMN_MIN = 96; // px at page scale 1, TABLE_COL_MIN in src/runtime/layout-dom.js
let tableUi;
let tableInteractive = true;

const tableRecognized = (options) => TABLE_FLAGS.some((flag) => options[flag] === true) || 'widths' in options;

// widths="1,3,1" gives each column a relative weight; a percentage such as 20% is a weight too. The weights become percentages of
// the table width. A value that is not a positive number, or a count that does not match the columns, is a warning: the table
// then renders at the widths the browser picks, as it does without the option.
function tableWidths(value, columns) {
  const parts = typeof value === 'string' ? value.split(',').map((part) => part.trim()) : [];
  const weights = parts.map((part) => (/^\d+(?:\.\d+)?%?$/.test(part) ? Number.parseFloat(part) : Number.NaN));
  if (!weights.length || weights.some((weight) => !(weight > 0))) {
    return { error: 'table widths must be positive numbers or percentages separated by commas, such as {table widths="1,3,1"}; the widths are ignored' };
  }
  if (weights.length !== columns) {
    return { error: `table widths has ${weights.length} ${weights.length === 1 ? 'value' : 'values'} but the table has ${columns} columns; the widths are ignored` };
  }
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return { widths: weights.map((weight) => Math.round((weight / total) * 10000) / 100) };
}

// A {table ...} line immediately after a table configures that table. Marked reads an unseparated line as a final row;
// a line after a blank is a paragraph. parseAttrs keeps bare flags and key=value options in one syntax, so later options
// such as widths= do not need a second parser.
function tableOptions(tokens) {
  for (let k = 0; k < tokens.length; k++) {
    const token = tokens[k];
    if (token.type === 'table') {
      const row = token.rows.at(-1);
      const rowOption = row?.[0]?.text.trim().match(TABLE_ATTR);
      const rowMatch = rowOption && row.length > 1 && row.slice(1).every((cell) => !cell.text.trim()) && rowOption;
      const nextIndex = tokens.findIndex((candidate, index) => index > k && candidate.type !== 'space');
      const next = tokens[nextIndex];
      const paragraphMatch = next?.type === 'paragraph' && next.text.trim().match(TABLE_ATTR);
      const match = rowMatch || paragraphMatch;
      if (match) {
        const options = parseAttrs(match[1]);
        if (tableRecognized(options)) {
          if ('widths' in options) {
            const { widths, error } = tableWidths(options.widths, token.header.length);
            if (error) note(match[0], error);
            else token.amWidths = widths;
          }
          token.amTable = options;
          if (rowMatch) token.rows.pop();
          else tokens.splice(nextIndex, 1);
        } else {
          note(match[0], TABLE_HINT);
        }
      } else if (rowOption && !tableRecognized(parseAttrs(rowOption[1]))) {
        note(rowOption[0], TABLE_HINT);
      }
    } else if (token.type === 'list') {
      token.items.forEach((item) => tableOptions(item.tokens));
    } else if (token.type === 'blockquote') {
      tableOptions(token.tokens);
    }
  }
  return tokens;
}

// The token passes of md() and mdInline(). codeSpans() runs them too, so it sees the tokens the page renders.
const blockPass = (tokens) => filterBlocks(tableOptions(tokens), { lex: (source) => tableOptions(marked.lexer(source)), note });
const inlinePass = (tokens) => filterInline(tokens, note);
marked.use({ hooks: { processAllTokens: blockPass } });
inline.use({ hooks: { processAllTokens: inlinePass } });
marked.use({ extensions: [{
  name: 'table',
  renderer(token) {
    if (!token.amTable) return false;
    // Sorting and filtering need the page script, so a video scene leaves them out; column widths are plain layout and stay.
    const flags = tableInteractive ? TABLE_FLAGS.filter((flag) => token.amTable[flag] === true) : [];
    const widths = token.amWidths;
    if (!flags.length && !widths) return false;
    const attrs = `${flags.length ? ` data-am-table="${flags.join(' ')}"` : ''}${widths ? ` data-am-widths style="--am-table-min: ${Math.ceil(COLUMN_MIN * 100 / Math.min(...widths))}"` : ''}`;
    const cols = widths ? `<colgroup>${widths.map((width) => `<col style="width: ${width}%">`).join('')}</colgroup>\n` : '';
    const table = this.parser.renderer.table(token).replace('<table>\n', `<table${attrs}>\n${cols}`);
    if (!flags.includes('filter')) return table;
    const label = esc(tableUi?.filter ?? 'Filter table');
    return `<div class="am-table-controls" hidden><label class="am-table-filter"><span>${label}</span><input type="search" data-am-table-filter aria-label="${label}"></label></div>${table}`;
  },
}] });
const math = mathExtension({ enabled: () => mathOn, note: (at, message) => sink?.push({ at, message, math: true }) });
marked.use(math);
inline.use(math);

const STATUS = {
  ok: { cls: 'ok', icon: '✓' },
  no: { cls: 'no', icon: '✗' },
  warn: { cls: 'warn', icon: '!' },
};
const STATUS_ALIAS = { '✓': 'ok', '✔': 'ok', '✗': 'no', '✘': 'no', '⚠': 'warn' };

export function statusHtml(word, label = '') {
  const kind = STATUS[STATUS_ALIAS[word] ?? word];
  if (!kind) return null;
  const text = label.trim();
  return `<span class="am-status am-status--${kind.cls}"><span class="am-status-icon" aria-hidden="true">${kind.icon}</span>${text ? `<span class="am-status-text">${text}</span>` : ''}</span>`;
}

// A paragraph that holds only an image becomes a figure; the alt text is its caption.
const IMAGE_ONLY = /<p>\s*(<img\b[^>]*>)\s*<\/p>/g;

// The status word must open the cell; the label after it may hold inline HTML (code, em, strong, a) but never crosses a cell boundary.
const CELL_STATUS = /<td([^>]*)>\s*(ok|no|warn|✓|✔|✗|✘|⚠)(?:\s+((?:(?!<\/?td\b)[\s\S])*?))?\s*<\/td>/g;

function figure(img) {
  const alt = img.match(/\salt="([^"]*)"/)?.[1];
  return `<figure class="am-figure">${img}${alt ? `<figcaption>${alt}</figcaption>` : ''}</figure>`;
}

function decorate(html) {
  return html
    .replace(/<table(?=>| data-am-)/g, '<div class="am-table-wrap"><table')
    .replace(/<\/table>/g, '</table></div>')
    .replace(IMAGE_ONLY, (_, img) => figure(img))
    .replace(CELL_STATUS, (_, attrs, word, label = '') => `<td${attrs}>${statusHtml(word, label)}</td>`);
}

// CommonMark takes a space in a link destination only inside <…>, so marked would leave ![alt](a b.png) as text. Wrap such a destination; code spans are skipped.
// A destination may hold balanced (…) such as "Screenshot (1).png".
const SPACED_IMAGE = /(`[^`\n]*`)|(!\[[^\]\n]*\]\()\s*((?:[^()<>"\n]|\([^()<>"\n]*\))*?)(\s+"[^"\n]*")?\s*\)/g;

function wrapSpacedImages(text) {
  return text.replace(SPACED_IMAGE, (whole, code, head, dest, title = '') => (code || !/\s/.test(dest) ? whole : `${head}<${dest}>${title})`));
}

export function md(text, { ui, interactive = true } = {}) {
  const outerUi = tableUi;
  const outerInteractive = tableInteractive;
  tableUi = ui?.table;
  tableInteractive = interactive;
  try {
    return decorate(marked.parse(wrapSpacedImages(String(text ?? ''))));
  } finally {
    tableUi = outerUi;
    tableInteractive = outerInteractive;
  }
}

// Every inline code span the page shows, in source order: [{ text, line }], line being the 0-based line of the span in text. Code blocks
// hold no spans, and image alt text shows as plain text, so neither gives one.
// The lexer and token passes are those of md(), or of mdInline() with inline: true, so a span here is a span on the page. The notes
// those passes make are dropped: they belong to the render, not to this read.
// Each token is found by its raw text inside its parent's part of the source, after the sibling before it. So a span's text that
// also stands in a link title, a link destination or alt text earlier in the source cannot take its place. A token whose raw text
// is not in the source as written (lines of a quote, without the >) leaves its children to search the rest of its parent's part.
// Spans are located in the same wrapped text the lexer reads; wrapping adds no line, so the line counts in text too.
export function codeSpans(text, { inline: inlineField = false } = {}) {
  const source = wrapSpacedImages(String(text ?? ''));
  const spans = [];
  const lineAt = (index) => source.slice(0, index).split('\n').length - 1;
  // { at, length } of the earliest place of raw in source[from, to), or null. A table cell drops the \\ of an escaped pipe before it is
  // lexed, so a raw text with a | is looked for with the pipes escaped too.
  const find = (raw, from, to) => {
    const places = (raw.includes('|') ? [raw, raw.replaceAll('|', '\\|')] : [raw])
      .map((written) => ({ at: source.indexOf(written, from), length: written.length }))
      .filter(({ at, length }) => at >= 0 && at + length <= to);
    return places.sort((a, b) => a.at - b.at)[0] ?? null;
  };
  // Walks tokens inside source[from, to) and returns where the last one found ends.
  const walk = (tokens, from, to) => {
    let cursor = from;
    for (const token of Array.isArray(tokens) ? tokens : []) {
      const found = token.raw ? find(token.raw, cursor, to) : null;
      const start = found ? found.at : cursor;
      const end = found ? found.at + found.length : to;
      let inner = start;
      if (token.type === 'codespan') spans.push({ text: token.text, line: lineAt(start) });
      else if (token.type !== 'image') {
        inner = walk(token.tokens, inner, end);
        inner = walk(token.items, inner, end);
        for (const row of [token.header, ...(token.rows ?? [])]) {
          for (const cell of Array.isArray(row) ? row : []) inner = walk(cell.tokens, inner, end);
        }
      }
      cursor = found ? end : Math.max(cursor, inner);
    }
    return cursor;
  };
  const outer = sink;
  sink = null;
  try {
    walk(inlineField ? inlinePass(Lexer.lexInline(source, inline.defaults)) : blockPass(marked.lexer(source)), 0, source.length);
  } finally {
    sink = outer;
  }
  return spans;
}

export function mdInline(text) {
  return inline.parseInline(wrapSpacedImages(String(text ?? '')));
}
