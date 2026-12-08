// Not a module: compose.js puts it after explorer-math.js, inside one function scope with explorer-view.js.
// The canvas of one level: the frame (.am-steps-diagram) clips the figure, and the view (--ex-x, --ex-y, --ex-s) moves and scales it. The numbers are in explorer-math.js.
const REVEAL_INSET = { left: 24, top: 24, right: 24, bottom: 64 };
const ZOOM_STEP = 1.25;
const DRAG_PX = 4;
const SVG_NS = 'http://www.w3.org/2000/svg';
const inExplorer = () => document.documentElement.classList.contains('am-ex');

const icon = (paths) => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6');
  svg.setAttribute('stroke-linecap', 'round');
  svg.innerHTML = paths;
  return svg;
};
const ICONS = {
  plus: '<path d="M3 8h10M8 3v10"/>',
  minus: '<path d="M3 8h10"/>',
  fit: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>',
  side: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M10 3v10"/>',
};

function createCanvas(frame, { labels, reduced, rtl, onSide }) {
  const stage = frame.querySelector(':scope > figure');
  const svg = stage.querySelector(':scope > svg');
  const box = svg.viewBox.baseVal;
  const sample = svg.querySelector('.am-node-text');
  let view = { scale: 1, x: 0, y: 0 };
  let fitted = true;
  frame.style.setProperty('--ex-vw', box.width);
  frame.style.setProperty('--ex-vh', box.height);

  const size = () => ({ w: frame.clientWidth, h: frame.clientHeight });
  const buttons = {};
  const apply = () => {
    stage.style.setProperty('--ex-x', `${view.x}px`);
    stage.style.setProperty('--ex-y', `${view.y}px`);
    stage.style.setProperty('--ex-s', String(view.scale));
    buttons.out?.setAttribute('aria-disabled', String(view.scale <= ZOOM_MIN + 1e-6));
    buttons.in?.setAttribute('aria-disabled', String(view.scale >= ZOOM_MAX - 1e-6));
  };
  const set = (next, glide = false) => {
    view = next;
    if (glide && !reduced()) {
      stage.classList.add('am-ex-glide');
      clearTimeout(set.timer);
      set.timer = setTimeout(() => stage.classList.remove('am-ex-glide'), 400);
    } else {
      stage.classList.remove('am-ex-glide');
    }
    apply();
  };

  const fit = () => {
    const { w, h } = size();
    if (!w || !h) return;
    const text = parseFloat(getComputedStyle(sample ?? svg).fontSize) || 13;
    fitted = true;
    set(fitView({ vw: box.width, vh: box.height, w, h: Math.max(1, h - 36), pad: 28, text, rtl: rtl() }));
  };
  const zoom = (next, px, py) => {
    const to = zoomAt(view, next, px, py);
    if (to.scale === view.scale) return;
    fitted = false;
    set(to);
  };
  const zoomBy = (factor) => {
    const { w, h } = size();
    zoom(view.scale * factor, w / 2, h / 2);
  };
  const reveal = (node) => {
    const b = node.getBBox();
    const left = view.x + b.x * view.scale;
    const top = view.y + b.y * view.scale;
    const to = panInto(view, { left, top, right: left + b.width * view.scale, bottom: top + b.height * view.scale }, size(), REVEAL_INSET);
    if (to.x === view.x && to.y === view.y) return;
    fitted = false;
    set(to, true);
  };

  const tool = (name, label, paths, run) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'am-btn am-ex-btn';
    b.dataset.ex = name;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.append(icon(paths));
    b.addEventListener('click', (e) => {
      if (b.getAttribute('aria-disabled') === 'true') return;
      run(e);
    });
    buttons[name] = b;
    return b;
  };
  const bar = document.createElement('div');
  bar.className = 'am-ex-zoom';
  bar.dataset.exportSkip = '';
  bar.setAttribute('role', 'group');
  bar.append(
    tool('out', labels.zoomOut, ICONS.minus, () => zoomBy(1 / ZOOM_STEP)),
    tool('in', labels.zoomIn, ICONS.plus, () => zoomBy(ZOOM_STEP)),
    tool('fit', labels.fit, ICONS.fit, fit),
    tool('side', labels.collapse, ICONS.side, onSide),
  );
  bar.querySelector('[data-ex="side"]').setAttribute('aria-expanded', 'true');
  frame.append(bar);

  frame.addEventListener('wheel', (e) => {
    if (!inExplorer()) return;
    e.preventDefault();
    const rect = frame.getBoundingClientRect();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    zoom(view.scale * Math.exp(-Math.max(-200, Math.min(200, dy)) * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });

  const pointers = new Map();
  let drag = null;
  let pinch = null;
  const at = (e) => {
    const rect = frame.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  frame.addEventListener('pointerdown', (e) => {
    if (!inExplorer() || e.button !== 0 || e.target.closest('.am-ex-zoom')) return;
    pointers.set(e.pointerId, at(e));
    if (pointers.size === 1) {
      drag = { id: e.pointerId, from: at(e), view, moving: false };
    } else if (pointers.size === 2) {
      drag = null;
      pinch = { ...spread(), view };
    }
  });
  frame.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
      release(e);
      return;
    }
    pointers.set(e.pointerId, at(e));
    if (pinch && pointers.size === 2) {
      const now = spread();
      const scale = clampZoom(pinch.view.scale * (now.d / pinch.d));
      const [cx, cy] = [(pinch.x - pinch.view.x) / pinch.view.scale, (pinch.y - pinch.view.y) / pinch.view.scale];
      fitted = false;
      set({ scale, x: now.x - cx * scale, y: now.y - cy * scale });
    } else if (drag && e.pointerId === drag.id) {
      const now = at(e);
      const [dx, dy] = [now.x - drag.from.x, now.y - drag.from.y];
      if (!drag.moving && Math.hypot(dx, dy) > DRAG_PX) {
        drag.moving = true;
        frame.setPointerCapture(e.pointerId);
        frame.classList.add('am-ex-panning');
      }
      if (drag.moving) {
        fitted = false;
        set({ ...drag.view, x: drag.view.x + dx, y: drag.view.y + dy });
      }
    }
  });
  const release = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      drag = null;
      frame.classList.remove('am-ex-panning');
    }
  };
  frame.addEventListener('pointerup', release);
  frame.addEventListener('pointercancel', release);
  frame.addEventListener('dblclick', (e) => {
    if (inExplorer() && !e.target.closest('.am-node, .am-ex-zoom')) fit();
  });
  frame.addEventListener('focusin', (e) => {
    const target = e.target.closest?.('g.am-node');
    if (target && inExplorer() && e.target.matches(':focus-visible')) reveal(target);
  });

  new ResizeObserver(() => { if (fitted && inExplorer()) fit(); }).observe(frame);
  return { fit, reveal, zoomBy, scale: () => view.scale, buttons };
}
