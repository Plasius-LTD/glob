# Changelog

## [Unreleased]

## [1.1.6] - 2026-12-27

- Fix `scan` accepting invalid option containers such as `false`, `0`, `""` and
  `[]`. These now throw the documented `TypeError` (#32).

## [1.1.5] - 2026-12-13

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-12-13).

## [1.1.4] - 2026-12-06

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-12-06).

## [1.1.3] - 2026-12-05

- Refresh the exact minimatch engine to 11.0.10 and verify installed-engine
  option isolation, preserving Plasius matching and filesystem behavior (#25).

## [1.1.2] - 2026-12-01

- Require the shared tokenless OIDC release contract, permanently reject legacy credential registration, and isolate npm configuration during publication.

## [1.1.1] - 2026-12-01

- Keep asynchronous root metadata inside traversal cancellation/deadline and
  retained-admission boundaries; never call synchronous stat on the async path,
  and verify completion deadlines even when traversal returns no entries (#19).

## [1.1.0] - 2026-12-01

- Add lazy, bounded filesystem `glob`, `globSync`, `glob.sync` and `sync` APIs for
  recorded test-exclude/cacache consumers, preserving the callable matcher API
  and applying the same bounded compiler to selection and ignore patterns (#16).
- Reject unsupported traversal, enforce cancellation and resource budgets without
  truncating discovery, and test handle cleanup and ignored native-I/O capacity.

## [1.0.4] - 2026-11-29

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-11-29).

## [1.0.3] - 2026-11-25

- Retire first-registration enrollment after the verified 1.0.2 release and
  require the existing OIDC path for subsequent releases (#9).

## [1.0.2] - 2026-11-25

- Adopt the shared Schema first-registration template with the standard temporary
  `NPM_TOKEN`, exact enrollment and subsequent tokenless OIDC handover (#9).

- Align CD with the reviewed schema release template and remove glob-specific
  registration inputs, credentials and guards; retain standard OIDC publication,
  sealed-artifact verification and immutable release history.

## [1.0.1] - 2026-11-22

- Refresh supported npm dependency and security tooling baselines; preserve runtime API contracts (weekly maintenance, 2026-11-22).

- Reject excessive globstar depth before the matching engine can silently omit files.

- **Added**
  - Bounded nonrecursive matching and the build-tool compatibility surface required to remove picomatch from the site.
  - Explicit, temporary first-registration admission with exact-main verification, credential isolation and tested cleanup before permanent OIDC handover.

[Unreleased]: https://github.com/Plasius-LTD/glob/compare/v1.1.6...HEAD
[1.0.1]: https://github.com/Plasius-LTD/glob/releases/tag/v1.0.1
[1.0.2]: https://github.com/Plasius-LTD/glob/releases/tag/v1.0.2
[1.0.3]: https://github.com/Plasius-LTD/glob/releases/tag/v1.0.3
[1.0.4]: https://github.com/Plasius-LTD/glob/releases/tag/v1.0.4
[1.1.0]: https://github.com/Plasius-LTD/glob/releases/tag/v1.1.0
[1.1.1]: https://github.com/Plasius-LTD/glob/releases/tag/v1.1.1
[1.1.2]: https://github.com/Plasius-LTD/glob/releases/tag/v1.1.2
[1.1.3]: https://github.com/Plasius-LTD/glob/releases/tag/v1.1.3
[1.1.4]: https://github.com/Plasius-LTD/glob/releases/tag/v1.1.4
[1.1.5]: https://github.com/Plasius-LTD/glob/releases/tag/v1.1.5
[1.1.6]: https://github.com/Plasius-LTD/glob/releases/tag/v1.1.6
