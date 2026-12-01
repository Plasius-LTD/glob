# Bounded Filesystem Compatibility

Async root metadata lookup must also use asynchronous native I/O. It shares the
walk's deadline/cancellation/admission scope and retains admission until ignored
metadata work settles. Never call a synchronous stat operation in the async path.

Delivery: site Story #2561 / Feature #885 / Epic #884, supporting existing matcher
adoption Task Plasius-LTD/plasius-ltd-site#2539. The inherited foundation flag is
delivery metadata only: mandatory dependency integrity cannot be disabled.

The published matcher replaces picomatch, not node-glob filesystem traversal.
Site `test-exclude` requires async `glob(patterns, options)` and `glob.sync()`;
`cacache` requires async absolute patterns, `follow:false`, `nodir`, `nosort` and
`silent`. Add these recorded surfaces to the same package, with `globSync`/`sync`
aliases. Keep the default callable matcher and its existing properties unchanged.
Load filesystem code lazily so pattern matching never accesses the filesystem.

Use Node directory handles and an iterative traversal, reusing the existing
bounded minimatch-backed compiler for both selection and ignore patterns. Never
copy upstream glob/picomatch implementations or generate backtracking regexes.
Validate the complete request before opening a directory. Reject unsupported
options, parent traversal, mixed absolute/relative patterns and symlinks rather
than silently changing coverage. Only explicit `/**` ignores prune subtrees.
Missing absolute search roots return no matches; other I/O errors propagate.
`silent` only permits missing-path races, never permission or budget failures.

Default limits: 100,000 entries, 10,000 directories, 50,000 results, depth64 and
15s. Reviewed callers may select bounded limits up to 1,000,000 entries/results,
100,000 directories, depth128 and60s. Exceeding any limit fails the whole request,
never truncates results. Async traversal supports cancellation, finite deadlines
and at most eight underlying walks; timed-out native I/O retains its slot until
it settles. Sync traversal checks deadlines/cancellation between directory entries
but cannot interrupt one native filesystem call. This is a trusted, stable build
tree API, not a filesystem sandbox against concurrent hostile mutation.

Tests must cover matcher compatibility, both filesystem modes, real recorded
coverage/cache callers, hidden files, braces/extglobs, absolute roots, ignores,
deduplication, missing paths, symlinks, invalid requests, resource budgets,
cancellation/deadlines, ignored I/O capacity and handle cleanup. Keep >=80% source
coverage, full types/lint/build/pack/privacy/audit, and publish only through
approved main production CD. Site aliases may consume only the verified release;
prove resolved metadata/tarballs and OSV closure, not just renamed package keys.
Embedded matcher copies in third-party browser tooling remain separately tracked
and must not be represented as removed by an npm alias.
