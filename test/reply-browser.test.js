// Browser seam for answering on the page: render a page with asks, then pick, comment, open Reply and reload in headless Chrome.
// Needs Chrome, so it runs only with AM_E2E=1 (CI job `video`) like test/layout-browser.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connect, devtoolsUrl, findChrome } from '../src/video/export.js';
import { startServer, pageLink, pageToken } from '../src/serve.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CHROME = findChrome();
const SKIP = process.env.AM_E2E !== '1'
  ? 'set AM_E2E=1 to run the browser reply tests'
  : !CHROME ? 'no Chrome found (set AM_CHROME)' : typeof WebSocket === 'undefined' ? 'needs Node 22 (built-in WebSocket)' : false;

const DRAFT = `---
title: Cache for the session store
lang: en
---
## A The cache keeps sessions
\`\`\`ask
Which cache do we use?
* Redis | keeps data after a restart
- Memcached
\`\`\`

## B The worker retries
\`\`\`ask multi
Which events do we log?
* Retry
- Every write
\`\`\`

## D Release
\`\`\`ask
Do we ship it this week?
* Yes
- No
\`\`\`

## C Where the change goes
\`\`\`ts
export const TTL = 30 * 60
\`\`\`
`;

// A preview may contain a mock ask, a real ask, and a panel; none belongs to the page's decisions.
const PREVIEW_DRAFT = `---
title: Preview
lang: en
---
## A Nested
\`\`\`ask
Which outer?
* Outer A
  :::html
  <fieldset class="am-ask" data-ask="mock"><legend>Mock question?</legend><label><input type="radio" name="mock" value="Ghost" data-suggested checked>Ghost</label></fieldset>
  <section class="am-panel" id="panel-A"><div class="am-panel-body">Mock panel</div></section>
  :::
- Outer B
  :::ask
  Which inner?
  * Inner A
  - Inner B
  :::
\`\`\`
`;

// In cards the whole card looks clickable; a control in the drawing is still a picture.
const CARDS_DRAFT = `---
title: Cards
lang: en
---
## A Pick
\`\`\`ask cards
Which landing?
* Lead with the outcome | the headline states the result
  :::html
  <b class="pick-mark">lead</b>
  :::
- Open with a visual | a full-width image sets the tone
  :::html
  <b class="pick-mark">visual</b>
  <input type="text" class="mock-field" aria-label="mock">
  :::
\`\`\`
`;

let tmp;
let chrome;
let cdp;
let session;
let file;
let closingFile;
let openCommentsFile;
let previewFile;
let cardsFile;

