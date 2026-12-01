'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const api = require('../src/index.cjs');

function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'plasius-fs-glob-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  for (const name of ['src/a.ts', 'src/b.tsx', 'src/a.test.ts', '.config/hidden.ts', 'skip/deep/omit.ts', 'content-v2/hash', 'index-v5/entry']) {
    fs.mkdirSync(path.dirname(path.join(cwd, name)), { recursive: true }); fs.writeFileSync(path.join(cwd, name), '');
  }
  return cwd;
}

test('preserves the matcher while exposing the recorded filesystem entry points', async t => {
  const cwd = fixture(t); const options = { cwd, nodir: true, dot: true, posix: true, ignore: ['**/*.test.ts', 'skip/**'] };
  const expected = ['.config/hidden.ts', 'src/a.ts', 'src/b.tsx'];
  assert.equal(api('*.ts')('a.ts'), true);
  assert.equal(api.glob.sync, api.globSync); assert.equal(api.sync, api.globSync);
  assert.deepEqual(api.globSync('**/*.{ts,tsx}', options).sort(), expected);
  assert.deepEqual((await api.glob(['**/*.ts', '**/*.{ts,tsx}'], options)).sort(), expected);
  assert.deepEqual(api.globSync('src/*.{ts,tsx}', { cwd, ignore: '**/*.test.ts' }).sort(), ['src/a.ts', 'src/b.tsx']);
  assert.deepEqual(api.globSync('**/*.ts', { cwd, ignore: 'skip/**' }).sort(), ['src/a.test.ts', 'src/a.ts']);
  assert.deepEqual(await api.glob([], { cwd }), []);
});

test('supports absolute cache searches, shallow extglobs and missing roots', async t => {
  const cwd = fixture(t);
  assert.deepEqual((await api.glob(path.join(cwd, '*(content-*|index-*)'), { silent: true, nosort: true })).sort(), [path.join(cwd, 'content-v2'), path.join(cwd, 'index-v5')]);
  assert.deepEqual(await api.glob(path.join(cwd, 'content-v2/**'), { follow: false, nodir: true }), [path.join(cwd, 'content-v2/hash')]);
  assert.deepEqual(api.globSync(path.join(cwd, 'src/a.ts')), [path.join(cwd, 'src/a.ts')]);
  assert.deepEqual(await api.glob(path.join(cwd, 'missing/**')), []);
  assert.deepEqual(api.globSync('missing/**', { cwd }), []);
  assert.deepEqual(api.globSync('src/a.ts', { cwd, absolute: true }), [path.join(cwd, 'src/a.ts')]);
});

test('validates the complete request before filesystem access', async t => {
  const cwd = fixture(t); let opens = 0;
  const io = { opendirSync() { opens++; throw Error('unexpected'); }, opendir() { opens++; throw Error('unexpected'); } };
  for (const [pattern, options] of [
    ['../*', {}], [['x', '/absolute/*'], {}], ['*', { follow: true }], ['*', { arbitrary: true }], ['*', { silent: 'yes' }],
    ['*', { maximumEntries: 0 }], ['*', { maximumDirectories: Infinity }], ['*', { timeoutMs: NaN }], ['*', { signal: {} }],
    ['*', { ignore: path.join(cwd, '*') }], ['*', { ignore: Array(257).fill('*') }], ['*', { ignore: '{a,b}'.repeat(10) }],
    ['*', { ignore: Array(18).fill('a/**/..').join('/') }],
  ]) {
    assert.throws(() => api.globSync(pattern, { cwd, fs: io, ...options }));
    await assert.rejects(api.glob(pattern, { cwd, fs: io, ...options }));
  }
  assert.equal(opens, 0);
  assert.throws(() => api.globSync('*', null));
  assert.throws(() => api.globSync('*', { cwd, fs: {} }));
});

