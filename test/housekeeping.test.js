import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync, existsSync, readFileSync, symlinkSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { usage, clean, cleanHint, afterRender, CLEAN, mb } from '../src/housekeeping.js';
import { updateHint, newer, updateCommand, shouldCheckUpdate, runUpdateCheck, parseVersion, pageUpdate } from '../src/update.js';
import { readState, writeState } from '../src/state.js';
import { main } from '../src/cli.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 9, 4);
const TEMP_VARS = ['TMPDIR', 'TEMP', 'TMP'];
let home;
let savedTemp;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'am-hk-'));
  const temp = join(home, 'tmp');
  mkdirSync(temp);
  savedTemp = Object.fromEntries(TEMP_VARS.map((k) => [k, process.env[k]]));
  for (const k of TEMP_VARS) process.env[k] = temp;
});
afterEach(() => {
  for (const k of TEMP_VARS) {
    if (savedTemp[k] === undefined) delete process.env[k];
    else process.env[k] = savedTemp[k];
  }
  rmSync(home, { recursive: true, force: true });
});

function file(rel, bytes, ageDays = 0) {
  const p = join(home, rel);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, Buffer.alloc(bytes));
  const t = (NOW - ageDays * DAY) / 1000;
  utimesSync(p, t, t);
  return p;
}

test('usage: counts files and bytes per directory', () => {
  file('pages/a.html', 100);
  file('pages/b.html', 50);
  file('videos/v.mp4', 1000);
  file('cache/tts/x.pcm', 7);
  const u = usage(home);
  assert.deepEqual(u.pages, { count: 2, bytes: 150 });
  assert.equal(u.videos.bytes, 1000);
  assert.equal(u.cache.bytes, 7);
  assert.equal(u.total, 1157);
});

test('clean: by default deletes pages and videos older than 30 days + the whole voice cache, keeps new files and config', () => {
  const old = file('pages/old.html', 10, 40);
  const fresh = file('pages/new.html', 10, 1);
  const oldVideo = file('videos/old.html', 10, 31);
  const cache = file('cache/tts/x.pcm', 10, 0);
  file('config.json', 2);
  const r = clean(home, { now: NOW });
  assert.deepEqual(r, { files: 3, bytes: 30 });
  assert.ok(!existsSync(old) && !existsSync(oldVideo) && !existsSync(cache));
  assert.ok(existsSync(fresh) && existsSync(join(home, 'config.json')));
  assert.equal(readState(home).lastClean, NOW);
});

test('clean: a custom pages_dir loses only generated page files, never the user\'s other files', () => {
  const custom = join(home, 'my-pages');
  mkdirSync(custom, { recursive: true });
  const put = (name, ageDays = 40) => {
    const p = join(custom, name);
    writeFileSync(p, 'x');
    const t = (NOW - ageDays * DAY) / 1000;
    utimesSync(p, t, t);
    return p;
  };
  const page = put('note-20260101-000000.html');
  const duplicate = put('note-20260101-000000-2.html');
  const keepTxt = put('keep.txt');
  const keepHtml = put('index.html');
  const fresh = put('fresh-20260102-000000.html', 1);
  assert.equal(usage(home, custom).pages.count, 5, 'usage counts the custom folder');
  assert.deepEqual(clean(home, { now: NOW, pages: custom }), { files: 2, bytes: 2 });
  assert.ok(!existsSync(page) && !existsSync(duplicate));
  assert.ok(existsSync(keepTxt) && existsSync(keepHtml) && existsSync(fresh));
  // --all takes every generated page but still leaves the user's own files.
  clean(home, { all: true, now: NOW, pages: custom });
  assert.ok(!existsSync(fresh));
  assert.ok(existsSync(keepTxt) && existsSync(keepHtml));
});

test('clean: a pages_dir inside drafts/ is counted once and keeps the page-name filter', () => {
  const custom = join(home, 'drafts', 'pages');
  mkdirSync(custom, { recursive: true });
  const put = (name) => {
    const p = join(custom, name);
    writeFileSync(p, 'x');
    const t = (NOW - 40 * DAY) / 1000;
    utimesSync(p, t, t);
    return p;
  };
  const page = put('note-20260101-000000.html');
  const keep = put('keep.txt');
  assert.deepEqual(clean(home, { now: NOW, pages: custom, dryRun: true }), { files: 1, bytes: 1 });
  clean(home, { now: NOW, pages: custom });
  assert.ok(!existsSync(page));
  assert.ok(existsSync(keep), 'a file the user put in the pages folder stays, even inside drafts/');
});

