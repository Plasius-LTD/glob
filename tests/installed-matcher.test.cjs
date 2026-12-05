const { test } = require('node:test');
const assert = require('node:assert/strict');
const { minimatch } = require('minimatch');
const matcher = require('../src/index.cjs');

test('installed engine keeps independent case-sensitive callers isolated', () => {
  const pattern = 'cache-case-isolation.txt';
  const candidate = pattern.toUpperCase();
  const options = JSON.parse('{"__proto__":{"nocase":true}}');
  const observations = [
    minimatch(candidate, pattern, options),
    minimatch(candidate, pattern),
    minimatch(candidate, pattern, {}),
    minimatch('OTHER-CASE.TXT', 'other-case.txt'),
  ];
  assert.deepEqual(observations, [false, false, false, false]);
  assert.equal(minimatch(candidate, pattern, { nocase: true }), true);
  assert.equal(minimatch(pattern, pattern), true);
});

test('installed engine preserves hidden-file denial across special option keys', () => {
  const pattern = '*cache-dot-isolation.txt';
  const candidate = '.cache-dot-isolation.txt';
  const options = Object.defineProperty({}, '__proto__', {
    enumerable: true, value: { dot: true },
  });
  const observations = [
    minimatch(candidate, pattern, options),
    minimatch(candidate, pattern),
    minimatch(candidate, pattern, {}),
  ];
  assert.deepEqual(observations, [false, false, false]);
  assert.equal(minimatch(candidate, pattern, { dot: true }), true);
  assert.equal(minimatch('cache-dot-isolation.txt', pattern), true);
});

test('installed engine retains explicit options without inheriting special-key values', () => {
  const pattern = '*cache-mixed-options.txt';
  const hidden = '.CACHE-MIXED-OPTIONS.TXT';
  const options = JSON.parse('{"nocase":true,"__proto__":{"dot":true}}');
  const observations = [
    minimatch(hidden, pattern, options),
    minimatch(hidden, pattern, { nocase: true }),
    minimatch(hidden, pattern),
  ];
  assert.deepEqual(observations, [false, false, false]);
  assert.equal(minimatch('CACHE-MIXED-OPTIONS.TXT', pattern, { nocase: true }), true);
  assert.equal(minimatch(hidden, pattern, { dot: true, nocase: true }), true);
});

test('Plasius matching keeps its existing option rejection and independent compilers', () => {
  const pattern = 'wrapper-case-isolation.txt';
  const special = JSON.parse('{"__proto__":{"nocase":true,"dot":true}}');
  assert.throws(() => matcher(pattern, special), /Unsupported glob option/);
  minimatch(pattern.toUpperCase(), pattern, special);
  assert.equal(matcher(pattern)(pattern.toUpperCase()), false);
  assert.equal(matcher.isMatch(pattern.toUpperCase(), pattern, { nocase: true }), true);
  assert.equal(matcher('*')('.private'), false);
  assert.equal(matcher('*', { dot: true })('.private'), true);
});
