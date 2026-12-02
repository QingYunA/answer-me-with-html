// Diff blocks: ```diff file=src/code.js holds a unified diff the model pastes; the CLI draws it with red and green lines and two gutters.
// parseDiff reads the text into rows, diffRowsHtml draws them. Rows keep the text as written, so Copy gives the diff back.

import { esc } from './svg/text.js';
import { tokensOf, wordDiff } from './word-diff.js';

// line: the line in the block, from 1. src/code.js turns it into a CodeError with DIFF_EXAMPLE.
export class DiffError extends Error {
  constructor(message, line) {
    super(message);
    this.name = 'DiffError';
    this.line = line;
  }
}

export const DIFF_EXAMPLE = '```diff file=src/code.js\n@@ -60,3 +60,3 @@\n export function parseCodeArgs(args) {\n-  const attrs = parseAttrs(args);\n+  const attrs = parseAttrs(args, { diff: true });\n   const opts = {};\n```';

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
// Lines of a git header that are not drawn. "---" / "+++" need the pair test below, because "--- x" can also be a removed line.
const GIT_HEAD = /^(?:diff --git |index |new file mode |deleted file mode |old mode |new mode |similarity index |rename (?:from|to) )/;
const ELLIPSIS = /^ ?(?:…|\.\.\.)\s*$/;
const KIND = { '+': 'add', '-': 'del', ' ': 'ctx' };