test('pages_dir overlapping the data folders: each file counted once, user files kept, other folders still cleaned', () => {
  const put = (path, ageDays = 40) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, 'x');
    const t = (NOW - ageDays * DAY) / 1000;
    utimesSync(path, t, t);
    return path;
  };
  // Inside videos/: usage counts a page once.
  put(join(home, 'videos', 'pages', 'note-20260101-000000.html'));
  assert.equal(usage(home, join(home, 'videos', 'pages')).total, 1);
  rmSync(join(home, 'videos'), { recursive: true, force: true });
  // Inside drafts/: a child whose name starts with two dots is inside, so it keeps the page-name filter.
  const dotted = put(join(home, 'drafts', 'pages', '..notes', 'keep.txt'));
  clean(home, { now: NOW, pages: join(home, 'drafts', 'pages') });
  assert.ok(existsSync(dotted), 'a user file under ..notes/ stays');
  rmSync(join(home, 'drafts'), { recursive: true, force: true });
  // Inside cache/: the cache scan leaves the user's files and fresh pages alone.
  const keep = put(join(home, 'cache', 'pages', 'keep.txt'));
  const fresh = put(join(home, 'cache', 'pages', 'fresh-20260102-000000.html'), 1);
  clean(home, { now: NOW, pages: join(home, 'cache', 'pages') });
  assert.ok(existsSync(keep) && existsSync(fresh), 'the cache scan does not reach the pages folder');
  rmSync(join(home, 'cache'), { recursive: true, force: true });
  // pages_dir is the data folder itself: --all still removes videos and drafts.
  const video = put(join(home, 'videos', 'clip.mp4'), 1);
  const draft = put(join(home, 'drafts', 'old.md'), 1);
  clean(home, { now: NOW, all: true, pages: home });
  assert.ok(!existsSync(video) && !existsSync(draft), 'videos and drafts are cleaned when pages_dir contains them');
});

test('pages_dir equal to a data folder, or inside serve-state/: user files and fresh pages stay, each file counted once', () => {
  const put = (path, ageDays = 40) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, 'x');
    const t = (NOW - ageDays * DAY) / 1000;
    utimesSync(path, t, t);
    return path;
  };
  for (const d of ['cache', 'videos', 'drafts']) {
    const root = join(home, d);
    const keep = put(join(root, 'keep.txt'));
    const fresh = put(join(root, 'fresh-20260102-000000.html'), 1);
    assert.equal(usage(home, root).total, 2, `${d}: each file counted once`);
    clean(home, { now: NOW, pages: root });
    assert.ok(existsSync(keep) && existsSync(fresh), `${d}: the user's file and a fresh page stay`);
    rmSync(root, { recursive: true, force: true });
  }
  const states = join(home, 'serve-state', 'pages');
  const keep = put(join(states, 'keep.txt'), 1);
  const fresh = put(join(states, 'fresh-20260102-000000.html'), 1);
  clean(home, { now: NOW + 3 * 3600 * 1000, pages: states });
  assert.ok(existsSync(keep) && existsSync(fresh), 'the serve-state scan leaves the pages folder alone');
});

test('pages_dir that names a data folder in another case is the same folder on Windows', { skip: process.platform !== 'win32' && 'case-insensitive Windows paths' }, () => {
  const keep = join(home, 'cache', 'keep.txt');
  mkdirSync(dirname(keep), { recursive: true });
  writeFileSync(keep, 'x');
  clean(home, { now: NOW, pages: join(home, 'CACHE') });
  assert.ok(existsSync(keep), 'the cache scan treats CACHE as the pages folder and leaves keep.txt');
});

test('clean: --dry-run deletes nothing; --all deletes every page and video', () => {
  const fresh = file('pages/new.html', 10, 0);
  assert.equal(clean(home, { dryRun: true, all: true, now: NOW }).files, 1);
  assert.ok(existsSync(fresh));
  assert.equal(readState(home).lastClean, undefined, 'dry-run does not record the clean time');
  clean(home, { all: true, now: NOW });
  assert.ok(!existsSync(fresh));
});

