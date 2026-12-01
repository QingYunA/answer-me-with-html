// Word marks inside a diff block: a - line and the + line it pairs with are compared word by word, so the reader sees which
// few words changed in a long line. src/diff.js pairs the lines and draws the marks.

// A word, a run of spaces, or one other character. Han and kana text has no spaces, so each of those characters is a word.
const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}';
const TOKEN = new RegExp(`[${CJK}]|(?:(?![${CJK}])[\\p{L}\\p{M}\\p{N}_])+|\\s+|[^\\s\\p{L}\\p{M}\\p{N}_]`, 'gu');
// Above this many token pairs the lines are not compared and stay whole. A 400-character line has about 150 tokens.
const MAX_TOKEN_PAIRS = 250_000;
// Two lines that share less than this part of their text (spaces not counted) are a rewrite, not an edit, and stay whole.
const MIN_SHARED = 0.5;

const nonSpaceLength = (text) => text.replace(/\s+/g, '').length;

// The longest common subsequence of two token lists, walked from the start: [['same' | 'del' | 'ins', token]].
function tokenSteps(a, b) {
  const width = b.length + 1;
  const common = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i * width + j] = a[i] === b[j] ? common[(i + 1) * width + j + 1] + 1 : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
    }
  }
  const steps = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      steps.push(['same', a[i]]);
      i++;
      j++;
    } else if (j < b.length && (i === a.length || common[i * width + j + 1] >= common[(i + 1) * width + j])) steps.push(['ins', b[j++]]);
    else steps.push(['del', a[i++]]);
  }
  return steps;
}

// One side (del or ins) of the steps as segments in line order: { text, changed }. A run of spaces between two changed
// segments of the same side joins them, so "Undo on save" → "UNDO in SETTINGS" is one mark on each side, not three.
function sideSegments(steps, side) {
  const segments = steps.filter(([kind]) => kind === 'same' || kind === side).reduce((out, [kind, token]) => {
    const changed = kind === side;
    const last = out[out.length - 1];
    return last?.changed === changed ? [...out.slice(0, -1), { text: last.text + token, changed }] : [...out, { text: token, changed }];
  }, []);
  return segments.reduce((out, segment, k) => {
    const prev = out[out.length - 1];
    const joinsPrev = prev?.changed && (segment.changed || (/^\s+$/.test(segment.text) && segments[k + 1]?.changed));
    return joinsPrev ? [...out.slice(0, -1), { text: prev.text + segment.text, changed: true }] : [...out, segment];
  }, []);
}

// The word changes from one line to the other (diff markers cut off), or null when the lines are too different or too long to
// compare. Returns { del, ins }: the segments of each line, { text, changed }, in line order.
export function wordDiff(before, after) {
  const a = before.match(TOKEN) ?? [];
  const b = after.match(TOKEN) ?? [];
  if (a.length * b.length > MAX_TOKEN_PAIRS) return null;
  const steps = tokenSteps(a, b);
  const shared = nonSpaceLength(steps.filter(([kind]) => kind === 'same').map(([, token]) => token).join(''));
  const total = nonSpaceLength(before) + nonSpaceLength(after);
  if (total > 0 && (2 * shared) / total < MIN_SHARED) return null;
  return { del: sideSegments(steps, 'del'), ins: sideSegments(steps, 'ins') };
}
