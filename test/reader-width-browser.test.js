import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { connect, devtoolsUrl, findChrome } from '../src/video/export.js';
import { renderDoc } from '../src/render.js';

const storedWidth = "localStorage.getItem('am-reader-width:' + (document.querySelector('main[data-am-resizable]').classList.contains('am-sheet') ? 'sheet' : 'doc'))";
const chromePath = findChrome();
const skip = process.env.AM_E2E !== '1' ? 'set AM_E2E=1' : !chromePath ? 'Chrome not found' : typeof WebSocket === 'undefined' ? 'Node 22 required' : false;

test('reader width drag, Escape persistence and 900px header', { skip }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'am-reader-width-test-'));
  let chrome, cdp;
  try {
    const file = join(dir, 'page.html');
    writeFileSync(file, renderDoc('---\ntitle: Reader width regression header\n---\n\n## Panel\n\nSome content.', {}, {}, { resize: true }).html);
    chrome = spawn(chromePath, ['--headless=new', '--window-size=900,900', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    cdp = await connect(await devtoolsUrl(chrome, 35000));
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    await cdp.send('Target.activateTarget', { targetId });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => cdp.send(method, params, sessionId);
    const browserErrors = [];
    let monitoring = true;
    const watch = async method => {
      while (monitoring) {
        const event = await cdp.once(method);
        browserErrors.push({ method, event });
      }
    };
    void watch('Runtime.exceptionThrown');
    void watch('Log.entryAdded');
    await send('Runtime.enable');
    await send('Log.enable');
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    };
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
    const open = async ({ reload = false, path = file } = {}) => {
      const loaded = cdp.once('Page.loadEventFired');
      if (reload) await send('Page.reload', {});
      else await send('Page.navigate', { url: pathToFileURL(path).href });
      await loaded;
      await send('Page.bringToFront');
      for (let i = 0; i < 60; i++) {
        if (await evaluate(reload
          ? "document.querySelector('.am-width-handle')?.hasAttribute('aria-valuenow')"
          : "document.querySelector('.am-width-handle')?.getBoundingClientRect().height > 0")) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      assert.fail('Width handles did not become visible');
    };
    await open();
    await evaluate(`(async () => {
      await document.fonts.ready;
      let previous = '', stable = 0;
      for (let frame = 0; frame < 120; frame++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        const current = document.documentElement.style.getPropertyValue('--am-bar-w');
        stable = current && current === previous ? stable + 1 : 0;
        if (stable >= 3) return;
        previous = current;
      }
      throw new Error('header reservation did not settle before dragging');
    })()`);
    const header = await evaluate(`(() => { const r = document.querySelector('.am-head').getBoundingClientRect(); return {left:r.left,right:r.right,width:r.width}; })()`);
    assert.ok(header.width > 0 && header.left >= 0 && header.right <= 900, JSON.stringify(header));
    const handle = await evaluate(`(() => { const r = document.querySelector('.am-width-handle[data-side="right"]').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+Math.min(r.height/2,30)}; })()`);
    const width = () => evaluate("document.querySelector('main[data-am-resizable]').getBoundingClientRect().width");
    const before = await width();
    const reservation = () => evaluate("parseFloat(document.documentElement.style.getPropertyValue('--am-bar-w'))");
    const originalReservation = await reservation();
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: handle.x, y: handle.y });
    assert.notEqual(await evaluate("getComputedStyle(document.querySelector('.am-width-handle[data-side=right]'), '::after').content"), 'none', 'hover must have a visible indicator');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: handle.x, y: handle.y, button: 'left', buttons: 1, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: handle.x - 80, y: handle.y, button: 'left', buttons: 1 });
    const key = async (key, code, n) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: n, nativeVirtualKeyCode: n }); };
    const draft = await width();
    assert.ok(draft < before - 50, 'pointer must change the draft width');
    assert.equal(await evaluate("document.body.classList.contains('am-width-drag') && document.activeElement.matches('.am-width-handle')"), true);
    await key('ArrowLeft', 'ArrowLeft', 37);
    await key('End', 'End', 35);
    assert.equal(await width(), draft);
    assert.equal(await evaluate(storedWidth), null);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: handle.x - 80, y: handle.y, button: 'left', buttons: 0, clickCount: 1 });
    const dragged = await width();
    assert.ok(dragged < before - 50, `${before} -> ${dragged}`);
    await key('Escape', 'Escape', 27);
    assert.ok(Math.abs(await width() - dragged) < 2, 'Escape after pointerup must not undo the drag');
    const narrowedReservation = await reservation();
    assert.ok(narrowedReservation < originalReservation, `header reservation must track the narrowed content: ${originalReservation} -> ${narrowedReservation}`);
    await open({ reload: true });
    assert.ok(Math.abs(await width() - dragged) < 2);
    await evaluate("document.querySelector('.am-width-handle[data-side=right]').focus()");
    await key('ArrowLeft', 'ArrowLeft', 37);
    assert.ok(await width() < dragged - 5);
    await key('Escape', 'Escape', 27);
    assert.ok(Math.abs(await width() - dragged) < 2);
    await open({ reload: true });
    assert.ok(Math.abs(await width() - dragged) < 2);

    // Use a real multi-panel sheet so the card planner runs, and inspect its
    // geometry before pointerup rather than only after the drag completes.
    const sheet = join(dir, 'sheet.html');
    writeFileSync(sheet, renderDoc('---\ntitle: Reflow\ncols: 3\n---\n\n## A First\n\nFirst card content.\n\n## B Second\n\nSecond card content.\n\n## C Third\n\nThird card content.\n\n## D Fourth\n\nFourth card content.', { template: 'sheet' }, {}, { resize: true }).html);
    await open({ path: sheet });
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false });
    await evaluate("document.querySelector('.am-panel-head h2').textContent = 'A very long unbroken card title SupercalifragilisticexpialidociousSupercalifragilisticexpialidocious'");
    await new Promise(resolve => setTimeout(resolve, 300));
    const titleGeometry = await evaluate(`(() => { const h = document.querySelector('.am-panel-head'); const t = h.querySelector('h2'); const a=h.getBoundingClientRect(), b=t.getBoundingClientRect(); return {headerLeft:a.left,headerRight:a.right,titleLeft:b.left,titleRight:b.right,titleScroll:t.scrollWidth,titleWidth:t.clientWidth,titleHeight:b.height,lineHeight:parseFloat(getComputedStyle(t).lineHeight),pageWidth:document.documentElement.scrollWidth}; })()`);
    assert.ok(titleGeometry.headerLeft >= 0 && titleGeometry.headerRight <= 320 && titleGeometry.titleLeft >= titleGeometry.headerLeft && titleGeometry.titleRight <= titleGeometry.headerRight && titleGeometry.titleScroll <= titleGeometry.titleWidth && titleGeometry.pageWidth <= 320 && titleGeometry.titleHeight > titleGeometry.lineHeight * 2, JSON.stringify(titleGeometry));
    await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 900, deviceScaleFactor: 1, mobile: false });
    const geometry = () => evaluate(`(() => {
      const cards = [...document.querySelectorAll('.am-panel')].map(p => { const r = p.getBoundingClientRect(); return {left:r.left,right:r.right}; });
      const handles = Object.fromEntries([...document.querySelectorAll('.am-width-handle')].map(h => { const r=h.getBoundingClientRect(); return [h.dataset.side, {x:r.left+r.width/2,y:r.top+Math.min(r.height/2,30)}]; }));
      return {cards,handles,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,drag:document.body.classList.contains('am-width-drag')};
    })()`);
    const columns = measured => new Set(measured.cards.map(c => Math.round(c.left))).size;
    const layout = async predicate => {
      let measured;
      for (let i = 0; i < 60; i++) {
        measured = await geometry();
        if (predicate(measured)) return measured;
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      assert.fail(JSON.stringify(measured));
    };
    for (const side of ['right', 'left']) {
      const wide = await layout(g => g.cards.length === 4 && columns(g) > 1 && g.handles.right.x > g.handles.left.x);
      const h = wide.handles[side];
      const dx = side === 'right' ? -250 : 250;
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x, y: h.y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: h.x, y: h.y, button: 'left', buttons: 1, clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h.x + dx, y: h.y, button: 'left', buttons: 1 });
      const narrow = await layout(g => g.drag && columns(g) < columns(wide) &&
        Math.abs(g.handles.left.x - Math.min(...g.cards.map(c => c.left))) < 2 &&
        Math.abs(g.handles.right.x - Math.max(...g.cards.map(c => c.right))) < 2);
      assert.ok(narrow.overflow <= 1, JSON.stringify(narrow));
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: h.x + dx, y: h.y, button: 'left', buttons: 0, clickCount: 1 });
      // Restore the full-width starting point for the other handle.
      await evaluate("document.querySelector('[data-width=reset]').click()");
      // Allow rendering and any deferred observer notifications to complete.
      await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      await new Promise(resolve => setTimeout(resolve, 100));
      assert.deepEqual(browserErrors.filter(error => JSON.stringify(error).includes('ResizeObserver loop completed with undelivered notifications')), [], `${side} drag emitted a ResizeObserver loop error`);
    }
    monitoring = false;

    // Desktop touch emulation retains a fine primary pointer while adding touch.
    await send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'desktop' });
    await evaluate("document.body.style.minHeight = '3000px'; scrollTo(0, 0)");
    const mixed = await evaluate(`(() => { const h=document.querySelector('.am-width-handle[data-side=right]'); const r=h.getBoundingClientRect(); return {fine:matchMedia('(pointer: fine)').matches, display:getComputedStyle(h).display, x:r.x+r.width/2, y:Math.min(r.y+100,500)}; })()`);
    if (mixed.fine) {
      assert.notEqual(mixed.display, 'none');
      const mixedStorage = await evaluate(storedWidth);
      await send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:mixed.x,y:mixed.y}] });
      for (const dy of [30,60,90,120]) { await send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:mixed.x,y:mixed.y-dy}] }); await new Promise(resolve => setTimeout(resolve, 30)); }
      await send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
      await new Promise(resolve => setTimeout(resolve, 300));
      assert.ok(await evaluate('scrollY') > 0, 'mixed touch gesture must scroll');
      assert.equal(await evaluate(storedWidth), mixedStorage);
    } else t.diagnostic(`Headless Chrome on Linux has no fine pointer, skipping the mixed-pointer scroll check: ${JSON.stringify(mixed)}`);

    // A genuine touch gesture near the edge must scroll, not resize.
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 600, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await evaluate("document.body.style.minHeight = '3000px'; scrollTo(0, 0)");
    const storageBeforeTouch = await evaluate(storedWidth);
    const displays = await evaluate("[...document.querySelectorAll('.am-width-handle')].map(h => getComputedStyle(h).display)");
    assert.ok(displays.length > 0 && displays.every(display => display === 'none'), JSON.stringify(displays));
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 12, y: 500 }] });
    for (const y of [450, 400, 350, 300, 250, 200]) {
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 12, y }] });
      await new Promise(resolve => setTimeout(resolve, 30));
    }
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await new Promise(resolve => setTimeout(resolve, 300));
    assert.ok(await evaluate('scrollY') > 0, 'touch gesture must scroll');
    assert.equal(await evaluate(storedWidth), storageBeforeTouch);
  } finally {
    cdp?.close();
    if (chrome && chrome.exitCode === null && chrome.signalCode === null) {
      await new Promise(resolve => {
        const timeout = setTimeout(resolve, 3000);
        chrome.once('close', () => { clearTimeout(timeout); resolve(); });
        chrome.kill();
      });
    }
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
      // Chrome helpers can still write to the profile after the browser exits.
      if (error.code !== 'ENOTEMPTY') throw error;
      t.diagnostic(`Chrome profile still busy during cleanup: ${error.message}`);
    }
  }
});

