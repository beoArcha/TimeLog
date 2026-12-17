# Architecture Tests Review 2026-12

Scope: the TypeScript suite in `tests/architecture/` (rules, specs, unit tests, core, registry; about 7,900 lines) and the
Rust suite in `src-tauri/tests/architecture/` (about 2,600 lines), measured against `AGENTS.md`,
`.agents/rules/testing_standards.md` §12 and the rules the suites claim to enforce. Reviewed on `main` at `05e7cf5c`.

## Verification level

| Check | Result |
| --- | --- |
| `cargo test --test architecture_tests` | 72 passed |
| `bun x vitest run tests/architecture/specs`, two runs back to back, no cargo running | run 1: 16 files passed; run 2: 3 files failed with `Hook timed out in 10000ms` (`max-nested-ifs`, `no-raw-html-primitives`, `test-governance`) |
| `bun x vitest run tests/architecture` (specs and rule unit tests) | 4 files failed with the same hook timeout (`exporter-isolation`, `no-inline-theme-ternaries`, `persistence-boundary`, `root-folder-aliases`); 486 tests passed |
| The failing specs run alone | pass |

Code probes (counts on `main`): `setInterval` outside the two live-elapsed hooks: 3; raw palette classes
(`text-emerald-500` etc.) in `features/`, `layouts/`, `components/`: 82; `#[allow(clippy::too_many_arguments)]`: 2;
`#[cfg(test)]` in production Rust: 1 file; `.unwrap()` in production Rust: 6 outside that test module; `any` in `src/`: 0;
`translate(...) || '...'`: 0.

## Findings

Priorities: P1 makes a gate unreliable or lets a stated rule pass unchecked; P2 is a gap between a documented rule and
what is enforced; P3 is maintainability or documentation.

### ARCH-01 (P1) The TypeScript suite is flaky: every spec rebuilds the whole graph