// "+++ b/src/code.js\t2024-01-01" → "src/code.js"; /dev/null names no file.
const headPath = (line) => {
  const path = line.slice(4).split('\t')[0].trim().replace(/^[ab]\//, '');
  return path === '/dev/null' ? '' : path;
};

// text: the block body; start: the number the first line gets when there is no @@ header (or undefined).
// Returns { rows: [{ kind, text, o, n }], title, add, del, numbered, newLines, warnings }. kind is add, del, ctx, hunk or meta (not drawn).
export function parseDiff(text, start) {
  const lines = text.split('\n');
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  const numbered = start !== undefined || lines.some((l) => HUNK.test(l));
  const rows = [];
  const warnings = [];
  const newLines = new Set();
  let title = '';
  let from = '';
  let o = start ?? 1;
  let n = start ?? 1;
  let hunk = null;
  let started = false;
  const closeHunk = () => {
    if (hunk && (hunk.got.o !== hunk.want.o || hunk.got.n !== hunk.want.n)) {
      warnings.push({ rule: 'diff-counts', message: `the hunk "${hunk.header}" has ${hunk.got.o} old and ${hunk.got.n} new lines, but its header says ${hunk.want.o} and ${hunk.want.n}. Fix the numbers in the @@ line, or add the missing lines` });
    }
    hunk = null;
  };
  // Between files, or before the first line of a hunk, "---" and "+++" are the file header; inside a hunk they are removed and added lines.
  const preamble = () => (!hunk && !started) || (hunk && hunk.got.o >= hunk.want.o && hunk.got.n >= hunk.want.n);
  lines.forEach((line, i) => {
    const fail = (message) => { throw new DiffError(message, i + 1); };
    const meta = () => rows.push({ kind: 'meta', text: line });
    if (line.startsWith('diff --git ')) { closeHunk(); started = false; from = ''; return meta(); }
    if (GIT_HEAD.test(line) || line.startsWith('\\')) return meta();
    if (preamble() && line.startsWith('--- ') && lines[i + 1]?.startsWith('+++ ')) { from = headPath(line); return meta(); }
    if (preamble() && line.startsWith('+++ ') && rows[rows.length - 1]?.text.startsWith('--- ')) {
      title ||= headPath(line) || from;
      return meta();
    }
    const m = line.match(HUNK);
    if (m) {
      closeHunk();
      o = Number(m[1]);
      n = Number(m[3]);
      hunk = { header: m[0], want: { o: m[2] === undefined ? 1 : Number(m[2]), n: m[4] === undefined ? 1 : Number(m[4]) }, got: { o: 0, n: 0 } };
      return rows.push({ kind: 'hunk', text: line });
    }
    if (line.startsWith('@@')) fail(`line ${i + 1} is not a hunk header; write it as @@ -60,4 +60,5 @@ (old start and count, new start and count)`);
    if (ELLIPSIS.test(line)) fail(`line ${i + 1} stands for cut lines: the gutter cannot know how many lines were skipped. Split the diff into two hunks, each with its own @@ header`);
    if (!rows.length && line === '') return;
    const kind = line === '' ? 'ctx' : KIND[line[0]];
    if (!kind) fail(`line ${i + 1} is not a diff line ("${line.length > 40 ? `${line.slice(0, 40)}…` : line}"); start it with +, -, a space or @@. A line of code that did not change starts with a space`);
    started = true;
    const row = { kind, text: line };
    if (kind !== 'add') { row.o = o++; if (hunk) hunk.got.o++; }
    if (kind !== 'del') { row.n = n; newLines.add(n++); if (hunk) hunk.got.n++; }
    rows.push(row);
  });
  closeHunk();
  const count = (kind) => rows.filter((r) => r.kind === kind).length;
  return { rows, title, add: count('add'), del: count('del'), numbered, newLines, warnings };
}

// The rows of one kind from index `from` up to the first row of another kind.
function runOf(rows, from, kind) {
  const end = rows.findIndex((r, k) => k >= from && r.kind !== kind);
  return rows.slice(from, end === -1 ? rows.length : end);
}

// Above this many token pairs, two lines are not compared and stay whole. A 400-character line has about 150 tokens.
const MAX_LINE_TOKEN_PAIRS = 250_000;
// All the comparisons in one block together cover at most this many token pairs, so a block of long, unrelated lines still
// renders in a fraction of a second. A pair that does not fit in what is left stays whole.
const MAX_BLOCK_TOKEN_PAIRS = 50_000_000;

// In a run of - lines followed by a run of + lines, each - line pairs with the first + line not taken yet that differs from it
// in a few words (see src/word-diff.js). A new bullet written above an edited one then does not hide the edit. A "\ No newline
// at end of file" row does not end a run. A file header (diff --git, ---, +++) does, so lines of two files never pair.
// Returns Map: row → the word segments of that row, for both rows of each pair.
function wordPairs(rows) {
  const lines = rows.filter((r) => !(r.kind === 'meta' && r.text.startsWith('\\')));
  const tokens = new Map(lines.filter((r) => r.kind === 'del' || r.kind === 'add').map((r) => [r, tokensOf(r.text.slice(1))]));
  const segmentsByRow = new Map();
  let tokenPairsLeft = MAX_BLOCK_TOKEN_PAIRS;
  lines.forEach((row, i) => {
    if (row.kind !== 'del' || lines[i - 1]?.kind === 'del') return;
    const dels = runOf(lines, i, 'del');
    const adds = runOf(lines, i + dels.length, 'add');
    for (const del of dels) {
      for (const add of adds) {
        const tokenPairs = tokens.get(del).length * tokens.get(add).length;
        if (segmentsByRow.has(add) || tokenPairs > MAX_LINE_TOKEN_PAIRS || tokenPairs > tokenPairsLeft) continue;
        tokenPairsLeft -= tokenPairs;
        const words = wordDiff(tokens.get(del), tokens.get(add));
        if (!words) continue;
        segmentsByRow.set(del, words.del).set(add, words.ins);
        break;
      }
    }
  });
  return segmentsByRow;
}

// One span per row; data-o / data-n hold the old and new number (the gutters are drawn by CSS), hl: the new-side numbers to mark.
// A row with word marks keeps its text in .am-ln-text, because the row is a flex box and a bare <del> would be a box of its own.
export function diffRowsHtml({ rows, numbered }, hl) {
  const segmentsByRow = wordPairs(rows);
  return rows.map((r) => {
    const marked = r.n !== undefined && hl.has(r.n) ? ' am-ln--hl' : '';
    const nums = numbered ? `${r.o === undefined ? '' : ` data-o="${r.o}"`}${r.n === undefined ? '' : ` data-n="${r.n}"`}` : '';
    const segments = segmentsByRow.get(r);
    const tag = r.kind === 'del' ? 'del' : 'ins';
    const words = segments?.some((s) => s.changed) ? segments.map((s) => (s.changed ? `<${tag}>${esc(s.text)}</${tag}>` : esc(s.text))).join('') : null;
    return `<span class="am-ln am-ln--${r.kind}${marked}"${nums}>${words === null ? esc(r.text) : `<span class="am-ln-text">${esc(r.text[0])}${words}</span>`}</span>`;
  }).join('');
}