const send = (method, params) => cdp.send(method, params, session);
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`page script error: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};
const load = async (page = file) => {
  const loaded = cdp.once('Page.loadEventFired');
  await send('Page.navigate', { url: pathToFileURL(page).href });
  await loaded;
};

before(async () => {
  if (SKIP) return;
  tmp = mkdtempSync(join(tmpdir(), 'am-reply-'));
  writeFileSync(join(tmp, 'd.md'), DRAFT);
  file = join(tmp, 'page.html');
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', join(tmp, 'd.md'), '-o', file, '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: join(tmp, 'home') }, stdio: 'pipe',
  });
  // The same draft, made while close_after_reply is on.
  const closingHome = join(tmp, 'closing-home');
  const am = (...args) => execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), ...args], { env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: closingHome }, stdio: 'pipe' });
  am('config', 'set', 'close_after_reply', 'on');
  closingFile = join(tmp, 'closing.html');
  am('render', join(tmp, 'd.md'), '-o', closingFile, '--no-open');
  // The same draft, made while comments_open is on.
  const commentsHome = join(tmp, 'comments-home');
  const commentsAm = (...args) => execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), ...args], { env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: commentsHome }, stdio: 'pipe' });
  commentsAm('config', 'set', 'comments_open', 'on');
  openCommentsFile = join(tmp, 'comments-open.html');
  commentsAm('render', join(tmp, 'd.md'), '-o', openCommentsFile, '--no-open');
  writeFileSync(join(tmp, 'preview.md'), PREVIEW_DRAFT);
  previewFile = join(tmp, 'preview.html');
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', join(tmp, 'preview.md'), '-o', previewFile, '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: join(tmp, 'home') }, stdio: 'pipe',
  });
  writeFileSync(join(tmp, 'cards.md'), CARDS_DRAFT);
  cardsFile = join(tmp, 'cards.html');
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', join(tmp, 'cards.md'), '-o', cardsFile, '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: join(tmp, 'home') }, stdio: 'pipe',
  });
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(tmp, 'profile')}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  cdp = await connect(await devtoolsUrl(chrome));
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId: session } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }));
  await send('Page.enable');
});

after(async () => {
  cdp?.close();
  if (chrome && chrome.exitCode === null) {
    await new Promise((r) => {
      const timer = setTimeout(r, 3000);
      chrome.once('exit', () => { clearTimeout(timer); r(); });
      chrome.kill();
    });
  }
  try {
    if (tmp) rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  } catch (e) {
    console.warn(`Could not remove ${tmp}: ${e.message}`);
  }
});

test('reply: picks and comments become one reply, and both survive a reload', { skip: SKIP }, async () => {
  await load();
  assert.equal(await evaluate('document.querySelectorAll(".am-comment-btn").length'), 4);
  const bar = () => evaluate(`({ hidden: document.querySelector('.am-reply-bar').hidden, text: document.querySelector('.am-reply-bar-count').textContent })`);
  assert.equal((await bar()).hidden, true);
  // The suggestions carry a tag, but nothing starts selected.
  assert.equal(await evaluate('document.querySelectorAll("input[data-suggested]").length'), 3);
  assert.equal(await evaluate('document.querySelectorAll(".am-ask input:checked").length'), 0);
  await evaluate('document.querySelector("input[value=Memcached]").click()');
  assert.deepEqual(await bar(), { hidden: false, text: 'Answered: 1' });
  const reply = await evaluate(`(() => {
    document.querySelector('input[value="Yes"]').click();
    document.querySelector('#panel-C .am-comment-btn').click();
    const box = document.querySelector('#panel-C .am-comment textarea');
    box.value = 'Make the TTL a setting.';
    box.dispatchEvent(new Event('input'));
    document.querySelector('[data-am="reply"]').click();
    const sheet = document.querySelector('dialog.am-reply');
    return {
      open: sheet.open,
      text: sheet.querySelector('textarea').value,
      heading: sheet.querySelector('.am-reply-view .am-rv-h1')?.textContent,
      rawOpen: sheet.querySelector('details.am-reply-raw').open,
    };
  })()`);
  assert.deepEqual(await bar(), { hidden: false, text: 'Answered: 2 · Comments: 1' });
  assert.equal(reply.open, true);
  assert.equal(reply.heading, 'Re: Cache for the session store');
  assert.equal(reply.rawOpen, false);
  assert.match(reply.text, /^# Re: Cache for the session store\n/);
  assert.match(reply.text, /1\. \[A\] Which cache do we use\?\n {3}→ \*\*Memcached\*\* _\(was: Redis\)_/);
  assert.match(reply.text, /2\. \[B\] Which events do we log\?\n {3}→ \*\*—\*\* _\(not answered; suggested: Retry\)_/);
  assert.match(reply.text, /3\. \[D\] Do we ship it this week\?\n {3}→ \*\*Yes\*\* _\(suggestion confirmed\)_/);
  assert.match(reply.text, /- \*\*C · Where the change goes\*\*\n {2}> Make the TTL a setting\./);

  await load();
  const after = await evaluate(`({
    memcached: document.querySelector('input[value="Memcached"]').checked,
    comment: document.querySelector('#panel-C .am-comment textarea').value,
    open: !document.querySelector('#panel-C .am-comment').hidden,
  })`);
  assert.deepEqual(after, { memcached: true, comment: 'Make the TTL a setting.', open: true });
});

test('comments open: empty comment boxes start open and count as no comments', { skip: SKIP }, async () => {
  await load(openCommentsFile);
  const state = await evaluate(`(() => ({
    buttons: document.querySelectorAll('.am-comment-btn').length,
    open: [...document.querySelectorAll('.am-comment')].map((wrap) => !wrap.hidden),
    expanded: [...document.querySelectorAll('.am-comment-btn')].map((btn) => btn.getAttribute('aria-expanded')),
    values: [...document.querySelectorAll('.am-comment textarea')].map((box) => box.value),
    marked: document.querySelectorAll('.am-comment-btn--on').length,
    barHidden: document.querySelector('.am-reply-bar').hidden,
  }))()`);
  assert.equal(state.buttons, 4);
  assert.deepEqual(state.open, [true, true, true, true]);
  assert.deepEqual(state.expanded, ['true', 'true', 'true', 'true']);
  assert.deepEqual(state.values, ['', '', '', '']);
  assert.equal(state.marked, 0);
  assert.equal(state.barHidden, true);
  // The reader can still close a box and open it again; an open empty box adds no comment to the reply.
  await evaluate('document.querySelector("#panel-C .am-comment-btn").click()');
  assert.equal(await evaluate('document.querySelector("#panel-C .am-comment").hidden'), true);
  await evaluate('document.querySelector("#panel-C .am-comment-btn").click()');
  assert.equal(await evaluate('document.querySelector("#panel-C .am-comment").hidden'), false);
  const reply = await evaluate(`(() => {
    document.querySelector('[data-am="reply"]').click();
    return document.querySelector('dialog.am-reply textarea').value;
  })()`);
  assert.doesNotMatch(reply, /^ {2}> /m);
});

test('reply: a mock ask, suggested control, real ask and panel inside a preview stay out of the reply', { skip: SKIP }, async () => {
  await load(previewFile);
  assert.equal(await evaluate('document.querySelectorAll(".am-comment-btn").length'), 1, 'the mock panel gets no comment box');
  assert.equal(await evaluate('document.querySelectorAll(".am-ask").length'), 3, 'the mock and the real ask render as drawings');
  // A pick in the preview ask is part of the drawing, not the reader's answer.
  await evaluate('document.querySelector(\'input[value="Inner A"]\').click()');
  assert.equal(await evaluate('document.querySelector(".am-reply-bar").hidden'), true, 'the preview ask does not mark an answer');
  await evaluate(`(() => {
    document.querySelector('input[value="Outer A"]').click();
    document.querySelector('#panel-A .am-comment-btn').click();
    const box = document.querySelector('#panel-A .am-comment textarea');
    box.value = 'real note';
    box.dispatchEvent(new Event('input'));
  })()`);
  const text = await evaluate(`(() => {
    document.querySelector('[data-am="reply"]').click();
    const sheet = document.querySelector('dialog.am-reply');
    const value = sheet.querySelector('textarea').value;
    sheet.close();
    return value;
  })()`);
  assert.match(text, /1\. \[A\] Which outer\?\n {3}→ \*\*Outer A\*\* _\(suggestion confirmed\)_/);
  assert.match(text, /- \*\*A · Nested\*\*\n {2}> real note/);
  assert.doesNotMatch(text, /Mock question|Ghost|Which inner|Inner A|Inner B/);
  assert.equal((text.match(/^\d+\. /gm) ?? []).length, 1, 'only the real ask is a decision');
});

test('reply: a click on a card preview picks its option, and a control in the drawing does not', { skip: SKIP }, async () => {
  await load(cardsFile);
  const picked = (n) => `document.querySelectorAll('.am-ask-card')[${n}].querySelector('input[type="radio"]').checked`;
  await evaluate('document.querySelector(".mock-field").click()');
  assert.equal(await evaluate(picked(1)), false, 'a control in the preview picks nothing');
  assert.equal(await evaluate('document.querySelector(".am-reply-bar").hidden'), true);
  await evaluate('document.querySelectorAll(".am-ask-preview")[1].querySelector(".pick-mark").click()');
  assert.equal(await evaluate(picked(1)), true, 'the preview picks its option');
  assert.equal(await evaluate('document.querySelector(".am-reply-bar-count").textContent'), 'Answered: 1');
  const text = await evaluate(`(() => {
    document.querySelector('[data-am="reply"]').click();
    const sheet = document.querySelector('dialog.am-reply');
    const value = sheet.querySelector('textarea').value;
    sheet.close();
    return value;
  })()`);
  assert.match(text, /Which landing\?\n {3}→ \*\*Open with a visual\*\* _\(was: Lead with the outcome\)_/);
});

test('reply: an untouched answer saved by an older page, which preselected the suggestion, comes back unselected', { skip: SKIP }, async () => {
  await load();
  await evaluate(`(() => {
    const key = 'am-reply:' + location.pathname;
    localStorage.setItem(key, JSON.stringify({ asks: {
      'Which cache do we use?': { picked: ['Redis'], touched: false },
      'Do we ship it this week?': { picked: ['No'], touched: true },
    } }));
  })()`);
  await load();
  const state = await evaluate(`(() => {
    document.querySelector('[data-am="reply"]').click();
    const sheet = document.querySelector('dialog.am-reply');
    const result = {
      redis: document.querySelector('input[value="Redis"]').checked,
      no: document.querySelector('input[value="No"]').checked,
      bar: document.querySelector('.am-reply-bar-count').textContent,
      text: sheet.querySelector('textarea').value,
    };
    sheet.close();
    localStorage.clear();
    return result;
  })()`);
  assert.equal(state.redis, false);
  assert.equal(state.no, true);
  assert.equal(state.bar, 'Answered: 1');
  assert.match(state.text, /1\. \[A\] Which cache do we use\?\n {3}→ \*\*—\*\* _\(not answered; suggested: Redis\)_/);
  assert.match(state.text, /3\. \[D\] Do we ship it this week\?\n {3}→ \*\*No\*\* _\(was: Yes\)_/);
});

// Opens the page made with close_after_reply on, stubs the clipboard and window.close, opens Reply and clicks Copy.
const copyReply = async ({ clipboardFails = false } = {}) => {
  await load(closingFile);
  await evaluate(`(() => {
    window.__closed = 0;
    window.close = () => { window.__closed += 1; };
    navigator.clipboard.writeText = ${clipboardFails ? '() => Promise.reject(new Error("denied"))' : '() => Promise.resolve()'};
    document.querySelector('input[value="Yes"]').click();
    document.querySelector('[data-am="reply"]').click();
    document.querySelector('dialog.am-reply [data-act="copy"]').click();
  })()`);
};
const until = async (expression, ms = 5000) => {
  for (const start = Date.now(); Date.now() - start < ms;) {
    if (await evaluate(expression)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};
const SHEET_OPEN = 'document.querySelector("dialog.am-reply").open';
const NOTE_OPEN = 'document.querySelector(".am-closing")?.matches(":popover-open") ?? false';
const NOTE_TEXT = 'document.querySelector(".am-closing span").textContent';

test('close after reply: a copied reply closes the sheet, counts down and closes the tab, then says so when the browser refuses', { skip: SKIP }, async () => {
  await copyReply();
  assert.equal(await until(NOTE_OPEN), true, 'the countdown popover opens');
  assert.equal(await evaluate(SHEET_OPEN), false, 'the reply sheet is closed');
  assert.match(await evaluate(NOTE_TEXT), /^Closing this tab in [123]s$/);
  assert.equal(await evaluate('window.__closed'), 0);
  assert.equal(await until('window.__closed === 1', 5000), true, 'window.close runs after the countdown');
  assert.equal(await until(`${NOTE_TEXT} === "Reply copied. You can close this tab now."`, 2000), true, 'a tab that stays open says it can be closed');
  assert.equal(await evaluate(NOTE_OPEN), true);
  await evaluate('document.querySelector(".am-closing button").click()');
  assert.equal(await evaluate(NOTE_OPEN), false, 'the button dismisses the message');
});

test('close after reply: Keep open cancels the countdown', { skip: SKIP }, async () => {
  await copyReply();
  assert.equal(await until(NOTE_OPEN), true);
  await evaluate('document.querySelector(".am-closing button").click()');
  assert.equal(await evaluate(NOTE_OPEN), false);
  await new Promise((r) => setTimeout(r, 3600));
  assert.equal(await evaluate('window.__closed'), 0, 'window.close never runs');
  assert.equal(await evaluate(NOTE_OPEN), false);
});

test('close after reply: a clipboard that refuses starts no countdown and keeps the sheet open', { skip: SKIP }, async () => {
  await copyReply({ clipboardFails: true });
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(await evaluate(NOTE_OPEN), false);
  assert.equal(await evaluate(SHEET_OPEN), true);
  assert.equal(await evaluate('window.__closed'), 0);
});

test('close after reply: a page made without the setting never shows the countdown', { skip: SKIP }, async () => {
  await load();
  assert.equal(await evaluate('document.querySelector(".am-closing")'), null);
});

// Opens Reply on the plain page with the clipboard API refused and the fallback forced, then clicks Copy. The fallback is what
// runs on a file:// page, and its return value is the only signal the reader's browser gives.
const clickCopyWithFallback = async (fallbackWorks) => {
  await load();
  await evaluate(`(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
    document.execCommand = () => ${fallbackWorks};
    document.querySelector('input[value="Memcached"]').click();
    document.querySelector('[data-am="reply"]').click();
    document.querySelector('dialog.am-reply [data-act="copy"]').click();
  })()`);
};
const COPY_LABEL = 'document.querySelector("dialog.am-reply [data-act=\\"copy\\"]").textContent';
const STUCK = `(() => {
  const tmp = [...document.querySelectorAll('textarea')].find((t) => t.style.top === '-100px');
  const text = document.querySelector('dialog.am-reply textarea');
  return {
    stuck: Boolean(tmp),
    selected: Boolean(tmp) && document.activeElement === tmp && tmp.selectionStart === 0 && tmp.selectionEnd === tmp.value.length,
    same: Boolean(tmp) && tmp.value === text.value && text.value.startsWith('# Re:'),
  };
})()`;

test('reply: a copy the fallback also refuses says so and keeps the text selected', { skip: SKIP }, async () => {
  await clickCopyWithFallback(false);
  assert.equal(await until(`${COPY_LABEL} !== 'Copy reply'`), true, 'the button reports the outcome');
  assert.equal(await evaluate(COPY_LABEL), 'Copy failed — press Cmd/Ctrl+C');
  assert.deepEqual(await evaluate(STUCK), { stuck: true, selected: true, same: true }, 'the reply text stays selected for Cmd/Ctrl+C');
  assert.equal(await until(`${COPY_LABEL} === 'Copy reply'`, 4500), true, 'the label returns to Copy reply');
  assert.equal((await evaluate(STUCK)).selected, true, 'the selection outlives the message');
  await evaluate('document.querySelector("dialog.am-reply [data-act=\\"close\\"]").click()');
  assert.equal(await until(`${STUCK}.stuck === false`, 2000), true, 'closing the sheet drops the leftover textarea');
});

test('reply: a copy the fallback accepts still says Copied ✓ and leaves nothing behind', { skip: SKIP }, async () => {
  await clickCopyWithFallback(true);
  assert.equal(await until(`${COPY_LABEL} !== 'Copy reply'`), true, 'the button reports the outcome');
  assert.equal(await evaluate(COPY_LABEL), 'Copied ✓');
  assert.equal((await evaluate(STUCK)).stuck, false, 'the temporary textarea is removed');
});

// The fallback for real, not stubbed: the click runs as a user gesture so execCommand may copy, and the test reads the clipboard
// itself, because execCommand can report success while it copies nothing. Seeds the clipboard first, so a copy that did not
// happen leaves the seed.
const copyForReal = async (opener) => {
  await cdp.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
  await load();
  const r = await send('Runtime.evaluate', { userGesture: true, awaitPromise: true, returnByValue: true, expression: `(async () => {
    await navigator.clipboard.writeText('SEED');
    const read = navigator.clipboard.readText.bind(navigator.clipboard);
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
    document.querySelector('input[value="Memcached"]').click();
    const btn = (${opener})();
    btn.click();
    await new Promise((r) => setTimeout(r, 100));
    return { label: btn.textContent, clipboard: (await read()).slice(0, 5) };
  })()` });
  if (r.exceptionDetails) throw new Error(`page script error: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
  return r.result.value;
};