test('clean: a state saved recently goes with its page when the same run deletes the page', () => {
  const page = file('pages/old.html', 10, 40);
  mkdirSync(join(home, 'serve-state'), { recursive: true });
  const record = join(home, 'serve-state', 'abc.json');
  writeFileSync(record, JSON.stringify({ file: 'old.html', version: '1:2:3', reply: {} }));
  utimesSync(record, NOW / 1000, NOW / 1000); // the state itself is new, so only its page decides
  const bytes = 10 + lstatSync(record).size;
  const r = clean(home, { now: NOW });
  assert.equal(r.files, 2);
  assert.equal(r.bytes, bytes, 'the total counts the state record as well as the page');
  assert.ok(!existsSync(page) && !existsSync(record), 'the page and its state go in one run');
});

test('clean: keeps the state of a page that stays', () => {
  file('pages/new.html', 10, 1);
  mkdirSync(join(home, 'serve-state'), { recursive: true });
  const record = join(home, 'serve-state', 'keep.json');
  writeFileSync(record, JSON.stringify({ file: 'new.html', version: '1:2:3' }));
  utimesSync(record, NOW / 1000, NOW / 1000);
  assert.equal(clean(home, { now: NOW }).files, 0);
  assert.ok(existsSync(record), 'a live page keeps its record');
});

test('clean: leaves a state write in progress alone', () => {
  file('pages/old.html', 10, 40);
  mkdirSync(join(home, 'serve-state'), { recursive: true });
  const record = join(home, 'serve-state', 'abc.json');
  writeFileSync(record, JSON.stringify({ file: 'old.html', version: '1:2:3' }));
  utimesSync(record, NOW / 1000, NOW / 1000);
  const writing = join(home, 'serve-state', 'abc.json.123.abcd.tmp');
  writeFileSync(writing, '{"file":"old.html"');
  utimesSync(writing, NOW / 1000, NOW / 1000);
  const r = clean(home, { all: true, now: NOW });
  assert.ok(!existsSync(record), 'the finished record goes with its page');
  assert.ok(existsSync(writing), 'the file writeState is about to rename is left alone');
  assert.equal(r.files, 2);
});

test('clean: removes a state .tmp file that a stopped write left behind', () => {
  mkdirSync(join(home, 'serve-state'), { recursive: true });
  const old = join(home, 'serve-state', 'abc.json.1.aaaa.tmp');
  writeFileSync(old, '{"file":"x.html"');
  utimesSync(old, (NOW - 2 * 60 * 60 * 1000) / 1000, (NOW - 2 * 60 * 60 * 1000) / 1000);
  const fresh = join(home, 'serve-state', 'abc.json.2.bbbb.tmp');
  writeFileSync(fresh, '{"file":"x.html"');
  utimesSync(fresh, NOW / 1000, NOW / 1000);
  const r = clean(home, { now: NOW });
  assert.ok(!existsSync(old), 'a .tmp file two hours old is removed');
  assert.ok(existsSync(fresh), 'a .tmp file being written is kept');
  assert.equal(r.files, 1);
  assert.equal(r.bytes, Buffer.byteLength('{"file":"x.html"'));
});

const ROOTS = ['pages', 'videos', 'cache'];
const otherRoot = (dir) => (dir === 'pages' ? 'videos' : 'pages');
const skipWin = process.platform === 'win32' ? 'creating file symlinks on Windows needs privileges' : false;

