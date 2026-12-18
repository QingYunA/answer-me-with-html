// DOM adapter for the sheet's justified ("photo wall") layout. Not a module: compose.js puts it after src/runtime/layout-plan.js
// (which defines planLayout and the shared STEP, MAX_SCALE, MIN_SCALE) inside one function scope of the page script.
//
// It measures every panel at sampled widths, asks planLayout for rows and column widths, and applies them with flexbox.
// The rendered HTML keeps the plain CSS grid: with JavaScript off, at the single-column breakpoint, or while printing, the grid is what
// shows (the planned widths belong to the screen width, so print never gets a mix of the two); after printing the layout comes back.

// A diagram is never drawn under MIN_SCALE of its natural width, the floor the planner keeps: below it the text is too small to read,
// so its figure scrolls sideways instead. This covers what the planner does not size: the plain grid, a phone, a one-panel page and a
// panel that holds more than the diagram. The svg width follows the reader's text size (page.js), so the floor follows am-scale;
// restore() puts it back after resetting the inline styles. Printing drops it (base.css).
const floorDiagrams = () => {
  for (const svg of document.querySelectorAll('.am-diagram:not(.am-lightbox-canvas) > svg')) {
    const width = Number(svg.getAttribute('width'));
    if (width > 0) svg.style.minWidth = `${Math.floor(width * MIN_SCALE)}px`;
  }
};
floorDiagrams();
addEventListener('am-scale', floorDiagrams);

const grid = document.querySelector('.am-grid');
const panels = grid ? [...grid.children].filter((el) => el.classList.contains('am-panel')) : [];