test('reply: with the clipboard API refused, the bottom bar still puts the reply on the clipboard', { skip: SKIP }, async () => {
  const r = await copyForReal(`() => document.querySelector('.am-reply-bar .am-btn--reply')`);
  assert.deepEqual(r, { label: 'Copied ✓', clipboard: '# Re:' });
});

test('reply: with the clipboard API refused, the sheet still puts the reply on the clipboard', { skip: SKIP }, async () => {
  const r = await copyForReal(`() => { document.querySelector('[data-am="reply"]').click(); return document.querySelector('dialog.am-reply [data-act="copy"]'); }`);
  assert.deepEqual(r, { label: 'Copied ✓', clipboard: '# Re:' });
});

test('reply: a served page keeps the answers across a server restart', { skip: SKIP }, async () => {
  const home = join(tmp, 'serve-home');
  mkdirSync(join(home, 'pages'), { recursive: true });
  const draft = join(tmp, 'served.md');
  writeFileSync(draft, DRAFT);
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', draft, '-o', join(home, 'pages', 'served.html'), '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: home }, stdio: 'pipe',
  });
  const navigate = async (url) => {
    const loaded = cdp.once('Page.loadEventFired');
    await send('Page.navigate', { url });
    await loaded;
  };
  const until = async (check) => {
    for (let i = 0; i < 60; i += 1) {
      if (await check()) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  };
  const secretFile = join(tmp, 'serve-secret');
  let srv = await startServer({ home, port: 0, secretFile });
  try {
    await navigate(pageLink(srv, 'pages', 'served.html'));
    await evaluate(`(() => {
      document.querySelector('input[value="Memcached"]').click();
      document.querySelector('#panel-C .am-comment-btn').click();
      const box = document.querySelector('#panel-C .am-comment textarea');
      box.value = 'Survives the restart.';
      box.dispatchEvent(new Event('input'));
      return true;
    })()`);
    assert.ok(await until(() => {
      try {
        return readdirSync(join(home, 'serve-state')).length === 1;
      } catch {
        return false;
      }
    }), 'the page saved its answers to the server');
    await srv.close();
    srv = await startServer({ home, port: 0, secretFile });
    await navigate(pageLink(srv, 'pages', 'served.html'));
    assert.equal(await evaluate('document.querySelector("input[value=Memcached]").checked'), true, 'the answer is back');
    assert.equal(await evaluate('document.querySelector("#panel-C .am-comment textarea").value'), 'Survives the restart.');
  } finally {
    await srv.close();
  }
});

