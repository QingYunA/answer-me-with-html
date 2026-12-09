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
      label: joinLines((el.dataset.label ?? '').split('\\n')),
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
      parentId: panel.dataset.parent ?? null,
      drills: new Map([...svg.querySelectorAll('g.am-node[data-drill]')].map((g) => [g.dataset.key, g.dataset.drill])),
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
      open: button('am-ex-open am-btn', labels.open),
    };
    level.nameEl = make('h3', 'am-ex-name');
    level.nameEl.tabIndex = -1;
    level.listHead.tabIndex = -1;
    level.subEl = make('p', 'am-ex-sub');
    level.open.hidden = true;
    level.nodeHead.append(level.back, level.nameEl, level.subEl, level.open);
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
  const byId = new Map(levels.map((level) => [level.id, level]));
  const nav = { level: levels[0], item: null };
  const parentOf = (level) => byId.get(level.parentId);
  const trail = (level) => (level ? [...trail(parentOf(level)), level] : []);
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
  const crumbs = make('nav', 'am-ex-crumbs');
  crumbs.setAttribute('aria-label', labels.breadcrumb);
  const play = button('am-btn am-ex-play', labels.play);
  const view = button('am-btn');
  view.dataset.am = 'view';
  head.append(tabs, play, crumbs);
  toolbar.append(view);

  const resizer = make('div', 'am-ex-resizer');
  resizer.setAttribute('role', 'separator');
  resizer.setAttribute('aria-orientation', 'vertical');
  resizer.setAttribute('aria-label', labels.resize);
  resizer.tabIndex = 0;
  main.append(resizer);

  const paint = () => {
    const level = nav.level;
    const lit = nav.item == null ? null : litNodes(level.edges, nav.item);
    for (const [key, node] of level.nodes) {
      node.classList.toggle('am-ex-sel', key === nav.item);
      node.classList.toggle('am-ex-dim', lit != null && !lit.has(key));
      if (key === nav.item) node.setAttribute('aria-current', 'true');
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
    main.classList.toggle('am-ex-has-sel', nav.item != null);
    main.classList.toggle('am-ex-first', nav.level === levels[0]);
    const step = nav.item == null ? -1 : level.stepOf.get(nav.item) ?? -1;
    level.items.forEach((li, i) => li.classList.toggle('am-ex-cur', i === step));
    if (nav.item != null) fillNode(level, step);
  };

  function fillNode(level, step) {
    const node = level.nodes.get(nav.item);
    level.nameEl.replaceChildren();
    if (step >= 0) level.nameEl.append(make('span', 'am-ex-num', String(step + 1)));
    level.nameEl.append(nav.item);
    const sub = joinLines((node.dataset.sub ?? '').split('\\n'));
    level.subEl.textContent = sub;
    level.subEl.hidden = !sub;
    const near = neighbours(level.edges, nav.item);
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
    const target = byId.get(level.drills.get(nav.item));
    level.open.hidden = !target;
    if (target) level.open.setAttribute('aria-label', fill(labels.openNamed, { title: target.title }));
  }

  const addressOf = ({ level, item }) => `#${level.id}${item == null ? '' : `/${encodeURIComponent(item)}`}`;
  function readAddress(hash) {
    const overview = { level: levels[0], item: null };
    const raw = hash.slice(1);
    const slash = raw.indexOf('/');
    try {
      const level = byId.get(decodeURIComponent(slash < 0 ? raw : raw.slice(0, slash)));
      const item = slash < 0 ? null : decodeURIComponent(raw.slice(slash + 1));
      return level && (item === null || level.nodes.has(item)) ? { level, item } : overview;
    } catch {
      return overview;
    }
  }
  function writeAddress(mode) {
    if (!root.classList.contains('am-ex')) return;
    try {
      history[`${mode}State`](null, '', addressOf(nav));
    } catch {
      // pushState and replaceState throw in a sandboxed frame and on a data: URL
    }
  }

  let driving = false;
  const driveSteps = (level, i) => {
    if (i === level.currentStep()) return;
    driving = true;
    if (i < 0) level.steps.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    else level.entries[i].click();
    driving = false;
  };

  function select(key, { drive = true, announce = true, history = 'replace' } = {}) {
    const level = nav.level;
    const next = key != null && level.nodes.has(key) ? key : null;
    const moved = next !== nav.item;
    const was = nav.item;
    nav.item = next;
    if (drive) driveSteps(level, next == null ? -1 : level.stepOf.get(next) ?? -1);
    paint();
    if (!moved) return;
    if (history) writeAddress(history);
    layout.scrollTop = 0;
    if (next != null) level.canvas.reveal(level.nodes.get(next));
    if (!announce) return;
    const quiet = (next ?? was) != null && level.stepOf.has(next ?? was);
    if (next != null) live.textContent = quiet ? '' : fill(labels.selected, { name: next });
    else live.textContent = quiet ? '' : labels.cleared;
  }

  function renderCrumbs() {
    const chain = trail(nav.level);
    const list = make('ol', 'am-ex-crumb-list');
    list.append(...chain.map((level, i) => {
      const here = i === chain.length - 1;
      const crumb = here ? make('span', 'am-ex-crumb') : button('am-ex-crumb');
      crumb.append(make('span', 'am-ex-tab-id', level.id), level.title);
      if (here) crumb.setAttribute('aria-current', 'page');
      else crumb.addEventListener('click', () => openLevel(level, { focus: true }));
      const li = document.createElement('li');
      li.append(crumb);
      return li;
    }));
    crumbs.replaceChildren(list);
  }

  function openLevel(level, { item, history = 'push', focus = false } = {}) {
    if (level !== nav.level) {
      stopPlay();
      nav.level.panel.classList.remove('am-ex-current');
      select(null, { announce: false, history: null });
      nav.level = level;
      nav.item = level.keys[level.currentStep()] ?? null;
      level.panel.classList.add('am-ex-current');
      for (const l of levels) {
        if (l === level) l.tab.setAttribute('aria-current', 'page');
        else l.tab.removeAttribute('aria-current');
      }
      renderCrumbs();
      paint();
      layout.scrollTop = 0;
      level.canvas.fit();
      if (nav.item != null) level.canvas.reveal(level.nodes.get(nav.item));
      if (history) writeAddress(history);
      live.textContent = fill(labels.opened, { id: level.id, title: level.title });
      if (focus) (nav.item == null ? level.listHead : level.nameEl).focus({ preventScroll: true });
    }
    if (item !== undefined) select(item, { announce: false, history: null });
  }

  for (const level of levels) {
    level.frame.addEventListener('click', (e) => {
      const node = e.target.closest('g.am-node[data-key]');
      if (node && level === nav.level) select(node.dataset.key);
    });
    level.frame.addEventListener('dblclick', (e) => {
      const target = byId.get(e.target.closest?.('g.am-node[data-drill]')?.dataset.drill);
      if (target && level === nav.level && inExplorer()) openLevel(target);
    });
    level.open.addEventListener('click', () => openLevel(byId.get(level.drills.get(nav.item)), { focus: true }));
    level.frame.addEventListener('keydown', (e) => {
      const node = e.target.closest?.('g.am-node[data-key]');
      if (!node || (e.key !== 'Enter' && e.key !== ' ') || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      select(node.dataset.key);
    });
    level.back.addEventListener('click', () => {
      const step = nav.item == null ? undefined : level.stepOf.get(nav.item);
      select(null);
      layout.scrollTop = 0;
      (step == null ? level.listHead : level.entries[step]).focus({ preventScroll: true });
    });
    new MutationObserver(() => {
      if (level !== nav.level) return;
      const step = level.currentStep();
      if (step >= 0) {
        if (level.keys[step] !== nav.item) select(level.keys[step], { drive: false });
      } else if (nav.item != null && level.stepOf.has(nav.item)) {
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
    select(nav.level.keys[playAt]);
    playAt += 1;
    if (playAt >= nav.level.keys.length) stopPlay();
  }
  play.addEventListener('click', () => {
    if (timer != null) return stopPlay();
    if (!nav.level.keys.length) return;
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

  const escapeTo = ({ level, item }) => (item != null ? { item: null } : parentOf(level) ? { level: parentOf(level) } : null);
  // An open image lightbox or menu closes on this Esc by itself: the lightbox listens on window, after this, and the browser closes a popover after the keydown.
  const overlayOpen = () => document.body.classList.contains('am-image-lightbox-open')
    || [...document.querySelectorAll('[popover], #am-export')].some((el) => el.classList.contains('is-open') || (el.popover != null && el.matches(':popover-open')));
  let escapeFrom = nav;
  document.addEventListener('keydown', (e) => {
    if (!driving && e.key === 'Escape') escapeFrom = overlayOpen() ? null : { ...nav };
  }, true);

  document.addEventListener('keydown', (e) => {
    if (driving || !root.classList.contains('am-ex') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, textarea, select')) return;
    if (e.key === 'Escape') {
      const to = escapeFrom && escapeTo(escapeFrom);
      if (to?.level) openLevel(to.level, { focus: true });
      else if (to) select(null);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const forward = (e.key === 'ArrowRight') !== rtl();
      nav.level.steps.querySelector(`.am-steps-bar [data-steps="${forward ? 'next' : 'prev'}"]`)?.click();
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

  let started = false;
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
    else if (started) writeAddress('replace');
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

  nav.level.panel.classList.add('am-ex-current');
  nav.level.tab.setAttribute('aria-current', 'page');
  setView(true);
  renderCrumbs();
  paint();
  measure();
  const follow = () => {
    stopPlay();
    const to = readAddress(location.hash);
    openLevel(to.level, { item: to.item, history: null });
  };
  addEventListener('hashchange', () => {
    if (root.classList.contains('am-ex')) follow();
  });
  follow();
  started = true;
}
