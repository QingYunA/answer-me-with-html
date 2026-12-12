// The numbers of the explorer view (zoom limits, fit, pan, the order of the item list, the neighbours of a node). Plain functions, so a test imports
// them; compose.js drops the `export` keyword and puts them in front of the explorer view in one function scope of the page script.
export const ZOOM_MIN = 0.2;
export const ZOOM_MAX = 6;
export const TEXT_MIN = 11;
const LIST_STRIDE = 100000;

export const clampZoom = (scale) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, scale));

// A diagram of vw x vh in a frame of w x h with pad around it: the scale that shows all of it, never above 1 and never below the one that keeps
// its text (text px at scale 1) at TEXT_MIN. A diagram that does not fit at that scale starts at the pad on the start side and the reader pans.
export function fitView({ vw, vh, w, h, pad, text, rtl = false }) {
  const floor = Math.max(ZOOM_MIN, TEXT_MIN / text);
  const scale = clampZoom(Math.max(floor, Math.min((w - 2 * pad) / vw, (h - 2 * pad) / vh, 1)));
  const [cw, ch] = [vw * scale, vh * scale];
  const x = cw <= w - 2 * pad ? (w - cw) / 2 : rtl ? w - pad - cw : pad;
  const y = ch <= h - 2 * pad ? (h - ch) / 2 : pad;
  return { scale, x, y };
}

// Zoom to `next` (kept inside the limits) with the point (px, py) of the frame staying where it is.
export function zoomAt(view, next, px, py) {
  const scale = clampZoom(next);
  const r = scale / view.scale;
  return { scale, x: px - (px - view.x) * r, y: py - (py - view.y) * r };
}

// Move the view the least that brings `box` (in frame coordinates) inside the frame with `inset` around it; a box larger than the room
// lines up with its near edge.
export function panInto(view, box, frame, inset) {
  const move = (lo, hi, size, near, far) => {
    if (hi - lo > size - near - far || lo < near) return near - lo;
    return hi > size - far ? size - far - hi : 0;
  };
  return { ...view, x: view.x + move(box.left, box.right, frame.w, inset.left, inset.right), y: view.y + move(box.top, box.bottom, frame.h, inset.top, inset.bottom) };
}

// The item list shows the steps under a heading for each flow group. groups is the group of each step, in step order (undefined for a step
// outside every group). Groups come in the order of their first step, the steps of a group keep their order, steps outside every group come
// last. order is a CSS `order` for each step, headings one for each group, split the step that opens the part outside every group (-1: none).
export function listOrder(groups) {
  const names = [...new Set(groups.filter(Boolean))];
  const rank = (g) => (g ? names.indexOf(g) : names.length);
  return {
    order: groups.map((g, i) => rank(g) * LIST_STRIDE + i + 1),
    headings: names.map((name, r) => ({ name, order: r * LIST_STRIDE })),
    split: names.length ? groups.findIndex((g) => !g) : -1,
  };
}

// edges: { from, to, both, label } by node name. A neighbour comes once for each edge, marked as coming in, going out or both ways.
export function neighbours(edges, key) {
  const found = [];
  for (const e of edges) {
    if (e.from === e.to) continue;
    if (e.from === key) found.push({ key: e.to, dir: e.both ? 'both' : 'out', label: e.label });
    else if (e.to === key) found.push({ key: e.from, dir: e.both ? 'both' : 'in', label: e.label });
  }
  return found;
}

// The nodes that stay at full strength with `key` selected: the node and its neighbours.
export const litNodes = (edges, key) => new Set([key, ...neighbours(edges, key).map((n) => n.key)]);

// Same class as HAN_KANA in src/svg/text.js, which wraps Han and Kana between characters and other text at a space.
// Written as code points: the compatibility ideograph U+F900 looks the same as U+8C48, which would take in Hangul.
const HAN_KANA = /[\u2E80-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\u3000-\u303F]/;
export const joinLines = (lines) => lines
  .map((line) => line.trim())
  .filter(Boolean)
  .reduce((out, line) => (!out ? line : HAN_KANA.test(out.at(-1)) || HAN_KANA.test(line[0]) ? out + line : `${out} ${line}`), '');
