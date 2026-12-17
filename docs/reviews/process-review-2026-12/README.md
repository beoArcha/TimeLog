# Process Review 2026-12: Rules and Manifesto, CI/CD, Test Organization

Status: owner decisions answered on 2026-12-17; the Phase 23 part is scheduled as Groups H and I of [`phase-23.md`](../../task_list/phase-23.md). See [Proposed work](#proposed-work) and [Owner decisions](#owner-decisions).

- Date: 2026-12-17, at `main` 0221ec7c.
- Scope: how three systems are organized and whether the idea behind each still fits the project: the documentation contract (`AGENTS.md`, `.agents/rules/`, `docs/manifesto/`), the CI/CD pipeline (`.github/`), and the test tiers. The code inside the workflows and tests is out of scope except where it shows how the system really behaves.
- Related: the rules unification plan (`docs_rules_unification_plan.md`, not committed yet) holds the line-level findings B1–B4, R1–R8 and M1–M7 for rules and manifesto. The [architecture tests review](../architecture-tests-2026-12/README.md) covers the rule implementations. This document does not repeat them; it looks at the shape.

## Summary

The three systems share one pattern: **the design is good and the guarantees are weaker than they look.**

- The rules describe a strict contract and mark rules as *(enforced)*, but nothing checks that the enforcement exists, and the rules themselves can be deleted by a direct push without any check noticing (`e536fcb3`).
- CI has a well-built PR gate with path filters and one unified verdict, but `main` does not require it, so it is advisory. The three places that define "green" (PR, push to `main`, release pre-flight) check three different things, and the full Playwright suite runs nowhere.
- The test tiers are clear and mirrored between TypeScript and Rust, and cross-runtime parity is a strong idea. The desktop application that users install, real Tauri GUI with real IPC, has no automated test at all.

The top three changes, in order: make the PR gate required on `main`; define one verification ladder used by PR, `main` and release; give the desktop runtime one automated smoke path.

## 1. Rules and manifesto

### How it works (rules)

- `AGENTS.md` is the entry point and declares precedence: `AGENTS.md` → `.agents/rules/*` → `ENGINEERING.md` → other docs.
- Nine rule files (about 1,300 lines) hold the agent contract. `CLAUDE.md` imports six of them; other tools read `AGENTS.md`.
- `docs/manifesto/` holds the human-facing specifications (`ENGINEERING`, `NAMING`, `CLI`, `USERINTERFACE`, `USEREXPERIENCE`) and the roadmap (`MASTERMAP`, about 1,100 lines).
- Since PR #168, `docs/task_list/` holds execution: one card per task, one file per phase.
- `docs:validate` guards the manifesto, the root README and the wiki: naming, release asset names, file links.

### What works (rules)

- A declared precedence order, with the instruction to report conflicts instead of picking one. Few projects state this.
- The "*(enforced: test-name)*" marker idea: a rule that names its test is a rule that can be trusted.
- Rules are written as testable statements more often than as advice.
- The owner decision of 2026-12-17 sets the right split: manifesto for people, rules for agents, `AGENTS.md` as preamble and linker, `CLAUDE.md` as linker only.

### Problems in the organization (rules)

| # | Problem | Why it matters |
| --- | --- | --- |
| P-R1 | **One fact, several homes.** The non-negotiable rules live in `AGENTS.md` and again in the rule files and in `ENGINEERING.md`; commit discipline, docs-only bypass and the self-assessment ban are each written twice. | Every copy drifts on its own. R1 (LOC 200/400 vs ~300) and R2 (two sets of Graphify tool names) are drift, not decisions. |
| P-R2 | **"Enforced" is a claim nobody checks.** ARCH-05 lists rules marked as enforced that have no test, LOC being the clearest. | An agent that trusts the marker skips its own check. A false marker is worse than none. |
| P-R3 | **Nothing guards the contract itself.** The rule files were deleted by a direct push and the docs gate stayed green, because it does not scan `.agents/` or `AGENTS.md`. Only the manifesto links caught it, and only on the next PR. | The most important documents in the repository have the weakest protection. |
| P-R4 | **Facts that the code knows are typed by hand.** Lists of architecture tests, graph sizes, locale counts ("6-locale parity"), file paths, the version example `1.10.4`. | These go stale on the next feature (M2, M3, M4, M6, R8). They should be generated or checked. |
| P-R5 | **Principles, process and tool notes share one layer.** Stable principles (layering, errors) sit next to ceremony (phase gates, commit message bullet counts) and tool quirks (Antigravity `BypassSandbox`, `trigger: always_on`). | Every agent loads all of it. The always-on part should be short; process and tool notes belong in files loaded when that workflow runs. |
| P-R6 | **The roadmap is also a changelog and a status board.** `MASTERMAP` keeps delivered history for Phases 1–22 and checkbox status, while `CHANGELOG` and now `docs/task_list` own those. | Three status sources disagree; the file is too long for anyone to read before a change. |
| P-R7 | **Rules change inside feature work.** Rule edits arrive in feature commits and direct pushes, with no owner review step and no record of why. | The contract evolves silently; reviewers of a feature PR do not look at rule diffs. |
| P-R8 | **The documents name no owner and no "verified at".** | A reader cannot tell a description of today from a description of last month. |

### Recommendations (rules)

1. **Single home per fact, everything else links.** Apply the D-G split (already planned as PRs 4–6 of the unification plan) and add one rule to `documentation_standards.md`: a fact may be stated once; other places link to it.
2. **Make "(enforced: X)" machine-checked.** `docs:validate` parses every `enforced:` marker in `AGENTS.md` and the rules and fails if the named test file does not exist. Cheap, and it turns P-R2 into a build failure.
3. **Extend `docs:validate` to the contract** (planned for PR 4): `AGENTS.md`, `CLAUDE.md`, `.agents/rules/`, `docs/task_list/`, `docs/reviews/`. Add a presence check: the nine rule files listed in `AGENTS.md` must exist, and `CLAUDE.md` must import each of them.
4. **Generate the facts the code owns.** The architecture-test tables and graph numbers come from a script (or are replaced by a link to the test directory and `graphify-out/GRAPH_REPORT.md`); locale lists come from `metadata.json` / `I18N_DOMAINS`.
5. **Two layers of rules.** A short always-loaded core (architecture, non-negotiables, definition of done; target under 300 lines) and on-demand files (multi-agent workflow, documentation writing, tool notes). `CLAUDE.md` imports the core; workflows link the rest.
6. **Rule changes are their own PRs** with a `docs(rules):` prefix and a one-line "why" in the PR. Combined with a required PR gate (section 2), this closes P-R7.
7. **A "Verified" line** at the top of each manifesto document (`Verified against main <sha> on <date>`), refreshed by the phase's manual verification card.

## 2. CI/CD

### How it works (CI/CD)

```text
PR ──► pr-checks.yml
        detect-changes (path filters: docs · frontend · rust · e2e · layout_geometry · ci_config)
        ├─ Documentation Gate   docs:validate
        ├─ Frontend Gate        typecheck · lint · TS architecture specs · Vitest (full on open, "related" on push)
        ├─ Rust Gate            fmt · clippy · Rust architecture tests · cargo test (all)
        ├─ E2E Smoke            test:smoke · Playwright reports-print spec
        ├─ Layout Geometry      one Playwright spec, only when layout/CSS changed
        └─ PR Gate (Unified)    one verdict over the above; docs-only PRs skip the app suites
push main/release ──► test.yml   typecheck · lint · Vitest unit + integration (coverage) · Rust unit + integration
                                  (tarpaulin) · coverage report (40 % lines) · build + build:web
manual ──► promote-to-release.yml   merge main → release with -X theirs, release to odd minor, main to next even
manual ──► release.yml   pre-flight (verify-release: typecheck, build, bindings, cargo test, smoke)
                          → Tauri builds (3 OS) + web build → tag app-vX.Y.Z + GitHub release → Pages
PR merged into release ──► fix-down.yml   cherry-pick onto main, version files kept as on main, opens a backport PR
```

### What works (CI/CD)

- Path-filtered PR gates with one unified verdict job. Docs-only PRs are cheap, which matches `testing_standards.md` §11.
- "Full suite when the PR opens, related tests on later pushes", with a fallback to the full suite for shared code, config and tests. A sensible cost trade-off.
- Composite actions for setup and test runs keep the workflows short.
- Release discipline exists: odd/even minors, a tag-exists guard, a pre-flight, and an automatic backport of release fixes.

### Problems in the organization (CI/CD)

| # | Problem | Evidence | Why it matters |
| --- | --- | --- | --- |
| P-C1 | **The PR gate is advisory.** `main` protection requires linear history only: no required status checks, no required PR. | `gh api .../branches/main/protection`; direct pushes `e536fcb3`, `05e7cf5c` | Everything in `pr-checks.yml` can be bypassed, and was: the rule deletion and the stale `Cargo.lock` reached `main` with no gate. GitHub auto-merge cannot be used either, because with no required checks it merges at once. |
| P-C2 | **Three definitions of "green".** PR: TS + Rust architecture tests, all cargo tests, 2 Playwright specs. Push to `main`: Vitest unit + integration and Rust unit + integration only (no TS or Rust architecture tests, no smoke, no E2E). Release pre-flight: typecheck, build, cargo test, smoke (no lint, no Vitest, no architecture tests). | `pr-checks.yml`, `test.yml`, `verify-release.yml` | The release, the most important artifact, gets the thinnest check. A commit that reached `main` without a PR is never architecture-checked. |
| P-C3 | **The full E2E suite runs nowhere.** 13 Playwright specs exist; CI runs `reports-print` and `layout-alignment-geometry`. | `grep "playwright test" .github` | Specs rot until someone repairs them (FLOW-29 needed three PRs: #151, #154, #156). |
| P-C4 | **The release branch is never tested as such.** `promote-to-release` merges with `-X theirs`, deletes conflicting files and commits `[skip ci]`. The release pre-flight then runs a reduced set. | `promote-to-release.yml` | `-X theirs` can silently drop a fix that exists only on `release` if its backport failed. |
| P-C5 | **Version handling is heavier than the team.** Two long-lived branches, odd/even minors, bump scripts, version-file reverts in backports, manual bumps inside docs PRs ("bump to 1.14.7"). | `scripts/bump_versions.js`, `fix-down.yml`, #158, #165 | For one maintainer with agents this adds a lot of moving parts that each fail in a new way. |
| P-C6 | **Generated bindings are not checked for drift.** `export_bindings_when_testing` regenerates `src/bindings/`, but no job fails when the result differs from the commit. | no `git diff --exit-code` after binding export | A Rust type change can ship with stale TypeScript types. |
| P-C7 | **Slow and manual checks are outside CI.** Mutation testing (Stryker, ~15 min dry run) never runs in CI. Codacy appeared on #166 with default markdownlint and Trivy rules and no config. | `stryker.config.js`, Codacy on #166/#169 | Mutation results are not tracked over time; Codacy adds red marks that the owner has to judge by hand on every PR. |
| P-C8 | **No dependency automation and no code owners.** No Dependabot or Renovate, no `CODEOWNERS`. | `.github/` | Dependency updates happen only when someone remembers; nothing asks for review on rule or workflow changes. |
| P-C9 | **Workflow text breaks the language rule.** Polish comments in `fix-down.yml`. | `fix-down.yml` | Minor, but it is a rule the project enforces everywhere else. |

### Recommendations (CI/CD)

1. **Require the gate.** Add a ruleset on `main`: pull request required, `PR Gate (Unified Check)` required, linear history kept, owner bypass allowed for emergencies. This one change makes every other check real and allows auto-merge. Do the same for `release`.
2. **One verification ladder, one reusable workflow.** Replace the three gate definitions with one `verify.yml` called with a level:
   - `pr`: what `pr-checks.yml` does today, plus a bindings drift check;
   - `main`: everything at `pr` level, plus the full Playwright suite and coverage reports;
   - `release`: everything at `main` level, plus the Tauri builds.

   A local `bun run verify` script mirrors the `pr` level and replaces the `;`-chained `check` and `test:quality`, whose exit codes hide failures.
3. **Run the full Playwright suite on every push to `main`** and nightly. Run it on PRs when `src/` or `tests/e2e/` changed.
4. **Simplify releases.** Two options for the owner:
   - (a) keep `release` but promote with a fast-forward or a normal merge that fails on conflict, and run the `release` verify level on the promoted commit;
   - (b) drop the `release` branch: tag a commit on `main`, keep the odd/even rule only as the version scheme, and branch from the tag only for a hotfix. Option (b) removes `fix-down.yml` and most of the bump scripts.

   Either way, version bumps leave docs PRs and happen in one place.
5. **Decide on Codacy.** Either configure it (markdownlint config matching `docs:validate`, Trivy limited to `bun.lock` and `Cargo.lock`) and make it a required check, or remove it. Half-on is the worst state.
6. **Scheduled jobs:** nightly mutation run on `src/common/engine` and `src/plugins/engine` with the score stored as an artifact; weekly `cargo audit` / `bun audit`; Dependabot or Renovate for both lockfiles.
7. **`CODEOWNERS`** for `.agents/`, `AGENTS.md`, `CLAUDE.md`, `.github/` and `docs/manifesto/`, so changes there always ask the owner.

## 3. Test organization

### How it works (tests)

| Tier | TypeScript | Rust | Shape |
| --- | --- | --- | --- |
| Unit | `tests/unit/` (286 files) | `src-tauri/tests/unit/` (119) | AAA, mocks only |
| Integration | `tests/integration/` (34) | `src-tauri/tests/integration/` (57) | BDT, in-memory or temp SQLite, mock IPC |
| Architecture | `tests/architecture/` (55: rules, rule unit tests, specs) | `src-tauri/tests/architecture/` (28) | rules over the source tree |
| E2E | `tests/e2e/` (Playwright, 13 specs, browser runtime, Page Objects) | `src-tauri/tests/e2e/` (11, CLI subprocess) | user journeys |
| Smoke | `tests/smoke/` (1 file, 3 tests) | `smoke_test.rs` | boots |
| Parity | `CrossRuntimeParity.test.ts`, `cli-parity-cases.json` run by Vitest and Cargo | | same behavior in both engines |
| Mutation | Stryker on `src/features`, `src/common/engine`, `src/plugins/engine` | — | test strength |
| Manual | `P<N>-90` card per phase, agent-run (new in #168) | | gate sentences on the real app |

Rust tests are compiled as a few test binaries (`unit_tests`, `integration_tests`, `architecture_tests`, `e2e_tests`, `smoke_test`) that include the tier directories as modules. Test data comes from builders in both languages.

### What works (tests)

- **Tiers mirrored across languages**, with fixed structures (AAA and BDT) and enforced naming. A reader knows where to look and what a test will look like.
- **Shared parity fixtures** executed by both runtimes. This is the right answer to "two engines must behave the same" and it scales by adding rows, not code.
- **Architecture rules have their own unit tests** (positive and negative cases). Rare and valuable.
- **Real-binary CLI tests** with exit codes and stdout purity, required by the rules.
- The new **agent-run manual verification card** covers what automation cannot reach.

### Problems in the organization (tests)

| # | Problem | Why it matters |
| --- | --- | --- |
| P-T1 | **The installed product has the least coverage.** The desktop app is Tauri GUI with real IPC into Rust. Playwright tests only the browser runtime; component and integration tests mock IPC; Rust tests call handlers directly. No test crosses the real IPC boundary with the real UI. | The bugs that only appear on desktop (IPC payload shape, command registration, window and tray behavior) are found by hand or by users. The generated bindings help with types, not with command names or registration. |
| P-T2 | **The pyramid is bottom-heavy in TypeScript.** 286 unit files to 34 integration files; many "unit" tests render composite components with mocked contexts. | Seams between hooks, routers and plugins are mostly covered by parity and E2E, and E2E barely runs (P-C3). |
| P-T3 | **A tier is defined by its directory, not by what the test does.** No rule checks that a unit test does no I/O, or that a test in `integration/` uses BDT markers (names are checked; markers and side effects are not). | Misplaced tests make the tiers meaningless over time and make "run only unit tests" unsafe. |
| P-T4 | **Slow feedback is accepted as normal.** The TS architecture suite rebuilt the graph per spec and timed out under load (ARCH-01); the full Vitest run needs `--maxWorkers=50%` next to Cargo; the mutation dry run takes about 15 minutes. | Agents skip suites that are slow; humans run them less. P23-01 fixes the architecture part. |
| P-T5 | **Parity covers only the listed cases.** Both parity mechanisms compare the engines on hand-written fixtures. | The two engines can differ on any input nobody thought of: time zones, DST edges, rounding. |
| P-T6 | **Coverage is a weak, partial signal.** Global threshold 40 % lines; `src/components/ui/` and all Rust are excluded from the enforced number (Rust coverage is collected by tarpaulin but not gated). | The number neither protects the core nor tells where tests are missing. Mutation score is the better signal and is not tracked (P-C7). |
| P-T7 | **E2E specs and manual checks overlap without a plan.** Some journeys exist as Playwright specs, some only in phase manual verification, some in both. | When a manual check finds a bug, nothing says whether a spec should now cover it. |

### Recommendations (tests)

1. **One automated desktop path.** A small suite on the real Tauri app (`tauri-driver` with WebDriver on Linux in CI): boot, create project and task, start/stop the timer, check the log in SQLite. Plus an IPC contract test: every `invoke` name used by `src/common/*/commands` is registered in Rust and accepts the payload shape from `src/bindings/`. This closes most of P-T1 without a large E2E investment.
2. **Grow integration tests at the router seam.** For each router domain (`timer`, `metrics`, `timeLogs`, `validation`) one BDT suite runs the real browser plugin behind the router with in-memory storage. Prefer these to new component unit tests with mocked contexts.
3. **Check tiers mechanically.** Extend `test-governance` to check AAA markers in `tests/unit/`, BDT markers in `tests/integration/`, and forbid I/O modules (`fs`, real `invoke`, `localStorage` without the mock) in unit tests. Same for the Rust tiers.
4. **Generated parity cases.** Keep the hand-written fixtures and add property-based cases (`fast-check` in TS, `proptest` in Rust) for range resolution, clamping and billing rounding, fed by one seed so both runtimes see the same inputs.
5. **Replace the coverage gate with targets that mean something:** per-area thresholds for `src/common/engine` and `src/plugins/engine`, Rust coverage reported per module, and the nightly mutation score as the trend to watch.
6. **Close the loop between manual and automated checks.** Every failure found by a `P<N>-90` card names the test that will cover it from then on (a new spec, an integration test, or "manual only, because …"). The card template gets that column.
7. **A test budget.** State one number per tier (for example unit under 60 s, architecture under 30 s, integration under 120 s on CI) and treat a breach as a defect, as `testing_standards.md` §9 already does for single tests.

## Proposed work

| Proposal | Area | Card or phase |
| --- | --- | --- |
| Codacy configured, then required | CI/CD | P23-04 |
| Ruleset on `main`: pull request, `PR Gate` and Codacy required | CI/CD | P23-05 |
| Bindings drift check; local `bun run verify` | CI/CD | P23-06 |
| One reusable `verify.yml` with `pr` / `main` / `release` levels; full Playwright suite on `main` and nightly | CI/CD, Tests | P23-07 |
| Releases tagged from `main` (option b) | CI/CD | P23-08 |
| IPC contract test on every PR | Tests | P23-09 |
| Desktop smoke with `tauri-driver` on Linux, on demand | Tests | P23-10 |
| One document for every number, linked everywhere else | Rules | P23-03 |
| `docs:validate` over the contract, `enforced:` markers, phase file shape, no stray numbers | Rules | P23-11 |
| One home per fact, two-layer rules, `CLAUDE.md` as linker | Rules | P23-12 |
| Manifesto for people, generated facts, "Verified" line | Rules | P23-13 |
| Slim roadmap | Rules | P23-14 |
| Tier checks in `test-governance` | Tests | Phase 34, Group D (not carded yet) |
| Property-based parity for ranges and billing | Tests | Phase 26 (not carded yet) |
| Dependabot or Renovate, nightly mutation and audit jobs | CI/CD | Phase 24 (not carded yet) |

`CODEOWNERS` is dropped: with one maintainer and a required PR, it adds a review request to every PR and protects nothing more.

## Owner decisions

Answered on 2026-12-17:

1. The PR gate is required on `main`, with an owner bypass for emergencies (P23-05).
2. Releases are tagged from `main`; the `release` branch and its promotion and backport workflows are retired (P23-08).
3. Codacy is configured for the repository and then required (P23-04, P23-05).
4. The desktop smoke runs in CI on Linux, but only on demand, because a desktop build on every change takes too long (P23-10).
5. Every number the project holds itself to is stated in one document and linked from everywhere else (P23-03).