test('reply: a served page sends the answer it still holds when the tab is hidden or closes', { skip: SKIP }, async () => {
  const home = join(tmp, 'hide-home');
  mkdirSync(join(home, 'pages'), { recursive: true });
  const draft = join(tmp, 'hidden.md');
  writeFileSync(draft, DRAFT);
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', draft, '-o', join(home, 'pages', 'hidden.html'), '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: home }, stdio: 'pipe',
  });
  const navigate = async (url) => {
    const loaded = cdp.once('Page.loadEventFired');
    await send('Page.navigate', { url });
    await loaded;
  };
  const until = async (check) => {
    for (let i = 0; i < 60; i += 1) {
      if (await check()) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  };
  const record = () => {
    try {
      const file = readdirSync(join(home, 'serve-state'))[0];
      return file ? JSON.parse(readFileSync(join(home, 'serve-state', file), 'utf8')) : null;
    } catch {
      return null;
    }
  };
  const srv = await startServer({ home, port: 0 });
  try {
    await navigate(pageLink(srv, 'pages', 'hidden.html'));
    // Freeze the tab first: the 400 ms debounce cannot run, and the browser reports the page as hidden.
    await send('Page.setWebLifecycleState', { state: 'frozen' });
    await evaluate(`(() => {
      document.querySelector('input[value="Memcached"]').click();
      document.dispatchEvent(new Event('visibilitychange'));
    })()`);
    assert.ok(await until(() => record()?.reply?.asks?.['Which cache do we use?']?.picked?.includes('Memcached')), 'the pending answer reached the server');
    assert.deepEqual(record().reply.asks['Which cache do we use?'], { picked: ['Memcached'], touched: true });
    // pagehide takes the same path: still frozen, the timer cannot run, and the change is saved on the way out.
    await evaluate(`(() => {
      document.querySelector('input[value="Redis"]').click();
      window.dispatchEvent(new Event('pagehide'));
    })()`);
    // Unload the page at once: the buffered PUT must survive the navigation.
    const away = cdp.once('Page.loadEventFired');
    await send('Page.navigate', { url: 'about:blank' });
    await away;
    assert.ok(await until(() => record()?.reply?.asks?.['Which cache do we use?']?.picked?.includes('Redis')), 'the pending answer reached the server on pagehide');
    assert.deepEqual(record().reply.asks['Which cache do we use?'], { picked: ['Redis'], touched: true });
  } finally {
    await send('Page.setWebLifecycleState', { state: 'active' });
    await srv.close();
  }
});

