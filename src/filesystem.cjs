'use strict';
const fs = require('node:fs');
const path = require('node:path');
const matcher = require('./index.cjs');

/** Recorded build-tool filesystem options, not the complete node-glob API.
 * @typedef {object} FilesystemGlobOptions
 * @property {string} [cwd]
 * @property {boolean} [nodir]
 * @property {boolean} [dot]
 * @property {boolean} [posix]
 * @property {boolean} [nocase]
 * @property {boolean} [nobrace]
 * @property {boolean} [noextglob]
 * @property {boolean} [noglobstar]
 * @property {boolean} [absolute]
 * @property {boolean} [nosort]
 * @property {boolean} [silent] Missing-path races only; other errors still fail.
 * @property {false} [follow]
 * @property {string|string[]} [ignore]
 * @property {AbortSignal} [signal]
 * @property {Pick<typeof fs, 'opendir'|'opendirSync'> & Partial<Pick<typeof fs, 'lstat'>>} [fs] Trusted instrumentation port.
 * @property {number} [maximumEntries]
 * @property {number} [maximumDirectories]
 * @property {number} [maximumResults]
 * @property {number} [maximumDepth]
 * @property {number} [timeoutMs]
 */
const booleans = new Set(['nodir', 'dot', 'posix', 'nocase', 'nobrace', 'noextglob', 'noglobstar', 'absolute', 'nosort', 'silent']);
const special = new Set(['cwd', 'ignore', 'signal', 'fs', 'follow', 'maximumEntries', 'maximumDirectories', 'maximumResults', 'maximumDepth', 'timeoutMs']);
let activeWalks = 0;

/** @param {number|undefined} value @param {number} fallback @param {number} maximum */
function limit(value, fallback, maximum) {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 1 || value > maximum) throw new RangeError('Invalid traversal limit');
  return value;
}
/** @param {AbortSignal|undefined} signal */
function cancelled(signal) {
  if (signal?.aborted) throw signal.reason ?? new Error('Traversal cancelled');
}

/** Validate and compile every pattern, including ignores, before touching disk.
 * @param {string|string[]} patterns @param {FilesystemGlobOptions} options */
