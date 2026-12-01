# TDR 0001: Recorded Filesystem API

Task: [glob #16](https://github.com/Plasius-LTD/glob/issues/16).

test-exclude uses `{ glob }` with async calls and `glob.sync`, relative patterns,
`cwd`, `nodir`, `dot`, `posix` and `ignore`. cacache uses absolute content trees
and shallow cache extglobs with `follow: false`, `nodir`, `silent` and `nosort`.
These observations define the compatibility surface, not every node-glob API.

Use bounded `opendir` buffers and an iterative directory queue. Compile all
patterns and ignores before opening a directory. Do not follow symlinks or
silently discard special entries or failed reads. Only explicit subtree ignores
prune traversal; missing roots produce no matches. Deduplicate results across
pattern groups and sort unless explicitly disabled.

Task #19 requires asynchronous root `lstat` in the same retained-work boundary
as directory reads. Tests prohibit synchronous root metadata and retain all
eight slots for ignored metadata callbacks until settlement. Check the deadline
at completion too, including empty or missing roots.

Tests cover both modes, absolute/relative searches, pattern arrays, hidden files,
ignores, preflight validation, budgets, symlinks, permissions, cancellation,
cleanup and eight ignored-I/O admission slots. CJS/ESM packed exports and the
sealed artifact allowlist must pass. Downstream tests must execute real
test-exclude/cacache discovery and the site's complete quality/security gates
against the verified release. Embedded matcher bundles remain separately owned.