test('budgets fail instead of silently omitting files and all handles close', async t => {
  const cwd = fixture(t);
  for (const options of [{ maximumEntries: 1 }, { maximumDirectories: 1 }, { maximumResults: 1 }, { maximumDepth: 1 }]) {
    assert.throws(() => api.globSync('**/*', { cwd, dot: true, ...options }), /limit/i);
    await assert.rejects(api.glob('**/*', { cwd, dot: true, ...options }), /limit/i);
  }
  let closes = 0;
  const io = { ...fs, opendirSync(...args) { const dir = fs.opendirSync(...args); const close = dir.closeSync.bind(dir); dir.closeSync = () => { closes++; close(); }; return dir; } };
  assert.throws(() => api.globSync('**/*', { cwd, fs: io, maximumEntries: 1 }), /limit/i); assert.equal(closes, 1);
});

test('does not follow symlinks and prunes explicitly ignored subtrees', async t => {
  const cwd = fixture(t); fs.symlinkSync(path.join(cwd, 'src'), path.join(cwd, 'link'));
  assert.throws(() => api.globSync('**/*', { cwd }), /symlink/i);
  await assert.rejects(api.glob('**/*', { cwd }), /symlink/i);
  assert.ok(api.globSync('**/*.ts', { cwd, ignore: ['link/**', 'skip/**'] }).every(value => !value.startsWith('link/') && !value.startsWith('skip/')));
});

test('cancellation prevents further directory requests and closes the current handle', async t => {
  const cwd = fixture(t); const controller = new AbortController(); let opens = 0; let closes = 0;
  let settled; const closed = new Promise(resolve => { settled = resolve; });
  const io = { ...fs, opendir(target, options, callback) {
    opens++; fs.opendir(target, options, (error, dir) => {
      if (dir) { const close = dir.close.bind(dir); dir.close = async () => { closes++; await close(); settled(); }; }
      controller.abort(new Error('fixture cancellation')); callback(error, dir);
    });
  } };
  await assert.rejects(api.glob('**/*', { cwd, fs: io, signal: controller.signal }), /fixture cancellation/);
  assert.equal(opens, 1); assert.equal(closes, 1);
  await assert.rejects(api.glob('**/*', { cwd, fs: io, signal: controller.signal }), /fixture cancellation/);
  assert.throws(() => api.globSync('*', { cwd, signal: controller.signal }), /fixture cancellation/); assert.equal(opens, 1);
  await closed;
  await new Promise(resolve => setImmediate(resolve));
});

test('timeouts retain ignored native I/O capacity until the underlying walks settle', async t => {
  const cwd = fixture(t); const callbacks = [];
  const io = { ...fs, lstat(target, callback) { callback(null, fs.lstatSync(target)); },
    opendir(_target, _options, callback) { callbacks.push(callback); } };
  try {
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => api.glob('*', { cwd, fs: io, timeoutMs: 100 })));
    assert.ok(results.every(value => value.status === 'rejected'));
    await assert.rejects(api.glob('*', { cwd, fs: io, timeoutMs: 2 }), /capacity/i); assert.equal(callbacks.length, 8);
  } finally {
    for (const callback of callbacks) callback(null, { read: async () => null, close: async () => {} });
  }
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.ok((await api.glob('*', { cwd })).length > 0);
});

test('never hides permission errors behind silent mode', async t => {
  const cwd = fixture(t); const error = Object.assign(new Error('fixture denied'), { code: 'EACCES' });
  const io = { opendirSync() { throw error; }, opendir(_target, _options, callback) { callback(error); } };
  assert.throws(() => api.globSync('*', { cwd, fs: io, silent: true }), /fixture denied/);
  await assert.rejects(api.glob('*', { cwd, fs: io, silent: true }), /fixture denied/);
});