function request(patterns, options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) throw new TypeError('Traversal options must be an object');
  options = { ...options };
  for (const [key, value] of Object.entries(options)) {
    if (booleans.has(key)) { if (value !== undefined && typeof value !== 'boolean') throw new TypeError('Invalid traversal option'); }
    else if (!special.has(key)) throw new TypeError(`Unsupported traversal option: ${key}`);
  }
  if (options.follow !== undefined && options.follow !== false) throw new TypeError('Following symlinks is unsupported');
  if (options.cwd !== undefined && (typeof options.cwd !== 'string' || !options.cwd.length || options.cwd.length > 4096 || options.cwd.includes('\0'))) throw new TypeError('Invalid traversal root');
  const signal = options.signal;
  if (signal !== undefined && (!signal || typeof signal.aborted !== 'boolean' || typeof signal.addEventListener !== 'function' || typeof signal.removeEventListener !== 'function')) throw new TypeError('Invalid traversal signal');
  cancelled(signal);
  const io = options.fs ?? fs;
  if (!io || typeof io.opendir !== 'function' || typeof io.opendirSync !== 'function') throw new TypeError('Invalid filesystem port');
  if (io.lstat !== undefined && typeof io.lstat !== 'function') throw new TypeError('Invalid filesystem port');
  const limits = { entries: limit(options.maximumEntries, 100000, 1000000), directories: limit(options.maximumDirectories, 10000, 100000),
    results: limit(options.maximumResults, 50000, 1000000), depth: limit(options.maximumDepth, 64, 128), timeout: limit(options.timeoutMs, 15000, 60000) };
  const matching = { dot: options.dot, nocase: options.nocase, nobrace: options.nobrace, noextglob: options.noextglob, noglobstar: options.noglobstar, nonegate: true };
  matcher(patterns, { ...matching, ignore: options.ignore });
  const list = Array.isArray(patterns) ? patterns : [patterns];
  const ignores = options.ignore === undefined ? [] : Array.isArray(options.ignore) ? options.ignore : [options.ignore];
  const absolute = list.length > 0 && path.isAbsolute(list[0]);
  for (const pattern of [...list, ...ignores]) {
    if (pattern.includes('\0') || pattern.split('/').includes('..')) throw new RangeError('Parent traversal is unsupported');
  }
  if (list.some(value => path.isAbsolute(value) !== absolute) || ignores.some(value => path.isAbsolute(value))) throw new TypeError('Mixed roots or absolute ignores are unsupported');
  const cwd = path.resolve(options.cwd ?? '.');
  /** @type {Map<string, {root: string, absolute: boolean, patterns: string[]}>} */
  const grouped = new Map();
  for (const value of list) {
    const pattern = value.startsWith('./') ? value.slice(2) : value;
    const scan = matcher.scan(pattern, { nonegate: true });
    const base = scan.isGlob ? scan.base : path.dirname(pattern);
    const root = absolute ? path.resolve(base || path.parse(pattern).root) : cwd;
    const relative = absolute ? pattern.slice(base.length).replace(/^\/+/, '') : pattern;
    /** @type {{root: string, absolute: boolean, patterns: string[]}} */
    const group = grouped.get(root) ?? { root, absolute, patterns: [] };
    group.patterns.push(relative); grouped.set(root, group);
  }
  return { options, io, signal, limits, deadline: Date.now() + limits.timeout,
    groups: [...grouped.values()].map(group => ({ ...group, select: matcher(group.patterns, matching), descend: group.patterns.some(value => value.includes('/') || value.includes('**')) })),
    ignore: matcher(ignores, { ...matching, dot: true }), prune: matcher(ignores.filter(value => value.endsWith('/**')), { ...matching, dot: true }) };
}
/** @typedef {ReturnType<typeof request>} Request */
/** @typedef {{relative: string, depth: number}} Directory */
/** @param {Request} req @param {AbortSignal} [internal] */
function check(req, internal) {
  cancelled(req.signal); cancelled(internal);
  if (Date.now() >= req.deadline) throw new Error('Traversal timeout limit exceeded');
}
/** @param {unknown} error */
function missing(error) { return Boolean(error && typeof error === 'object' && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')); }
/** @param {Request} req @param {string} root */
function rootExists(req, root) {
  check(req);
  try { const info = fs.lstatSync(root); if (info.isSymbolicLink()) throw new Error('Traversal symlink root is unsupported'); return info.isDirectory(); }
  catch (error) { if (missing(error)) return false; throw error; }
}
/** @param {Request} req @param {string} root @param {AbortSignal} internal */
async function rootExistsAsync(req, root, internal) {
  check(req, internal);
  let info;
  try { info = await new Promise((resolve, reject) => (req.io.lstat ?? fs.lstat)(root, (error, value) => error ? reject(error) : resolve(value))); }
  catch (error) { check(req, internal); if (missing(error)) return false; throw error; }
  check(req, internal);
  if (info.isSymbolicLink()) throw new Error('Traversal symlink root is unsupported');
  return info.isDirectory();
}
/** @param {Request} req @param {Request['groups'][number]} group @param {Directory} current @param {import('node:fs').Dirent} entry
 * @param {Directory[]} queue @param {Set<string>} results @param {{entries:number,directories:number}} counts */
function visit(req, group, current, entry, queue, results, counts) {
  if (++counts.entries > req.limits.entries) throw new RangeError('Traversal entry limit exceeded');
  if (!entry.name || entry.name === '.' || entry.name === '..' || /[/\\\0]/u.test(entry.name)) throw new TypeError('Invalid directory entry');
  const relative = current.relative ? `${current.relative}/${entry.name}` : entry.name;
  if (relative.length > 4096) throw new RangeError('Traversal path limit exceeded');
  if (req.prune(relative)) return;
  if (entry.isSymbolicLink()) throw new Error('Traversal symlink is unsupported');
  const directory = entry.isDirectory();
  if (!directory && !entry.isFile()) throw new TypeError('Unsupported filesystem entry');
  if (!req.ignore(relative) && group.select(relative) && (!req.options.nodir || !directory)) {
    const output = group.absolute || req.options.absolute ? path.join(group.root, relative) : relative;
    results.add(req.options.posix ? output.split(path.sep).join('/') : output);
    if (results.size > req.limits.results) throw new RangeError('Traversal result limit exceeded');
  }
  if (directory && group.descend) {
    if (current.depth + 1 > req.limits.depth || ++counts.directories > req.limits.directories) throw new RangeError('Traversal directory/depth limit exceeded');
    queue.push({ relative, depth: current.depth + 1 });
  }
}

/** Bounded synchronous traversal; no result truncation.
 * @param {string|string[]} patterns @param {FilesystemGlobOptions} [options] @returns {string[]} */
function globSync(patterns, options = {}) {
  const req = request(patterns, options); const results = new Set(); const counts = { entries: 0, directories: 0 };
  for (const group of req.groups) {
    if (!rootExists(req, group.root)) continue;
    /** @type {Directory[]} */ const queue = [{ relative: '', depth: 0 }];
    if (++counts.directories > req.limits.directories) throw new RangeError('Traversal directory limit exceeded');
    while (queue.length) {
      check(req); const current = /** @type {Directory} */ (queue.pop());
      let dir;
      try { dir = req.io.opendirSync(path.join(group.root, current.relative), { bufferSize: 32 }); }
      catch (error) { if (req.options.silent && missing(error)) continue; throw error; }
      try { let entry; while ((entry = dir.readSync()) !== null) { check(req); visit(req, group, current, entry, queue, results, counts); } }
      finally { dir.closeSync(); }
    }
  }
  check(req);
  return req.options.nosort ? [...results] : [...results].sort();
}

/** @param {Request} req @param {AbortSignal} internal @returns {Promise<string[]>} */
async function walk(req, internal) {
  const results = new Set(); const counts = { entries: 0, directories: 0 };
  for (const group of req.groups) {
    check(req, internal); if (!await rootExistsAsync(req, group.root, internal)) continue;
    /** @type {Directory[]} */ const queue = [{ relative: '', depth: 0 }];
    if (++counts.directories > req.limits.directories) throw new RangeError('Traversal directory limit exceeded');
    while (queue.length) {
      check(req, internal); const current = /** @type {Directory} */ (queue.pop());
      let dir;
      try { dir = await new Promise((resolve, reject) => req.io.opendir(path.join(group.root, current.relative), { bufferSize: 32 }, (error, value) => error ? reject(error) : resolve(value))); }
      catch (error) { if (req.options.silent && missing(error)) continue; throw error; }
      try { check(req, internal); let entry; while ((entry = await dir.read()) !== null) { check(req, internal); visit(req, group, current, entry, queue, results, counts); } }
      finally { await dir.close(); }
    }
  }
  check(req, internal);
  return req.options.nosort ? [...results] : [...results].sort();
}

/** Bounded async traversal. Ignored native I/O retains capacity until it settles.
 * @param {string|string[]} patterns @param {FilesystemGlobOptions} [options] @returns {Promise<string[]>} */
async function glob(patterns, options = {}) {
  const req = request(patterns, options);
  if (!req.groups.length) return [];
  if (activeWalks >= 8) throw new Error('Traversal capacity limit exceeded');
  activeWalks++;
  const internal = new AbortController(); let timer; let abort;
  const bounded = new Promise((_, reject) => {
    abort = () => { const error = req.signal?.reason ?? new Error('Traversal cancelled'); internal.abort(error); reject(error); };
    req.signal?.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => { const error = new Error('Traversal timeout limit exceeded'); internal.abort(error); reject(error); }, req.limits.timeout);
  });
  const work = walk(req, internal.signal).finally(() => { activeWalks--; });
  try { return /** @type {string[]} */ (await Promise.race([work, bounded])); }
  finally { clearTimeout(timer); if (abort) req.signal?.removeEventListener('abort', abort); }
}
module.exports = { glob, globSync };