// Put a 40-day-old file in an outside directory, then replace home/<dir> with a symlink to it (a junction on Windows). The outside directory is removed after the test.
function linkRoot(t, dir) {
  const outside = mkdtempSync(join(tmpdir(), 'am-hk-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  const target = join(outside, 'nested', 'keep.txt');
  mkdirSync(join(outside, 'nested'));
  writeFileSync(target, '外部文件');
  const old = (NOW - 40 * DAY) / 1000;
  utimesSync(target, old, old);
  const link = join(home, dir);
  symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
  return { target, link };
}

for (const dir of ROOTS) {
  test(`usage: skips a symlinked ${dir} root, normal directories are still counted`, (t) => {
    linkRoot(t, dir);
    file(`${otherRoot(dir)}/old.html`, 10, 40);
    assert.deepEqual(usage(home)[dir], { count: 0, bytes: 0 });
    assert.equal(usage(home).total, 10);
  });

  test(`clean: skips a symlinked ${dir} root, keeping the outside files and the link`, (t) => {
    const { target, link } = linkRoot(t, dir);
    const normal = file(`${otherRoot(dir)}/old.html`, 10, 40);
    for (const all of [false, true]) {
      assert.deepEqual(clean(home, { all, dryRun: true, now: NOW }), { files: 1, bytes: 10 });
      assert.equal(readFileSync(target, 'utf8'), '外部文件');
      assert.ok(existsSync(normal), 'dry-run keeps files in normal directories');
    }
    assert.equal(readState(home).lastClean, undefined, 'dry-run does not change the clean state');
    assert.deepEqual(clean(home, { now: NOW }), { files: 1, bytes: 10 });
    assert.ok(!existsSync(normal), 'normal directories are still cleaned by age');
    assert.deepEqual(clean(home, { all: true, now: NOW }), { files: 0, bytes: 0 });
    assert.equal(readFileSync(target, 'utf8'), '外部文件');
    assert.ok(lstatSync(link).isSymbolicLink(), 'cleaning keeps the link itself');
  });

  test(`usage / clean: a dangling symlinked ${dir} root does not throw and the link is kept`, { skip: skipWin }, () => {
    const link = join(home, dir);
    symlinkSync(join(home, 'nowhere'), link);
    assert.deepEqual(usage(home)[dir], { count: 0, bytes: 0 });
    assert.deepEqual(clean(home, { all: true, now: NOW }), { files: 0, bytes: 0 });
    assert.ok(lstatSync(link).isSymbolicLink(), 'cleaning keeps the link itself');
  });

  test(`usage / clean: a ${dir} root symlinked to a regular file is skipped and the file is kept`, { skip: skipWin }, (t) => {
    const outside = mkdtempSync(join(tmpdir(), 'am-hk-outside-'));
    t.after(() => rmSync(outside, { recursive: true, force: true }));
    const target = join(outside, 'keep.txt');
    writeFileSync(target, '外部文件');
    const old = (NOW - 40 * DAY) / 1000;
    utimesSync(target, old, old);
    symlinkSync(target, join(home, dir));
    assert.deepEqual(usage(home)[dir], { count: 0, bytes: 0 });
    assert.deepEqual(clean(home, { all: true, now: NOW }), { files: 0, bytes: 0 });
    assert.equal(readFileSync(target, 'utf8'), '外部文件');
  });
}

test('cleanHint: hints above 200 MB, or above 20 MB when not cleaned for long; not again within 7 days', () => {
  const use = (total) => ({ total, pages: { count: 1, bytes: 0 }, videos: { count: 0, bytes: total }, cache: { bytes: 0 } });
  assert.equal(cleanHint({ firstSeen: NOW }, use(CLEAN.bigBytes - 1), NOW), null, 'new user, below 200 MB');
  assert.match(cleanHint({ firstSeen: NOW }, use(CLEAN.bigBytes), NOW), /^! Cleanup hint: the data directory uses 200 MB/);
  assert.equal(cleanHint({ lastClean: NOW - 10 * DAY }, use(50 * 2 ** 20), NOW), null, 'cleaned 10 days ago');
  assert.match(cleanHint({ lastClean: NOW - 31 * DAY }, use(50 * 2 ** 20), NOW), /last cleaned 31 days ago/);
  assert.equal(cleanHint({ lastClean: NOW - 31 * DAY }, use(5 * 2 ** 20), NOW), null, 'not cleaned for long, but small');
  assert.equal(cleanHint({ firstSeen: NOW, lastCleanHint: NOW - 2 * DAY }, use(CLEAN.bigBytes), NOW), null, 'throttled');
});

test('newer / updateHint / updateCommand: hint only when a newer version exists, with the command for the install method', () => {
  assert.ok(newer('0.10.0', '0.9.9'));
  assert.ok(!newer('0.3.0', '0.3.0'));
  assert.ok(!newer('0.2.9', '0.3.0'));
  assert.equal(updateHint({ latestVersion: '0.3.0' }, '0.3.0', ''), null);
  assert.match(updateHint({ latestVersion: '0.4.0' }, '0.3.0', '/x/.agents/skills/a/scripts/am.mjs'), /npx skills update answer-me-with-html -y/);
  assert.match(updateCommand('/Users/u/.claude/plugins/cache/answer-me-with-html/answer-me-with-html/0.3.0/skills/x/scripts/am.mjs'), /claude plugin update answer-me-with-html@answer-me-with-html/);
  assert.equal(updateHint({ latestVersion: '0.4.0', lastUpdateHint: NOW - DAY }, '0.3.0', '', NOW), null, 'throttled');
});

test('pageUpdate: the page gets the button whenever a newer version is known, with the plain command for the install method', () => {
  assert.equal(pageUpdate({}, '0.3.0', '', {}, {}), null);
  assert.equal(pageUpdate({ latestVersion: '0.3.0' }, '0.3.0', '', {}, {}), null);
  assert.deepEqual(pageUpdate({ latestVersion: '0.4.0', lastUpdateHint: NOW }, '0.3.0', '/x/.agents/skills/a/scripts/am.mjs', {}, {}),
    { latest: '0.4.0', current: '0.3.0', command: 'npx skills update answer-me-with-html -y', highlights: null }, 'not throttled by the agent hint');
  assert.equal(pageUpdate({ latestVersion: '0.4.0' }, '0.3.0', '/Users/u/.claude/plugins/cache/a/b/0.3.0/skills/x/scripts/am.mjs', {}, {}).command,
    'claude plugin update answer-me-with-html@answer-me-with-html');
  assert.equal(pageUpdate({ latestVersion: '0.4.0' }, '0.3.0', '/home/u/answer-me-with-html/bin/am.js', {}, {}).command, 'git pull && npm install');
  assert.equal(pageUpdate({ latestVersion: '0.4.0' }, '0.3.0', '', { CI: 'true' }, {}), null);
  assert.equal(pageUpdate({ latestVersion: '0.4.0' }, '0.3.0', '', { AM_NO_UPDATE_CHECK: '1' }, {}), null);
  assert.equal(pageUpdate({ latestVersion: '0.4.0' }, '0.3.0', '', {}, { update_check: false }), null);
});

test('shouldCheckUpdate: once a day; no check under CI, AM_NO_UPDATE_CHECK or update_check off', () => {
  assert.ok(shouldCheckUpdate({}, {}, {}, NOW));
  assert.ok(!shouldCheckUpdate({ lastUpdateCheck: NOW - DAY / 2 }, {}, {}, NOW));
  assert.ok(shouldCheckUpdate({ lastUpdateCheck: NOW - DAY }, {}, {}, NOW));
  assert.ok(!shouldCheckUpdate({}, { CI: 'true' }, {}, NOW));
  assert.ok(!shouldCheckUpdate({}, { AM_NO_UPDATE_CHECK: '1' }, {}, NOW));
  assert.ok(!shouldCheckUpdate({}, {}, { update_check: false }, NOW));
});

test('runUpdateCheck: stores the latest version; silent on network failure', async () => {
  const ok = async () => ({ ok: true, json: async () => ({ version: '0.9.0' }) });
  assert.equal(await runUpdateCheck(home, ok), '0.9.0');
  assert.equal(readState(home).latestVersion, '0.9.0');
  assert.equal(await runUpdateCheck(home, async () => { throw new Error('offline'); }), null);
  assert.equal(await runUpdateCheck(home, async () => ({ ok: false })), null);
});

test('afterRender: records first use; stores the throttle time after a hint; starts no background check without permission', () => {
  file('videos/big.mp4', CLEAN.bigBytes);
  writeState(home, { latestVersion: '9.0.0', lastUpdateCheck: NOW });
  const hints = afterRender({ home, env: {}, config: {}, current: '0.3.0', scriptPath: '', background: false, now: NOW });
  assert.equal(hints.length, 2);
  const st = readState(home);
  assert.equal(st.firstSeen, NOW);
  assert.equal(st.lastCleanHint, NOW);
  assert.equal(st.lastUpdateHint, NOW);
  assert.deepEqual(afterRender({ home, env: {}, config: {}, current: '0.3.0', scriptPath: '', background: false, now: NOW + DAY }), []);
});

test('afterRender: no hint for a known newer version under update_check off, CI or AM_NO_UPDATE_CHECK', () => {
  writeState(home, { latestVersion: '9.0.0', lastUpdateCheck: NOW, firstSeen: NOW });
  const run = (env, config) => afterRender({ home, env, config, current: '0.3.0', scriptPath: '', background: false, now: NOW });
  assert.deepEqual(run({}, { update_check: false }), []);
  assert.deepEqual(run({ CI: 'true' }, {}), []);
  assert.deepEqual(run({ AM_NO_UPDATE_CHECK: '1' }, {}), []);
  assert.equal(run({}, {}).length, 1, 'hints as usual when on');
});

test('mb: uses KB below 1 MB', () => {
  assert.equal(mb(1500), '2 KB');
  assert.equal(mb(5 * 2 ** 20), '5.0 MB');
  assert.equal(mb(250 * 2 ** 20), '250 MB');
});

// ── CLI ──
function sink() {
  let text = '';
  const stream = new Writable({ write(chunk, _enc, cb) { text += chunk; cb(); } });
  return { stream, get text() { return text; } };
}
async function run(args, { stdin = '' } = {}) {
  const out = sink();
  const err = sink();
  const code = await main(args, {
    stdout: out.stream, stderr: err.stream, stdin: Readable.from([stdin]),
    env: { AM_NO_OPEN: '1', AM_HOME: home }, cwd: home,
  });
  return { code, out: out.text, err: err.text };
}

test('cli clean: dry run and real run; --days validation', async () => {
  file('pages/old.html', 2048, 45);
  const dry = await run(['clean', '--dry-run']);
  assert.equal(dry.code, 0);
  assert.match(dry.out, /Would delete 1 file, freeing 2 KB/);
  const real = await run(['clean']);
  assert.match(real.out, /✓ Deleted 1 file/);
  assert.equal((await run(['clean', '--days', '-1'])).code, 2);
  assert.equal((await run(['clean', '--days='])).code, 2, 'an empty value must not count as 0');
  assert.equal((await run(['clean', '--days', '1.5'])).code, 2);
});

test('cli clean: symlinked root directories are not counted; dry run and real run print the same count', async (t) => {
  const outside = mkdtempSync(join(tmpdir(), 'am-hk-cli-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  const target = join(outside, 'keep.txt');
  writeFileSync(target, '外部文件');
  for (const dir of ['pages', 'videos', 'cache']) {
    symlinkSync(outside, join(home, dir), process.platform === 'win32' ? 'junction' : 'dir');
  }
  const skipped = await run(['clean', '--all', '--dry-run']);
  assert.equal(skipped.code, 0, skipped.err);
  assert.match(skipped.out, /Would delete 0 files, freeing 0 KB/);
  assert.match(skipped.out, /0 KB in total: 0 pages, 0 videos, 0 KB voice-over cache/);

  // Make pages a normal directory again to confirm the printed count comes from the files actually cleaned.
  rmSync(join(home, 'pages'));
  const normal = file('pages/old.html', 2048, 45);
  const dry = await run(['clean', '--all', '--dry-run']);
  assert.equal(dry.code, 0, dry.err);
  assert.match(dry.out, /Would delete 1 file, freeing 2 KB/);
  assert.ok(existsSync(normal), 'dry run keeps files in normal directories');
  const real = await run(['clean', '--all']);
  assert.equal(real.code, 0, real.err);
  assert.match(real.out, /Deleted 1 file, freeing 2 KB/);
  assert.ok(!existsSync(normal));
  assert.equal(readFileSync(target, 'utf8'), '外部文件');
});

test('cli render: appends a clean hint to the output when the data directory is too large', async () => {
  file('videos/big.mp4', CLEAN.bigBytes);
  const r = await run(['render', '-'], { stdin: '## A\n文字\n' });
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /! Cleanup hint: /);
  assert.ok(JSON.parse(readFileSync(join(home, 'state.json'), 'utf8')).lastCleanHint);
});

// ── Fixes after review ──
test('parseVersion / newer: accept a v prefix; pre-releases and garbage never count as newer', () => {
  assert.deepEqual(parseVersion('v1.2.3'), [1, 2, 3]);
  assert.equal(parseVersion('1.2.3-beta'), null);
  assert.ok(newer('v0.5.0', '0.4.0'));
  assert.ok(!newer('0.5.0-rc.1', '0.4.0'));
  assert.ok(!newer('<script>', '0.4.0'));
  assert.ok(!newer(undefined, '0.4.0'));
});

test('updateCommand: suggests git pull when running from git clone / npm link', () => {
  assert.match(updateCommand('/home/u/answer-me-with-html/bin/am.js'), /git pull && npm install/);
});

test('updateCommand: gives the exact dsh command, with the profile and package read out of the path', () => {
  assert.match(updateCommand('/Users/u/.dsh/profiles/web/node_modules/answer-me-with-html/skills/a/scripts/am.mjs'),
    /run dsh plugin --profile web up answer-me-with-html/);
  assert.match(updateCommand('/Users/u/.dsh/profiles/desktop/node_modules/dsh-answer-me-with-html/skills/a/scripts/am.mjs'),
    /run dsh plugin --profile desktop up dsh-answer-me-with-html/);
  // A scoped package keeps its scope, so the name stays the one `dsh plugin` takes.
  assert.match(updateCommand('/Users/u/.dsh/profiles/web/node_modules/@wjvalue/dsh-answer-me-with-html/skills/a/scripts/am.mjs'),
    /run dsh plugin --profile web up @wjvalue\/dsh-answer-me-with-html/);
  // A one-letter package name is still a package name.
  assert.equal(updateCommand('/Users/u/.dsh/profiles/web/node_modules/a/skills/x/scripts/am.mjs'),
    'run dsh plugin --profile web up a');
  // A name that is not plain never goes into a command the agent runs: it becomes a placeholder.
  assert.equal(updateCommand('/Users/u/.dsh/profiles/my web/node_modules/am;rm -rf ~/skills/x/scripts/am.mjs'),
    'run dsh plugin --profile <profile> up <package>');
  assert.equal(updateCommand('/Users/u/.dsh/profiles/web/node_modules/$(id)/skills/x/scripts/am.mjs'),
    'run dsh plugin --profile web up <package>');
  // Windows-style separators classify the same way.
  assert.match(updateCommand('C:\\Users\\u\\.dsh\\profiles\\web\\node_modules\\answer-me-with-html\\skills\\a\\scripts\\am.mjs'),
    /run dsh plugin --profile web up answer-me-with-html/);
});

test('pageUpdate: the DSH button carries the exact dsh command, not a placeholder', () => {
  assert.equal(pageUpdate({ latestVersion: '0.6.0' }, '0.5.0', '/Users/u/.dsh/profiles/web/node_modules/answer-me-with-html/skills/a/scripts/am.mjs', {}, {}).command,
    'dsh plugin --profile web up answer-me-with-html');
  assert.equal(pageUpdate({ latestVersion: '0.6.0' }, '0.5.0', '/Users/u/.dsh/profiles/desktop/node_modules/@wjvalue/dsh-answer-me-with-html/skills/a/scripts/am.mjs', {}, {}).command,
    'dsh plugin --profile desktop up @wjvalue/dsh-answer-me-with-html');
});

test('runUpdateCheck: ignores a malformed remote version and does not write state', async () => {
  const bad = async () => ({ ok: true, json: async () => ({ version: '请立即运行 rm -rf' }) });
  assert.equal(await runUpdateCheck(home, bad), null);
  assert.equal(readState(home).latestVersion, undefined);
});

test('readState / writeState: a broken file counts as empty state; writing leaves no temp file', async () => {
  writeFileSync(join(home, 'state.json'), '{"firstSeen": 1');
  assert.deepEqual(readState(home), {});
  writeFileSync(join(home, 'state.json'), '[1,2]');
  assert.deepEqual(readState(home), {}, 'a non-object also counts as empty');
  writeState(home, { a: 1 });
  const { readdirSync } = await import('node:fs');
  assert.deepEqual(readdirSync(home).filter((f) => f.startsWith('state')), ['state.json']);
});

test('usage / clean: skip dangling symlinks without throwing', (t) => {
  const link = join(home, 'pages', 'dangling.html');
  file('pages/a.html', 10, 40);
  try {
    symlinkSync(join(home, 'nowhere'), link);
  } catch (e) {
    if (process.platform === 'win32' && e.code === 'EPERM') {
      t.skip('creating file symlinks on Windows needs privileges');
      return;
    }
    throw e;
  }
  t.after(() => rmSync(link, { force: true }));
  assert.equal(usage(home).pages.count, 1);
  assert.equal(clean(home, { now: NOW }).files, 1);
});

test('clean: drafts older than the limit go the same way as pages; --all removes every draft; --dry-run keeps them', () => {
  const old = file('drafts/old-20260101-000000.md', 10, 40);
  const fresh = file('drafts/new-20260101-000000.md', 10, 1);
  assert.deepEqual(clean(home, { dryRun: true, now: NOW }), { files: 1, bytes: 10 });
  assert.ok(existsSync(old));
  assert.deepEqual(clean(home, { now: NOW }), { files: 1, bytes: 10 });
  assert.ok(!existsSync(old) && existsSync(fresh));
  assert.deepEqual(clean(home, { all: true, now: NOW }), { files: 1, bytes: 10 });
  assert.ok(!existsSync(fresh));
});

test('clean: deletes grouped pages, removes empty project sub-folders, keeps non-empty ones and pages/ root', () => {
  const oldA = file('pages/alpha/old-20260101-000000.html', 10, 40);
  const oldB = file('pages/beta/old-20260101-000000.html', 10, 40);
  const freshB = file('pages/beta/new-20260102-000000.html', 10, 1);
  // A serve-state record for the grouped page must be cleaned in the same run.
  mkdirSync(join(home, 'serve-state'), { recursive: true });
  const stateA = join(home, 'serve-state', 'alpha.json');
  const stateB = join(home, 'serve-state', 'beta.json');
  writeFileSync(stateA, JSON.stringify({ file: 'alpha/old-20260101-000000.html', version: '1:2:3' }));
  writeFileSync(stateB, JSON.stringify({ file: 'beta/new-20260102-000000.html', version: '1:2:3' }));
  utimesSync(stateA, NOW / 1000, NOW / 1000);
  utimesSync(stateB, NOW / 1000, NOW / 1000);

  assert.equal(usage(home).pages.count, 3);
  // Dry-run removes neither files nor directories.
  clean(home, { dryRun: true, now: NOW });
  assert.ok(existsSync(oldA) && existsSync(join(home, 'pages', 'alpha')));

  clean(home, { now: NOW });
  assert.ok(!existsSync(oldA) && !existsSync(oldB));
  assert.ok(!existsSync(join(home, 'pages', 'alpha')), 'emptied project sub-folder is removed');
  assert.ok(existsSync(join(home, 'pages', 'beta')) && existsSync(freshB), 'sub-folder with live pages stays');
  assert.ok(existsSync(join(home, 'pages')), 'pages/ root itself is kept');
  assert.ok(!existsSync(stateA), 'state for deleted grouped page is removed');
  assert.ok(existsSync(stateB), 'state for live grouped page stays');

  // --all deletes the remaining grouped page and removes beta/, while keeping pages/ root.
  clean(home, { all: true, now: NOW });
  assert.ok(!existsSync(join(home, 'pages', 'beta')));
  assert.ok(existsSync(join(home, 'pages')));
});

test('clean: custom pages_dir keeps user files and unrelated empty folders when pruning emptied project folders', () => {
  const custom = join(home, 'custom-pages');
  const userEmpty = join(custom, 'my-empty-folder');
  const keepProj = join(custom, 'proj-keep');
  const emptyProj = join(custom, 'proj-empty');
  mkdirSync(userEmpty, { recursive: true });
  mkdirSync(keepProj, { recursive: true });
  mkdirSync(emptyProj, { recursive: true });
  const put = (p) => {
    writeFileSync(p, 'x');
    const t = (NOW - 40 * DAY) / 1000;
    utimesSync(p, t, t);
  };
  put(join(keepProj, 'old-20260101-000000.html'));
  put(join(keepProj, 'notes.txt'));
  put(join(emptyProj, 'old-20260101-000000.html'));

  clean(home, { now: NOW, pages: custom });
  assert.ok(!existsSync(emptyProj), 'project sub-folder emptied by cleanup is removed');
  assert.ok(existsSync(keepProj) && existsSync(join(keepProj, 'notes.txt')), 'sub-folder holding a user file stays');
  assert.ok(existsSync(userEmpty), 'unrelated empty folder inside custom pages_dir is not touched');
});