if (panels.length > 1) {
  const SINGLE_COLUMN = '(max-width: 760px)'; // the single-column breakpoint in src/themes/base.css
  const TWO_COLUMNS = '(max-width: 1100px)'; // below this the CSS grid has two columns
  const SAMPLE_STEP = 20; // width sampling step, px; the planner interpolates between samples
  // The width floors are text sizes (px at scale 1). They take the page scale on every pass, so a runtime change of --am-scale re-plans.
  const TEXT_MIN = 260; // text keeps at least about 16 CJK characters per line
  const TABLE_COL_MIN = 96; // per table column, px
  const TABLE_COL_COMFORT = 220; // a table column this wide reads three or four words per line
  const TABLE_WORD_MAX = 160; // a longer word (an id, a path) counts as this wide and may break inside its cell when room is short
  const KV_COL_MIN = 120; // per key-value column, px: a value of two short words stays on one line
  const DIAGRAM_MIN = 160;
  const RESIZE_DELAY = 150;
  const pageScale = () => {
    const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--am-scale'));
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  };
  const OVERFLOWING = '.am-table-wrap, .am-diagram, .am-annot-scroll, pre';

  // The first-row cells of each table carry the column widths fitTables() sets, so restore() resets them too.
  // A table with author widths ({table widths=...}) keeps them: it is left out of the comfortable widths and fitTables(), and its
  // panel is planned from the table's own minimum width (--am-table-min).
  const tables = [...grid.querySelectorAll('.am-table-wrap > table:not([data-am-widths])')];
  const headCells = (table) => [...(table.rows[0]?.cells ?? [])];
  const original = new Map([grid, ...panels, ...grid.querySelectorAll('.am-diagram > svg'), ...tables.flatMap(headCells)].map((el) => [el, el.getAttribute('style')]));
  const restoreStyle = (el) => (original.get(el) === null ? el.removeAttribute('style') : el.setAttribute('style', original.get(el)));

  // Back to the plain grid markup and styles.
  const restore = () => {
    for (const box of grid.querySelectorAll(':scope > .am-col')) box.replaceWith(...box.children);
    for (const el of original.keys()) restoreStyle(el);
    for (const table of tables) table.classList.remove('am-table-fit');
    floorDiagrams();
  };

  // The author's width hint, rendered as data-span only when the author wrote one. The inline grid-column is the no-JavaScript fallback
  // and may hold spans the server added, so it is never read here.
  const spanHint = (el) => Number(el.dataset.span) || 1;
  const diagramOnly = (el) => {
    const body = el.querySelector(':scope > .am-panel-body');
    return body && body.children.length === 1 ? body.querySelector(':scope > .am-diagram > svg') : null;
  };
  const naturalWidth = (svg) => Number(svg.getAttribute('width')) || 0;

  // The width each column of a table reads well at: its natural width, but no wider than TABLE_COL_COMFORT unless its longest word
  // needs more. Below it the cells wrap one word per line, so a panel with a table is not planned narrower than the sum, and
  // fitTables() keeps each column at its share (the browser would otherwise give the room to the longest column).
  // A column's floor is its longest word, but no more than TABLE_WORD_MAX: a long id would otherwise hold its column at full width and
  // leave a prose column one word per line. fitTables() lets such a word break (am-table-fit) when the table is short of room.
  const columnWidths = new Map();
  function comfortableWidth(table, scale) {
    const saved = table.getAttribute('style');
    const columns = (width) => {
      table.style.width = width;
      return headCells(table).map((cell) => cell.getBoundingClientRect().width);
    };
    const most = columns('max-content');
    const unbroken = columns('min-content');
    const least = unbroken.map((w) => Math.min(w, TABLE_WORD_MAX * scale));
    if (saved === null) table.removeAttribute('style');
    else table.setAttribute('style', saved);
    // A max-content column comes out a fraction under its text in Chrome, enough to wrap the last word, so it gets one pixel more.
    const want = most.map((w, i) => Math.min(Math.ceil(w) + 1, Math.max(least[i], TABLE_COL_COMFORT * scale)));
    // unbroken: each column's longest word. A column the browser lays out is at least that wide, whatever its min-width, so
    // fitTables() turns am-table-fit on when the columns would not fit at those widths, even if the capped widths do.
    columnWidths.set(table, { least, want, unbroken });
    return want.reduce((sum, w) => sum + w, 0);
  }

  // After the layout: each column gets at least its comfortable width, scaled down toward its longest word when the panel came out
  // narrower than planned (a page narrower than the table), so a table scrolls sideways only when even its longest words do not fit.
  function fitTables() {
    for (const [table, { least, want, unbroken }] of columnWidths) {
      // Each width is rounded up to a whole pixel (a column a fraction too narrow wraps its last word), so keep a pixel per column spare.
      const room = table.parentElement.clientWidth - want.length;
      const low = least.reduce((s, w) => s + w, 0);
      const high = want.reduce((s, w) => s + w, 0);
      const k = high > room ? Math.max(0, (room - low) / (high - low || 1)) : 1;
      const widths = want.map((w, i) => Math.ceil(least[i] + (w - least[i]) * k));
      headCells(table).forEach((cell, i) => { cell.style.minWidth = `${widths[i]}px`; });
      // Without am-table-fit a column holds its longest word, so a long id can widen the table past the room the widths left.
      const whole = widths.reduce((s, w, i) => s + Math.max(w, unbroken[i]), 0);
      table.classList.toggle('am-table-fit', high > room || whole > room);
    }
  }

  // Height (and, for panels with tables or code, the narrowest width without sideways scrolling) at sampled widths.
  // Only one panel is displayed while it is measured, so each width change lays out that panel alone.
  function measure(width) {
    const scale = pageScale();
    grid.style.display = 'block';
    for (const el of panels) {
      el.style.display = 'none';
      el.style.boxSizing = 'border-box';
      for (const svg of el.querySelectorAll('.am-diagram > svg')) {
        svg.style.width = '100%';
        svg.style.maxWidth = `${naturalWidth(svg) * MAX_SCALE}px`;
      }
    }
    const info = panels.map((el) => {
      const svg = diagramOnly(el);
      const svgs = [...el.querySelectorAll('.am-diagram > svg')];
      const scrollers = el.querySelectorAll(OVERFLOWING);
      const tableCols = Math.max(0, ...[...el.querySelectorAll('table tr:first-child')].map((tr) => tr.children.length));
      el.style.display = '';
      el.style.width = `${width}px`;
      const pad = svg ? el.offsetWidth - svg.parentElement.clientWidth : 0;
      const natural = svg ? naturalWidth(svg) : 0;
      const shrunk = Math.max(0, ...svgs.map((s) => naturalWidth(s) * MIN_SCALE)) + (svg ? pad : 34);
      const tableFloors = [...el.querySelectorAll('.am-table-wrap > table:not([data-am-widths])')].map((t) => comfortableWidth(t, scale) + el.offsetWidth - t.parentElement.clientWidth);
      const widthFloors = [...el.querySelectorAll('.am-table-wrap > table[data-am-widths]')].map((t) => (Number.parseFloat(t.style.getPropertyValue('--am-table-min')) || TABLE_COL_MIN) * scale + el.offsetWidth - t.parentElement.clientWidth);
      // A key-value grid gets the same care: the room a table gains must not squeeze a neighbouring grid to one word per line.
      const kvs = [...el.querySelectorAll('.am-kv')].map((kv) => (Number(kv.style.getPropertyValue('--kv-cols')) || 1) * KV_COL_MIN * scale + el.offsetWidth - kv.clientWidth);
      const floor = svg ? Math.max(DIAGRAM_MIN * scale, natural * MIN_SCALE + pad) : Math.max(TEXT_MIN * scale, shrunk, tableCols * TABLE_COL_MIN * scale + 34, ...tableFloors, ...widthFloors, ...kvs);
      const from = Math.min(width, Math.floor(floor / STEP) * STEP);
      const samples = [];
      let fits = null;
      for (let w = from; ; w += SAMPLE_STEP) {
        w = Math.min(w, width);
        el.style.width = `${w}px`;
        if (fits === null && !svg && scrollers.length && ![...scrollers].some((s) => s.scrollWidth > s.clientWidth + 1)) fits = w;
        samples.push({ w, h: el.offsetHeight });
        if (w === width) break;
      }
      el.style.display = 'none';
      return {
        samples,
        minWidth: svg ? floor : Math.max(floor, fits ?? (scrollers.length ? width : 0)),
        maxWidth: svg ? natural * MAX_SCALE + pad : Infinity,
        natural,
        pad,
        span: spanHint(el),
      };
    });
    for (const el of panels) {
      el.style.display = '';
      el.style.width = '';
    }
    return info;
  }

  // Each column gets a fixed width. A row adds up to the full width, so flex-wrap breaks rows by itself.
  // Stacked panels go into a column wrapper whose last panel absorbs the extra height.
  function apply(plan, gap) {
    grid.style.display = 'flex';
    grid.style.flexWrap = 'wrap';
    grid.style.alignItems = 'stretch';
    grid.style.gap = `${gap}px`;
    for (const el of panels) {
      el.style.gridColumn = '';
      el.style.gridRow = '';
      el.style.flex = '0 0 auto';
    }
    for (const row of plan.rows) {
      for (const col of row.columns) {
        const width = `${col.width}px`;
        if (col.panels.length === 1) {
          panels[col.panels[0]].style.width = width;
          continue;
        }
        const box = document.createElement('div');
        box.className = 'am-col';
        box.style.cssText = `width:${width};flex:0 0 auto;display:flex;flex-direction:column;gap:${gap}px`;
        panels[col.panels[0]].before(box);
        for (const k of col.panels) {
          panels[k].style.width = '';
          box.append(panels[k]);
        }
        panels[col.panels[col.panels.length - 1]].style.flex = '1 1 auto';
      }
    }
  }

  // Diagram-only panels show their diagram at most at the top of the page's scale band; a wider panel gains empty space instead.
  function capDiagrams(maxScale) {
    for (const el of panels) {
      const svg = diagramOnly(el);
      if (svg) svg.style.maxWidth = `${naturalWidth(svg) * maxScale}px`;
    }
  }

  const containerWidth = () => Math.floor(grid.getBoundingClientRect().width);

  function justify() {
    if (printing || printQuery.matches) return;
    try {
      // A vertical scrollbar can appear or vanish once the rows change height; plan again if the width moved.
      // A later pass plans for the width the previous layout left, not the grid's: restoring the grid first would bring back the
      // grid's scrollbar, so a page whose grid scrolls and whose rows do not (or the reverse) would never settle.
      let planned = -1;
      let laidOut = NaN;
      for (let pass = 0; pass < 3 && planned !== laidOut; pass++) {
        restore();
        if (matchMedia(SINGLE_COLUMN).matches) return;
        planned = pass === 0 ? containerWidth() : laidOut;
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        const cols = Math.max(1, Number(getComputedStyle(grid).getPropertyValue('--cols')) || 3);
        const plan = planLayout({ width: planned, gap, cols: matchMedia(TWO_COLUMNS).matches ? Math.min(cols, 2) : cols, panels: measure(planned) });
        apply(plan, gap);
        capDiagrams(plan.maxScale);
        fitTables();
        laidOut = containerWidth();
      }
      // The width never settled: columns planned for another width would overflow or leave gaps, so show the plain grid.
      if (planned !== laidOut) restore();
    } catch {
      restore();
    }
  }

  // Printing: back to the plain grid (spans and all), and the layout again afterwards. Browsers disagree on which of the
  // `beforeprint` event and the print media query change fires first, or at all, so listen to both; both are idempotent.
  // While `printing` is set (beforeprint to afterprint) justify() does nothing, so a late resize cannot bring flex widths into the print layout.
  let printing = false;
  const printQuery = matchMedia('print');
  let timer = 0;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(justify, RESIZE_DELAY);
  };
  const toPrint = () => {
    clearTimeout(timer);
    restore();
  };
  justify();
  addEventListener('resize', later);
  let widthFrame = 0;
  addEventListener('am-reader-width', () => {
    if (widthFrame) return;
    clearTimeout(timer);
    widthFrame = requestAnimationFrame(() => {
      widthFrame = 0;
      justify();
    });
  });
  // A reader's text size changes every panel's text widths and heights, so the sheet is planned again like a resize.
  addEventListener('am-scale', later);
  addEventListener('beforeprint', () => {
    printing = true;
    toPrint();
  });
  addEventListener('afterprint', () => {
    printing = false;
    later();
  });
  printQuery.addEventListener('change', (e) => (e.matches ? toPrint() : later()));
  // Late changes to panel heights: web fonts arriving, and images inside the grid finishing their load (load does not bubble, so capture it).
  // Only images: a <style> or <iframe> fires load again each time the layout moves its panel into or out of a column, which would loop.
  document.fonts?.ready.then(later);
  grid.addEventListener('load', (e) => {
    if (e.target instanceof HTMLImageElement || e.target instanceof SVGImageElement) later();
  }, true);
  // Switching theme changes paddings and fonts, hence panel heights.
  document.querySelector('[data-am="theme"]')?.addEventListener('click', later);
}
