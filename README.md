# @plasius/glob

Bounded glob matching for Plasius build tools, backed by published minimatch 11's
nonrecursive engine. No picomatch code or dependency is included.

```js
import glob, { isMatch, scan } from "@plasius/glob";
const sourceFile = glob("src/**/*.ts", { ignore: "**/*.test.ts" });
sourceFile("src/main.ts"); // true
isMatch(".env", "**/.env", { dot: true }); // true
scan("src/**/*.ts", { parts: true }).base; // "src"
```

CommonJS consumers can use `const glob = require("@plasius/glob")`. The default
export is callable, with `isMatch`, `scan` and an explicitly unsupported
`makeRe` property. This is a compatibility adapter for the recorded Vite,
Vitest, tinyglobby, fdir and Rollup use cases, not the entire picomatch API.

## Filesystem Compatibility

Named `glob()` and `globSync()` exports support the recorded `test-exclude` and
`cacache` filesystem calls. The callable default remains the matcher; CommonJS
callers use `const { glob } = require("@plasius/glob")`. `glob.sync` and `sync`
are aliases of `globSync`. Filesystem support is loaded only when invoked.

```js
import { glob, globSync } from "@plasius/glob";
const files = await glob("**/*.{ts,tsx}", {
  cwd: process.cwd(), nodir: true, dot: true,
  ignore: ["node_modules/**", ".git/**"],
  signal: new AbortController().signal,
});
globSync("src/**/*.ts", { cwd: process.cwd(), nodir: true });
```

Options are `cwd`, `nodir`, `dot`, `posix`, `nocase`, `nobrace`, `noextglob`,
`noglobstar`, `absolute`, `nosort`, `silent`, `follow: false`, `ignore` and
`signal`. A trusted `fs` instrumentation port must provide Node-compatible
`opendir` and `opendirSync`. Parent traversal, symlinks, mixed absolute/relative
patterns, absolute ignores and unrecorded options are rejected. `silent` only
permits missing-path races, never permission failures. Explicit `/**` ignores
prune subtrees. Results are sorted and deduplicated unless `nosort` is set.

Traversal fails rather than truncates at defaults of 100,000 entries, 10,000
directories, 50,000 results, depth 64 or 15 seconds. Trusted callers can set
`maximumEntries`, `maximumDirectories`, `maximumResults`, `maximumDepth` and
`timeoutMs`, up to 1,000,000 entries/results, 100,000 directories, depth 128 and
60 seconds. At most eight asynchronous walks may remain active; native I/O that
ignores cancellation retains its slot until settlement. Sync deadlines are
checked between entries and cannot interrupt a blocked native call. Use stable,
trusted build trees: this is not a sandbox against concurrent filesystem mutation
or a complete replacement for every node-glob API. See the
[design](docs/design/bounded-filesystem-compatibility.md) and
[ADR 0004](docs/adrs/adr-0004-bounded-filesystem-compatibility.md).

Async root metadata uses native asynchronous `lstat` inside the same admission,
deadline and cancellation boundary. The instrumentation port may optionally
provide Node-compatible `lstat`; ignored metadata work retains admission until
settlement, just like ignored directory operations. No synchronous metadata
lookup runs on the async traversal path.

Supported matching options are `dot`, `nocase`, `nobrace`, `noextglob`,
`noglobstar`, `nonegate`, `matchBase`/`basename`, `contains`, `windows` and
`ignore` (a pattern or array). `posix` is accepted for existing callers; the
engine supports POSIX character classes. `returnIndex` is accepted for the
anymatch wrapper, which owns the index result; this predicate returns booleans.
The scanner supports `parts` and `nonegate` and returns prefix/base/glob and
negation/magic classification. Unknown options throw rather than silently
changing selection. Inputs are never logged by the matcher.

Extended or bare parenthesized groups cannot span path separators; use brace
alternatives or a pattern array for those paths. Such groups throw explicitly.

Limits are 256 patterns including ignores, 1,024 UTF-16 code units per pattern,
8,192 aggregate pattern units, eight nesting levels, 256 expansions per
compiled pattern, 16 globstar segments per expanded pattern (including those
added for `contains`), and 4,096 units per candidate. Inputs exceeding a limit throw
`RangeError`; invalid types and unsupported APIs/options throw `TypeError`.
The engine still has finite CPU and memory costs: do not treat these limits as
permission to process unlimited hostile matching requests on a public endpoint.

`makeRe()` always throws. Generating arbitrary backtracking regular expressions
would restore the failure class this package removes. Vite's optional custom
`assetsInclude` filter must use explicitly reviewed RegExp values instead of
glob strings when this adapter is installed. The current Plasius site has no
custom asset glob filters. This restriction is covered by tests.

For the approved site integration, npm overrides map the dependency names
`picomatch` and `glob` to the verified published `@plasius/glob` package, after
their respective matcher and filesystem compatibility gates pass. Each alias remains a module
specifier used by upstream tools; package metadata, tarball and implementation
must identify this package. Validate the complete build/test/coverage and
security gates after replacement. Never use the alias to conceal picomatch
source or an unresolved advisory.
Aliases do not remove matcher implementations embedded in other packages'
bundled source; those require a separate owning-package change and verification.

Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build`,
`npm run test:coverage`, `npm run audit:npm` and `npm run pack:check`.
Tests use Node's built-in runner, 9,920 recorded match cases, scanner cases,
bounded adversarial processes, filesystem-denial checks and package integrity
checks. The requirement fixtures were generated from synthetic paths against
the existing toolchain; no private paths, credentials or feedback data are used.

See [Task #1](https://github.com/Plasius-LTD/glob/issues/1), the
[design](docs/design/build-tool-glob-compatibility.md) and
[ADR-0001](docs/adrs/adr-0001-nonrecursive-build-tool-matching.md).
Releases run exclusively through protected main/production `cd.yml`. No local
publication is permitted. A failed integration holds release; returning to
picomatch is outside the owner's approved removal plan.


## Package registration and trusted publishing

The release workflow follows the shared `@plasius/schema` template. Initial
registration of `@plasius/glob@1.0.2` is verified and its enrollment descriptor is
retired. Releases use main `cd.yml`, the `production` environment and npm Trusted
Publishing through OIDC. Ordinary releases do not use `NPM_TOKEN`; an explicit
first-registration request now fails before registry access. See the
[registration design](docs/design/shared-first-registration.md) and
[ADR 0003](docs/adrs/adr-0003-shared-schema-registration.md) for exact admission, credential cleanup
and the OIDC handover checks. Each release remains incomplete until CD and npm
registry integrity are verified.