test('reader width carries from one doc page to the next, apart from sheets', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'am-reader-width-carry-'));
  let chrome, cdp;
  try {
    const docA = join(dir, 'a.html');
    const docB = join(dir, 'nested', 'b.html');
    const sheet = join(dir, 'sheet.html');
    mkdirSync(join(dir, 'nested'));
    writeFileSync(docA, renderDoc('---\ntitle: First answer\ntemplate: doc\n---\n\n## Panel\n\nSome content.', {}, {}, { resize: true }).html);
    writeFileSync(docB, renderDoc('---\ntitle: Second answer\ntemplate: doc\n---\n\n## Panel\n\nOther content.', {}, {}, { resize: true }).html);
    writeFileSync(sheet, renderDoc('---\ntitle: A sheet\ncols: 3\n---\n\n## A\n\nOne.\n\n## B\n\nTwo.', { template: 'sheet' }, {}, { resize: true }).html);
    chrome = spawn(chromePath, ['--headless=new', '--window-size=1800,900', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    cdp = await connect(await devtoolsUrl(chrome, 35000));
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    await cdp.send('Target.activateTarget', { targetId });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => cdp.send(method, params, sessionId);
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1800, height: 900, deviceScaleFactor: 1, mobile: false });
    const open = async path => {
      const loaded = cdp.once('Page.loadEventFired');
      await send('Page.navigate', { url: pathToFileURL(path).href });
      await loaded;
      for (let i = 0; i < 60; i++) {
        if (await evaluate("document.querySelector('.am-width-handle')?.hasAttribute('aria-valuenow')")) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      assert.fail('Width handles did not become ready');
    };
    const width = async () => Math.round(await evaluate("document.querySelector('main[data-am-resizable]').getBoundingClientRect().width"));

    await open(docA);
    assert.equal(await width(), 916);
    await evaluate("(() => { const n = document.querySelector('.am-width-panel [type=number]'); n.value = '620'; n.dispatchEvent(new Event('change', { bubbles: true })); })()");
    assert.equal(await width(), 620);

    await open(docB);
    assert.equal(await width(), 620, 'a second doc page at another path takes the saved width');

    await open(sheet);
    assert.equal(await width(), 1680, 'a sheet keeps its own default');

    await open(docB);
    await evaluate("document.querySelector('[data-width=reset]').click()");
    assert.equal(await width(), 916);
    await open(docA);
    assert.equal(await width(), 916, 'Reset clears the width for the next doc page');
  } finally {
    cdp?.close();
    if (chrome && chrome.exitCode === null && chrome.signalCode === null) {
      await new Promise(resolve => {
        const timeout = setTimeout(resolve, 3000);
        chrome.once('close', () => { clearTimeout(timeout); resolve(); });
        chrome.kill();
      });
    }
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
      if (error.code !== 'ENOTEMPTY') throw error;
    }
  }
});

