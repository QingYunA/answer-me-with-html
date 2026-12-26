// Optional per-project sub-folder for pages/: <pages>/<project>/<slug>-<stamp>.html.
// Resolves the sub-folder name from --group, AM_GROUP, or the git top-level (or current folder) when config.group is "project".

import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';

export class GroupError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GroupError';
  }
}

// ASCII-safe slug (up to 24 chars, cutting at a hyphen boundary when possible), or '' when the text has no ASCII letters or digits.
export function slugText(text) {
  const s = String(text || '').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase().replace(/^-+|-+$/g, '');
  if (!s) return '';
  if (s.length <= 24) return s;
  const cut = s.slice(0, 24);
  const at = cut.lastIndexOf('-');
  return at > 0 ? cut.slice(0, at) : cut;
}

// relative() is '' for the same folder, also for spellings that differ only in case on Windows.
const samePath = (a, b) => relative(resolve(a), resolve(b)) === '';

// A home directory or a filesystem root (/ or C:\) has no meaningful project name.
export function isHomeOrRoot(dir, home = homedir()) {
  const p = resolve(dir);
  return dirname(p) === p || samePath(p, home);
}

// True when dir holds a git metadata entry (.git directory with HEAD, or a .git file starting with "gitdir:" for worktrees/submodules).
function isGitRoot(dir) {
  const dotGit = join(dir, '.git');
  let st;
  try {
    st = lstatSync(dotGit);
  } catch {
    return false;
  }
  if (st.isDirectory()) return existsSync(join(dotGit, 'HEAD'));
  if (st.isFile()) {
    try {
      return /^gitdir:\s*\S/i.test(readFileSync(dotGit, 'utf8'));
    } catch {
      return false;
    }
  }
  return false;
}

// Walk upward from cwd to find the enclosing git top-level directory, or null when cwd is not inside a repository.
export function gitTopLevel(cwd, home = homedir()) {
  let dir = resolve(cwd);
  for (;;) {
    if (isGitRoot(dir)) return dir;
    const parent = dirname(dir);
    if (parent === dir || samePath(dir, home)) return null;
    dir = parent;
  }
}

// Validate an explicit group name (--group or AM_GROUP): must be one folder name without path separators or traversal.
function parseExplicitGroup(raw, source) {
  const text = String(raw ?? '').trim();
  if (/[/\\\0]/.test(text) || text.includes('..')) {
    throw new GroupError(`${source} must be a single folder name (no path separators or "..")`);
  }
  const name = slugText(text);
  if (!name) throw new GroupError(`${source} needs a folder name with an ASCII letter or digit`);
  return name;
}

// Resolve the sub-folder name under pages/, or '' when pages go directly in pages/.
// Precedence: --group <name> > AM_GROUP (non-empty) > config.group === 'project' > ''.
export function resolveGroup({ flag, env = {}, config = {}, cwd = process.cwd(), home = homedir() } = {}) {
  if (flag !== undefined) return parseExplicitGroup(flag, '--group');
  if (env.AM_GROUP !== undefined && String(env.AM_GROUP).trim() !== '') {
    return parseExplicitGroup(env.AM_GROUP, 'AM_GROUP');
  }
  if (config.group !== 'project') return '';
  if (isHomeOrRoot(cwd, home)) return '';
  const root = gitTopLevel(cwd, home) ?? resolve(cwd);
  if (isHomeOrRoot(root, home)) return '';
  return slugText(basename(root));
}
