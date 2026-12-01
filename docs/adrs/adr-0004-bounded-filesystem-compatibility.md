# ADR 0004: Bounded Filesystem Compatibility

Status: Accepted

## Context

The site intends to replace picomatch with this package, but test-exclude and
cacache separately require node-glob filesystem traversal. Reintroducing upstream
glob does not implement the Plasius-first dependency policy. Task #16, site Story
#2561 and Feature #885 track the required compatibility and downstream release.

## Decision

Preserve the callable matcher and add lazy named filesystem exports. Use Node's
iterative directory APIs and the existing bounded compiler for both selection
and ignores. Support only recorded consumer options and fail explicitly on
unsupported behavior, symlinks, cancellation or exhausted resource budgets.
Maintain eight-operation asynchronous admission even after a caller times out
until underlying native work settles, including root metadata lookup. Async
traversal must never perform synchronous root I/O (#19). Do not copy upstream
glob/picomatch code.

Publish through the existing main/production CD workflow before downstream
adoption. Security enforcement is unconditional, not controlled by the audio
feature flag. The associated product Feature retains its remotely controlled
`game.audio.foundation.enabled` rollout flag.

## Consequences

The same published package can satisfy the two distinct dependency names after
real consumer validation. It does not claim complete node-glob compatibility or
remove embedded third-party matcher bundles. Traversal is for stable trusted
build trees, not a security boundary for concurrently hostile filesystems.
Synchronous native calls remain non-interruptible. Every limit fails instead of
silently omitting instrumented files. Details are in the filesystem design and
TDR 0001; tests and the exact package inventory are release gates.