test('reader width menu stays hidden without popovers, and the edge handles still work', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'am-reader-width-nopopover-'));
  let chrome, cdp;
  try {
    const file = join(dir, 'page.html');
    writeFileSync(file, renderDoc('---\ntitle: No popover\ntemplate: doc\n---\n\n## Panel\n\nSome content.', {}, {}, { resize: true }).html);
    chrome = spawn(chromePath, ['--headless=new', '--window-size=1440,900', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    cdp = await connect(await devtoolsUrl(chrome, 35000));
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    await cdp.send('Target.activateTarget', { targetId });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => cdp.send(method, params, sessionId);
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
      return result.result.value;
    };
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'delete HTMLElement.prototype.popover;' });
    const loaded = cdp.once('Page.loadEventFired');
    await send('Page.navigate', { url: pathToFileURL(file).href });
    await loaded;
    for (let i = 0; i < 60 && !(await evaluate("document.querySelector('.am-width-handle')?.hasAttribute('aria-valuenow')")); i++) await new Promise(resolve => setTimeout(resolve, 50));

    const shown = await evaluate("[...document.querySelectorAll('.am-width-trigger, .am-width-panel')].map(el => ({ hidden: el.hidden, display: getComputedStyle(el).display }))");
    assert.deepEqual(shown, [{ hidden: true, display: 'none' }, { hidden: true, display: 'none' }]);
    const width = () => evaluate("Math.round(document.querySelector('main[data-am-resizable]').getBoundingClientRect().width)");
    assert.equal(await width(), 916);
    await evaluate("document.querySelector('.am-width-handle[data-side=right]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))");
    assert.equal(await width(), 900, 'the edge handles still set the width');
  } finally {
    cdp?.close();
    if (chrome && chrome.exitCode === null && chrome.signalCode === null) {
      await new Promise(resolve => {
        const timeout = setTimeout(resolve, 3000);
        chrome.once('close', () => { clearTimeout(timeout); resolve(); });
        chrome.kill();
      });
    }
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (error) {
      if (error.code !== 'ENOTEMPTY') throw error;
    }
  }
});