Each of the 16 spec files calls `DependencyGraphBuilder.buildGraph(src)` in its own `beforeAll`. Vitest runs spec files
in separate workers, so `SourceCache` (CLIX-50, PR #150) is shared only inside one worker and the graph is parsed up to
16 times in parallel. Under ordinary load a `beforeAll` exceeds the 10 s hook timeout: one of two back-to-back runs
failed without cargo running. The Phase 23 gate requires the suites to pass "without raised timeouts", and CI runs the
same specs.

Fix direction: build the graph once per run (one spec entry that runs every rule against one graph, or a
`globalSetup` that writes the parsed graph to a cache file the specs read), not a higher timeout. Card: P23-01.

### ARCH-02 (P1) Rust rules pass a file they cannot read

`generic_errors.rs`, `sql_isolation.rs`, `tauri_isolation.rs` (`let Ok(content) = fs::read_to_string(file) else { return Vec::new() }`),
`max_nested_ifs.rs` (`if let Ok(..)`) and `dependency_graph.rs` (`else { return }`) skip an unreadable file silently,
so the file counts as compliant. This is the swallowed infrastructure error that
`backend_rust_engineering_standards.md` §4.4 forbids. A read failure should fail the test with the path.

### ARCH-03 (P1) "Shared components never detect the runtime" checks only one way of doing it

`runtime-isolation` flags `@tauri-apps/*` imports in `components/`, `layouts/`, `features/` and `plugins/`.
`src/common/utils/environment.ts` exports `isDesktopEnvironment()` (`'__TAURI_INTERNALS__' in window`), and nothing stops
a component, a layout or a `common/hooks/` hook from importing it; `window.__TAURI__` checks are not detected either.
Today only the four routers and `App.tsx` use it, which is correct, so the rule can be tightened without fixes.

### ARCH-04 (P2) Boundary rules match import strings, not resolved modules, and cover part of the scope

- `engine-boundary` checks `components/`, `layouts/`, `common/hooks/`, `features/tasks/hooks/` and `features/reports/`
  only; `features/cli`, `features/settings`, `features/timelogs` and the rest are not covered.
- `engine-boundary` and `persistence-boundary` test `specifier.includes('plugins/engine/…')` instead of
  `resolvedPath`, so a barrel or a renamed path passes.
- `persistence-boundary` forbids `PersistenceRouter` in presentation code, while
  `frontend_engineering_standards.md` §2 says "all engine and storage access goes through `EngineRouter` and
  `PersistenceRouter`". The code follows the stricter test (no feature imports the router); the rule text should say
  "through `DataContext` and hooks".
- `timer-live-calculation` scans `components/` and `layouts/` only, by regex per line; `features/` is not covered
  (`TimezoneSettingsCard.tsx` runs a `setInterval` clock, which may be legitimate but is not reviewed by any rule).

### ARCH-05 (P2) Documented as enforced, not enforced

| Rule | Where it is stated | State |
| --- | --- | --- |
| No `any` | `AGENTS.md` rule 9 | ESLint `no-explicit-any` is `warn`; 0 occurrences, so `error` costs nothing |
| No raw palette colour classes | `USERINTERFACE.md`, `AGENTS.md` rule 8 | no rule; 82 occurrences |
| No hard-coded colours | `AGENTS.md` rule 8 | no rule; `'#8b5cf6'` repeated in 4 files as the default project colour |
| No `#[allow(clippy::too_many_arguments)]` | `backend_rust_engineering_standards.md` §2.1 | no rule; 2 occurrences |
| Rust tests not in `#[cfg(test)]` modules of production files | `testing_standards.md` §1 | no rule; `src/cli/shared/validation.rs` |
| No `unwrap()` in production | `development_workflow_standards.md` §2.3 | no clippy `unwrap_used`; 6 occurrences |
| `it('should … when …')`, AAA / BDT markers | `testing_standards.md` §2.1, §3.1 (marked enforced) | `test-governance` checks snake_case titles and `getElementById` only |
| LOC limits | `code_quality_standards.md` §1.3 | no rule in either suite |
| No `translate(...) \|\| 'fallback'` | `AGENTS.md` rule 7 | no rule; 0 occurrences |

### ARCH-06 (P2) Rust detectors are line scanners, not syntax-aware

The crate has no `syn` dependency; every Rust rule scans lines or characters. `generic_errors` sees a forbidden error
type only when `-> Result<` and the type share a line; `sql_isolation` checks only lines that contain a quote, so SQL in
a multi-line raw string outside `repositories/` is not detected (none exists today). `testing_standards.md` §12 asks for
syntax-aware inspection where practical; `syn` as a dev-dependency covers all four detectors.

### ARCH-07 (P2) Rule unit tests are missing for half of the rules

`testing_standards.md` §12 requires positive and negative cases for every rule. TypeScript rules without a unit test:
`runtime-isolation`, `engine-boundary`, `persistence-boundary`, `timer-live-calculation`, `root-folder-aliases`,
`i18n-quality`. `test-governance` keeps its unit cases inside the spec file. Rust: `layer_boundaries` and
`forbidden_dependencies` have no unit test of their own.

### ARCH-08 (P3) Rust layer and cycle coverage

`layer_boundaries_test.rs` constrains `types`, `repositories`, `engine` and `cli`, but not `persistence` (must not import
`engine`, `cli`, `commands`), `sinks` or `workflows`. `cyclic_dependencies_test.rs` checks the headless modules only;
`commands`, `app` and `tray` may form cycles unnoticed.

### ARCH-09 (P3) Smaller points

- The legacy allowlist of `jsx-content-model` (`DataTableViewer.tsx`, `TimeLogTableRow.tsx`) has no card; it belongs
  to the Phase 34 file-length item.
- `i18n-quality-gates` hard-codes "12 domains" and "10 locales" in test titles; they should come from `I18N_DOMAINS`
  and the locale contract.
- CI's architecture job runs `tests/architecture/specs` only; the rule unit tests run only in the full frontend run.
- `ENGINEERING.md` lists 11 of 16 TypeScript specs and 6 of 8 Rust suites (docs plan U-13).

## Proposed cards

| Card | Findings | Phase | Size |
| --- | --- | --- | --- |
| P23-01 Architecture suite builds the graph once | ARCH-01 | 23, Group A (the gate depends on it) | S–M |
| Rust rules fail on unreadable files | ARCH-02 | 34, Group D | S |
| Runtime isolation covers `isDesktopEnvironment` and `__TAURI__` | ARCH-03 | 34, Group D | S |
| Boundary rules on resolved paths, full `features/` scope, rule text aligned | ARCH-04 | 34, Group D | M |
| Cheap enforcement: `no-explicit-any` as error, clippy `too_many_arguments` and `unwrap_used`, no `#[cfg(test)]` in `src/` | ARCH-05 (part) | 34, Group D | S |
| Colour tokens: palette classes and the default project colour | ARCH-05 (part) | 28 or 34 (82 call sites, split) | L |
| P23-02 LOC limits with per-file downgrades (400/600 source, 600/900 tests; one TS rule scans `.rs` too) | ARCH-05 (part) | 23, Group A (moved forward by the owner, 2026-12-17) | M |
| `syn`-based Rust detectors | ARCH-06 | 34, Group D | M |
| Missing rule unit tests | ARCH-07 | 34, Group D | M |
| Layer and cycle coverage | ARCH-08 | 34, Group D | S |