test('reply: a malformed saved answer does not break a served page', { skip: SKIP }, async () => {
  const home = join(tmp, 'bad-state-home');
  mkdirSync(join(home, 'pages'), { recursive: true });
  const draft = join(tmp, 'bad-state.md');
  writeFileSync(draft, DRAFT);
  execFileSync(process.execPath, [join(ROOT, 'bin/am.js'), 'render', draft, '-o', join(home, 'pages', 'bad.html'), '--no-open'], {
    env: { ...process.env, AM_NO_UPDATE_CHECK: '1', AM_HOME: home }, stdio: 'pipe',
  });
  const srv = await startServer({ home, port: 0 });
  try {
    const token = pageToken(srv.secret, 'pages', 'bad.html');
    const res = await fetch(`http://127.0.0.1:${srv.port}/r/${token}/bad.html`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        reply: {
          asks: {
            'Which cache do we use?': { picked: { 0: 'Memcached' }, touched: true },
            'Which events do we log?': { picked: ['Retry'], touched: true },
          },
        },
      }),
    });
    assert.equal(res.status, 204, 'the server stored the shape');
    const loaded = cdp.once('Page.loadEventFired');
    await send('Page.navigate', { url: pageLink(srv, 'pages', 'bad.html') });
    await loaded;
    assert.equal(await evaluate('document.querySelector(".am-reply-bar") !== null'), true, 'the reply script finished');
    assert.equal(await evaluate('document.querySelector("input[value=Retry]").checked'), true, 'the valid answer is restored');
    assert.equal(await evaluate('document.querySelector("input[value=Memcached]").checked'), false, 'the bad answer is ignored');
  } finally {
    await srv.close();
  }
});
