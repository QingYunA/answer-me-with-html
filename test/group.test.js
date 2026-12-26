import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import { slugText, isHomeOrRoot, gitTopLevel, resolveGroup, GroupError } from '../src/group.js';

let root;
let fakeHome;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'am-group-'));
  fakeHome = join(root, 'home');
  mkdirSync(fakeHome, { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('slugText: normalizes names to ASCII lowercase slugs and returns empty for non-ASCII only', () => {
  assert.equal(slugText('Answer Me With HTML'), 'answer-me-with-html');
  assert.equal(slugText('my_app.v2'), 'my-app-v2');
  assert.equal(slugText('---'), '');
  assert.equal(slugText('中文项目'), '');
  assert.equal(slugText('very-long-repository-name-with-many-words'), 'very-long-repository');
  assert.equal(slugText('abcdefghijklmnopqrstuvwxyz1234'), 'abcdefghijklmnopqrstuvwx');
});

test('isHomeOrRoot: detects filesystem root and home directory', () => {
  assert.equal(isHomeOrRoot(parse(root).root, fakeHome), true);
  assert.equal(isHomeOrRoot(fakeHome, fakeHome), true);
  assert.equal(isHomeOrRoot(join(fakeHome, 'repo'), fakeHome), false);
});

test('gitTopLevel: finds a git repo root (.git dir or gitdir file) and stops at home', () => {
  const repo = join(fakeHome, 'my-repo');
  const nested = join(repo, 'packages', 'web');
  mkdirSync(join(repo, '.git'), { recursive: true });
  writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  mkdirSync(nested, { recursive: true });
  assert.equal(gitTopLevel(nested, fakeHome), repo);

  // A worktree or submodule has a .git file pointing to its gitdir.
  const wt = join(fakeHome, 'my-worktree');
  const wtSub = join(wt, 'src');
  mkdirSync(wtSub, { recursive: true });
  writeFileSync(join(wt, '.git'), 'gitdir: /path/to/.git/worktrees/my-worktree\n');
  assert.equal(gitTopLevel(wtSub, fakeHome), wt);

  // A bare directory named .git without HEAD is not a git repo.
  const fake = join(fakeHome, 'not-a-repo');
  mkdirSync(join(fake, '.git'), { recursive: true });
  assert.equal(gitTopLevel(fake, fakeHome), null);

  // Outside any git repository returns null.
  const plain = join(fakeHome, 'plain-dir');
  mkdirSync(plain, { recursive: true });
  assert.equal(gitTopLevel(plain, fakeHome), null);
});

test('resolveGroup: off by default, project uses git top-level or cwd, home/root/non-ASCII give no sub-folder', () => {
  const repo = join(fakeHome, 'Demo_Repo');
  const sub = join(repo, 'src', 'ui');
  mkdirSync(join(repo, '.git'), { recursive: true });
  writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  mkdirSync(sub, { recursive: true });

  assert.equal(resolveGroup({ config: { group: 'off' }, cwd: sub, home: fakeHome }), '');
  assert.equal(resolveGroup({ config: {}, cwd: sub, home: fakeHome }), '');
  assert.equal(resolveGroup({ config: { group: 'project' }, cwd: sub, home: fakeHome }), 'demo-repo');

  const plain = join(fakeHome, 'Standalone App');
  mkdirSync(plain, { recursive: true });
  assert.equal(resolveGroup({ config: { group: 'project' }, cwd: plain, home: fakeHome }), 'standalone-app');

  // Home directory and filesystem root never produce a sub-folder.
  assert.equal(resolveGroup({ config: { group: 'project' }, cwd: fakeHome, home: fakeHome }), '');
  assert.equal(resolveGroup({ config: { group: 'project' }, cwd: parse(root).root, home: fakeHome }), '');

  // A home directory that itself has .git still yields no sub-folder for a child inside it if gitTopLevel resolves to home.
  mkdirSync(join(fakeHome, '.git'), { recursive: true });
  writeFileSync(join(fakeHome, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  assert.equal(resolveGroup({ config: { group: 'project' }, cwd: plain, home: fakeHome }), '');
  rmSync(join(fakeHome, '.git'), { recursive: true, force: true });

  // A folder whose name has no ASCII letters or digits produces no sub-folder.
  const cjk = join(fakeHome, '测试项目');
  mkdirSync(cjk, { recursive: true });
  assert.equal(resolveGroup({ config: { group: 'project' }, cwd: cjk, home: fakeHome }), '');
});

test('resolveGroup: --group overrides AM_GROUP and config; rejects traversal and empty names', () => {
  const plain = join(fakeHome, 'proj');
  mkdirSync(plain, { recursive: true });

  assert.equal(resolveGroup({ env: { AM_GROUP: 'Env App' }, config: { group: 'off' }, cwd: plain, home: fakeHome }), 'env-app');
  assert.equal(resolveGroup({ flag: 'Flag App', env: { AM_GROUP: 'Env App' }, config: { group: 'project' }, cwd: plain, home: fakeHome }), 'flag-app');
  // Blank AM_GROUP is ignored and falls back to config.
  assert.equal(resolveGroup({ env: { AM_GROUP: '   ' }, config: { group: 'project' }, cwd: plain, home: fakeHome }), 'proj');

  for (const bad of ['../escape', 'a/b', 'a\\b', 'a..b', 'a\0b', '', '   ', '---', '中文']) {
    assert.throws(() => resolveGroup({ flag: bad, cwd: plain, home: fakeHome }), GroupError, `flag ${JSON.stringify(bad)}`);
  }
  for (const bad of ['../escape', 'a/b', 'a\\b', 'a..b', '---']) {
    assert.throws(() => resolveGroup({ env: { AM_GROUP: bad }, cwd: plain, home: fakeHome }), GroupError, `AM_GROUP ${JSON.stringify(bad)}`);
  }
});