test('handles missing-path races explicitly and closes handles after read failures', async t => {
  const cwd = fixture(t); const missing = Object.assign(new Error('fixture missing'), { code: 'ENOENT' });
  const io = { opendirSync() { throw missing; }, opendir(_target, _options, callback) { callback(missing); } };
  assert.deepEqual(api.globSync('*', { cwd, fs: io, silent: true }), []);
  assert.deepEqual(await api.glob('*', { cwd, fs: io, silent: true }), []);
  assert.throws(() => api.globSync('*', { cwd, fs: io }), /fixture missing/);
  await assert.rejects(api.glob('*', { cwd, fs: io }), /fixture missing/);
  let closes = 0;
  const failing = { opendirSync() { return { readSync() { throw Error('read failure'); }, closeSync() { closes++; } }; },
    opendir(_target, _options, callback) { callback(null, { read: async () => { throw Error('read failure'); }, close: async () => { closes++; } }); } };
  assert.throws(() => api.globSync('*', { cwd, fs: failing }), /read failure/);
  await assert.rejects(api.glob('*', { cwd, fs: failing }), /read failure/);
  assert.equal(closes, 2);
  assert.deepEqual(api.globSync([], { cwd }), []);
  assert.deepEqual(api.globSync('*', { cwd: path.join(cwd, 'src/a.ts') }), []);
  assert.deepEqual(api.globSync(path.join(cwd, 'missing/**')), []);
  fs.symlinkSync(path.join(cwd, 'src'), path.join(cwd, 'root-link'));
  await assert.rejects(api.glob('*', { cwd: path.join(cwd, 'root-link') }), /symlink root/);
});

test('snapshots caller options and checks synchronous deadlines without truncation', async t => {
  const cwd = fixture(t); const options = { cwd, nodir: true };
  const selected = api.glob('*', options); options.nodir = false;
  assert.deepEqual(await selected, []);
  let closed = false;
  const io = { ...fs, opendirSync(...args) {
    const dir = fs.opendirSync(...args); const read = dir.readSync.bind(dir); const close = dir.closeSync.bind(dir);
    dir.readSync = () => { const until = Date.now() + 10; while (Date.now() < until) { /* Native-call delay fixture. */ } return read(); };
    dir.closeSync = () => { closed = true; close(); }; return dir;
  } };
  assert.throws(() => api.globSync('*', { cwd, fs: io, timeoutMs: 5 }), /timeout/);
  assert.equal(closed, true);
});

test('async root lookup never calls synchronous metadata APIs', async t => {
  const cwd = fixture(t); const original = fs.lstatSync;
  fs.lstatSync = () => { throw Error('synchronous metadata on async path'); };
  try { assert.ok((await api.glob('*', { cwd })).length > 0); }
  finally { fs.lstatSync = original; }
});

test('ignored root metadata retains admission and never opens directories after timeout', async t => {
  const cwd = fixture(t); const callbacks = []; let opens = 0;
  const io = { ...fs, lstat(_target, callback) { callbacks.push(callback); }, opendir() { opens++; throw Error('unexpected directory access'); } };
  try {
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => api.glob('*', { cwd, fs: io, timeoutMs: 100 })));
    assert.ok(results.every(value => value.status === 'rejected' && /timeout/.test(value.reason.message)));
    assert.equal(callbacks.length, 8); assert.equal(opens, 0);
    await assert.rejects(api.glob('*', { cwd, fs: io }), /capacity/);
  } finally {
    for (const callback of callbacks) callback(null, fs.lstatSync(cwd));
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(opens, 0);
  assert.ok((await api.glob('*', { cwd })).length > 0);
  await assert.rejects(api.glob('*', { cwd, fs: { ...fs, lstat: true } }), /filesystem port/);
});

test('empty traversal still checks the synchronous completion deadline', t => {
  const cwd = fixture(t); let closed = false;
  const io = { ...fs, opendirSync() { return {
    readSync() { const until = Date.now() + 10; while (Date.now() < until) { /* Blocking empty-read fixture. */ } return null; },
    closeSync() { closed = true; },
  }; } };
  assert.throws(() => api.globSync('*', { cwd, fs: io, timeoutMs: 5 }), /timeout/);
  assert.equal(closed, true);
});
