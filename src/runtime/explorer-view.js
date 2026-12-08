// Not a module: compose.js puts it after explorer-math.js and explorer-canvas.js, inside one function scope.
// The explorer view of an explorer page: a second layout of the Document view's elements. The class am-ex on the root turns it on; a level's
// diagram becomes the canvas, and the level's text, step bar and list become the sidebar. src/runtime/steps.js keeps the steps: this script
// drives it through its own controls (an entry, the Previous and Next buttons, Esc) and follows what it selects.
const main = document.querySelector('main.am-explorer');
if (main) {
  const root = document.documentElement;
  const labels = JSON.parse(main.dataset.ex);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rtl = () => getComputedStyle(root).direction === 'rtl';
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (m, key) => (key in values ? String(values[key]) : m));
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    node.className = cls;
    node.dataset.exportSkip = '';
    if (text != null) node.textContent = text;
    return node;
  };
  const button = (cls, text) => Object.assign(make('button', cls, text), { type: 'button' });

  const head = main.querySelector('.am-head');
  const toolbar = document.querySelector('.am-toolbar');
  const layout = main.querySelector('.am-doc-layout');

  function initLevel(panel) {
    const steps = panel.querySelector('.am-steps');
    const frame = steps.querySelector('.am-steps-diagram');
    const list = steps.querySelector('.am-steps-list');
    const svg = frame.querySelector('figure > svg');
    const nodes = new Map([...svg.querySelectorAll('g.am-node[data-key]')].map((g) => [g.dataset.key, g]));
    const edges = [...svg.querySelectorAll('g[data-from]')].map((el) => ({
      el,
      from: el.dataset.from,
      to: el.dataset.to,
      both: el.querySelector('.am-edge')?.hasAttribute('marker-start') ?? false,
      label: joinLines([...el.querySelectorAll('.am-edge-label text')].map((line) => line.textContent)),
    }));
    const items = [...list.querySelectorAll(':scope > li[data-item]')];
    const keys = items.map((_, i) => svg.querySelector(`g.am-node[data-link="${i}"]`)?.dataset.key);
    for (const marker of svg.querySelectorAll('defs marker')) {
      const lit = marker.cloneNode(true);
      lit.id = `${marker.id}-lit`;
      lit.querySelector('path')?.classList.add('am-arrow--lit');
      marker.after(lit);
    }
    const level = {
      id: panel.dataset.level,
      title: panel.querySelector('.am-panel-head h2')?.textContent ?? panel.dataset.level,
      panel,
      steps,
      frame,
      list,
      nodes,
      edges,
      items,
      keys,
      entries: items.map((li) => li.querySelector('.am-steps-entry')),
      stepOf: new Map(keys.map((key, i) => [key, i])),
      currentStep: () => {
        const on = list.querySelector('.am-steps-entry.am-step-current');
        return on ? Number(on.dataset.link) : -1;
      },
      listHead: make('h3', 'am-ex-list-head', labels.items),
      nodeHead: make('div', 'am-ex-nodehead'),
      related: make('div', 'am-ex-related'),
      back: button('am-ex-back', labels.back),
    };
    level.nameEl = make('h3', 'am-ex-name');
    level.nameEl.tabIndex = -1;
    level.listHead.tabIndex = -1;
    level.subEl = make('p', 'am-ex-sub');
    level.nodeHead.append(level.back, level.nameEl, level.subEl);
    list.before(level.listHead, level.nodeHead);
    list.after(level.related);
    arrange(level);
    level.canvas = createCanvas(frame, { labels, reduced, rtl, onSide: toggleSide });
    return level;
  }

  function arrange(level) {
    const plan = listOrder(level.items.map((li) => li.dataset.group));
    level.items.forEach((li, i) => {
      li.style.order = plan.order[i];
      li.classList.toggle('am-ex-split', i === plan.split);
    });
    for (const h of plan.headings) {
      const li = make('li', 'am-ex-group', h.name);
      li.setAttribute('aria-hidden', 'true');
      li.style.order = h.order;
      level.list.append(li);
    }
  }

  const levels = [...main.querySelectorAll('section.am-panel[data-level]')].map(initLevel);
  let current = levels[0];
  let sel = null;
  let timer = null;
  let playAt = 0;

  const live = make('div', 'am-visually-hidden');
  live.setAttribute('aria-live', 'polite');
  main.append(live);

  const tabs = make('nav', 'am-ex-tabs');
  tabs.setAttribute('aria-label', labels.levels);
  for (const level of levels) {
    level.tab = button('am-ex-tab');
    level.tab.append(make('span', 'am-ex-tab-id', level.id), level.title);
    level.tab.addEventListener('click', () => openLevel(level));
    tabs.append(level.tab);
  }
  const play = button('am-btn am-ex-play', labels.play);
  const view = button('am-btn');
  view.dataset.am = 'view';
  head.append(tabs, play);
  toolbar.append(view);

  const resizer = make('div', 'am-ex-resizer');
  resizer.setAttribute('role', 'separator');
  resizer.setAttribute('aria-orientation', 'vertical');
  resizer.setAttribute('aria-label', labels.resize);
  resizer.tabIndex = 0;
  main.append(resizer);

  const paint = () => {
    const level = current;
    const lit = sel == null ? null : litNodes(level.edges, sel);
    for (const [key, node] of level.nodes) {
      node.classList.toggle('am-ex-sel', key === sel);
      node.classList.toggle('am-ex-dim', lit != null && !lit.has(key));
      if (key === sel) node.setAttribute('aria-current', 'true');
      else node.removeAttribute('aria-current');
    }
    for (const edge of level.edges) {
      const on = lit != null && lit.has(edge.from) && lit.has(edge.to);
      edge.el.classList.toggle('am-ex-dim', lit != null && !on);
      edge.el.classList.toggle('am-ex-lit', on);
      for (const path of edge.el.querySelectorAll('.am-edge')) {
        for (const attr of ['marker-start', 'marker-end']) {
          const value = path.getAttribute(attr);
          if (value) path.setAttribute(attr, on ? value.replace(/(-lit)?\)$/, '-lit)') : value.replace(/-lit\)$/, ')'));
        }
      }
    }
    main.classList.toggle('am-ex-has-sel', sel != null);
    main.classList.toggle('am-ex-first', current === levels[0]);
    const step = sel == null ? -1 : level.stepOf.get(sel) ?? -1;
    level.items.forEach((li, i) => li.classList.toggle('am-ex-cur', i === step));
    if (sel != null) fillNode(level, step);
  };

  function fillNode(level, step) {
    const node = level.nodes.get(sel);
    level.nameEl.replaceChildren();
    if (step >= 0) level.nameEl.append(make('span', 'am-ex-num', String(step + 1)));
    level.nameEl.append(sel);
    const sub = joinLines([...node.querySelectorAll('.am-node-sub')].map((line) => line.textContent));
    level.subEl.textContent = sub;
    level.subEl.hidden = !sub;
    const near = neighbours(level.edges, sel);
    const rows = near.map((n) => {
      const mark = { in: rtl() ? '→' : '←', out: rtl() ? '←' : '→', both: '↔' }[n.dir];
      const word = { in: labels.incoming, out: labels.outgoing, both: labels.twoWay }[n.dir];
      const row = button('am-ex-rel');
      row.dataset.key = n.key;
      row.dataset.dir = n.dir;
      row.setAttribute('aria-label', `${n.key}, ${word}${n.label ? `: ${n.label}` : ''}`);
      const name = make('span', 'am-ex-rel-name', n.key);
      const n1 = level.stepOf.get(n.key);
      if (n1 != null) name.prepend(make('span', 'am-ex-num', String(n1 + 1)));
      row.append(name, make('span', 'am-ex-rel-dir', `${mark} ${word}${n.label ? ` · ${n.label}` : ''}`));
      row.addEventListener('click', () => {
        select(n.key);
        level.nameEl.focus({ preventScroll: true });
      });
      return row;
    });
    level.related.replaceChildren(...(rows.length ? [make('h4', 'am-ex-related-head', labels.related), ...rows] : []));
  }

  let driving = false;
  const driveSteps = (level, i) => {
    if (i === level.currentStep()) return;
    driving = true;
    if (i < 0) level.steps.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    else level.entries[i].click();
    driving = false;
  };

  function select(key, { drive = true, announce = true } = {}) {
    const level = current;
    const next = key != null && level.nodes.has(key) ? key : null;
    const moved = next !== sel;
    const was = sel;
    sel = next;
    if (drive) driveSteps(level, next == null ? -1 : level.stepOf.get(next) ?? -1);
    paint();
    if (!moved) return;
    layout.scrollTop = 0;
    if (next != null) level.canvas.reveal(level.nodes.get(next));
    if (!announce) return;
    const quiet = (next ?? was) != null && level.stepOf.has(next ?? was);
    if (next != null) live.textContent = quiet ? '' : fill(labels.selected, { name: next });
    else live.textContent = quiet ? '' : labels.cleared;
  }

  function openLevel(level) {
    if (level === current) return;
    stopPlay();
    current.panel.classList.remove('am-ex-current');
    select(null, { announce: false });
    live.textContent = '';
    current = level;
    sel = level.keys[level.currentStep()] ?? null;
    level.panel.classList.add('am-ex-current');
    for (const l of levels) {
      if (l === level) l.tab.setAttribute('aria-current', 'page');
      else l.tab.removeAttribute('aria-current');
    }
    paint();
    layout.scrollTop = 0;
    level.canvas.fit();
    if (sel != null) level.canvas.reveal(level.nodes.get(sel));
  }

  for (const level of levels) {
    level.frame.addEventListener('click', (e) => {
      const node = e.target.closest('g.am-node[data-key]');
      if (node && level === current) select(node.dataset.key);
    });
    level.frame.addEventListener('keydown', (e) => {
      const node = e.target.closest?.('g.am-node[data-key]');
      if (!node || (e.key !== 'Enter' && e.key !== ' ') || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      select(node.dataset.key);
    });
    level.back.addEventListener('click', () => {
      const step = sel == null ? undefined : level.stepOf.get(sel);
      select(null);
      layout.scrollTop = 0;
      (step == null ? level.listHead : level.entries[step]).focus({ preventScroll: true });
    });
    new MutationObserver(() => {
      if (level !== current) return;
      const step = level.currentStep();
      if (step >= 0) {
        if (level.keys[step] !== sel) select(level.keys[step], { drive: false });
      } else if (sel != null && level.stepOf.has(sel)) {
        select(null, { drive: false });
      }
    }).observe(level.list, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  function stopPlay() {
    clearInterval(timer);
    timer = null;
    play.textContent = labels.play;
  }
  function tick() {
    select(current.keys[playAt]);
    playAt += 1;
    if (playAt >= current.keys.length) stopPlay();
  }
  play.addEventListener('click', () => {
    if (timer != null) return stopPlay();
    if (!current.keys.length) return;
    playAt = 0;
    play.textContent = labels.stop;
    timer = setInterval(tick, 1600);
    tick();
  });
  const touched = (e) => {
    if (timer != null && e.isTrusted && !play.contains(e.target)) stopPlay();
  };
  document.addEventListener('pointerdown', touched, true);
  document.addEventListener('keydown', touched, true);

  document.addEventListener('keydown', (e) => {
    if (driving || !root.classList.contains('am-ex') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, textarea, select')) return;
    if (e.key === 'Escape') {
      if (sel != null) select(null);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const forward = (e.key === 'ArrowRight') !== rtl();
      current.steps.querySelector(`.am-steps-bar [data-steps="${forward ? 'next' : 'prev'}"]`)?.click();
      e.preventDefault();
    }
  });

  const SIDE_MIN = 240;
  const sideMax = () => Math.max(SIDE_MIN, Math.min(640, innerWidth - 280));
  const setSide = (px) => {
    root.style.setProperty('--ex-side', `${Math.round(Math.min(sideMax(), Math.max(SIDE_MIN, px)))}px`);
  };
  function toggleSide() {
    const collapsed = root.classList.toggle('am-ex-collapsed');
    for (const level of levels) {
      const b = level.canvas.buttons.side;
      b.setAttribute('aria-expanded', String(!collapsed));
      b.title = collapsed ? labels.expand : labels.collapse;
      b.setAttribute('aria-label', b.title);
    }
  }
  resizer.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    resizer.setPointerCapture(e.pointerId);
    resizer.classList.add('am-ex-dragging');
  });
  resizer.addEventListener('pointermove', (e) => {
    if (resizer.hasPointerCapture(e.pointerId)) setSide(rtl() ? e.clientX : innerWidth - e.clientX);
  });
  resizer.addEventListener('pointerup', (e) => {
    resizer.releasePointerCapture(e.pointerId);
    resizer.classList.remove('am-ex-dragging');
  });
  resizer.addEventListener('dblclick', () => root.style.removeProperty('--ex-side'));
  resizer.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const now = layout.getBoundingClientRect().width;
    setSide(now + ((e.key === 'ArrowLeft') !== rtl() ? 24 : -24));
  });

  function setView(on) {
    root.classList.toggle('am-ex', on);
    view.textContent = on ? labels.documentView : labels.explorerView;
    for (const level of levels) {
      for (const [key, node] of level.nodes) {
        if (node.hasAttribute('data-link')) continue;
        if (on) {
          node.tabIndex = 0;
          node.setAttribute('role', 'button');
          node.setAttribute('aria-label', key);
        } else {
          for (const attr of ['tabindex', 'role', 'aria-label']) node.removeAttribute(attr);
        }
      }
    }
    if (!on) stopPlay();
  }
  view.addEventListener('click', () => setView(!root.classList.contains('am-ex')));

  const exportMenu = document.getElementById('am-export');
  const exportButton = document.querySelector('[data-am="export"]');
  if (exportMenu && exportButton) {
    let suspended = false;
    const resume = () => {
      if (!suspended || exportButton.hasAttribute('aria-busy')) return;
      suspended = false;
      setView(true);
    };
    exportMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-export="copy"], [data-export="download"]');
      if (!item || item.getAttribute('aria-disabled') === 'true' || !root.classList.contains('am-ex')) return;
      suspended = true;
      setView(false);
      setTimeout(resume, 400);
    }, true);
    new MutationObserver(resume).observe(exportButton, { attributes: true, attributeFilter: ['aria-busy'] });
  }

  const measure = () => {
    const bar = toolbar.getBoundingClientRect();
    root.style.setProperty('--ex-bar-w', `${Math.ceil(bar.width)}px`);
    root.style.setProperty('--ex-bar-h', `${Math.ceil(bar.height)}px`);
    root.style.setProperty('--ex-head-h', `${Math.ceil(head.getBoundingClientRect().height)}px`);
  };
  const sizes = new ResizeObserver(measure);
  sizes.observe(head, { box: 'border-box' });
  sizes.observe(toolbar);

  current.panel.classList.add('am-ex-current');
  current.tab.setAttribute('aria-current', 'page');
  setView(true);
  paint();
  measure();
}
