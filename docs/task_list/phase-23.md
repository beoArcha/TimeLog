# Phase 23 — Correct Data & Safety

Program: Stabilization & Flow (Phases 23–28), see [`MASTERMAP.md`](../manifesto/MASTERMAP.md).
Index and rules: [`README.md`](README.md).

**Goal:** Reports and timers show correct numbers in both runtimes, time logs obey the same rules however they are
created, nothing is deleted or exposed by accident, and keyboard use never stops a timer or lands on a hidden view.
The delivery pipeline and the documentation contract guarantee what the rules promise.

**Gate (checked by P23-90):** The e2e and Vitest suites pass locally and in CI without raised timeouts. For one seeded
dataset, every report period and scope (one project, several, all; with and without a tag filter) gives the same totals
in the cards, charts, billing, log list, `oxy report` and `oxy today`, in both engines; `oxy log add` and the GUI reject
the same overlapping entry; a keyboard-only run of the Tasks flow never stops the timer by accident;
`oxy config ls --json` and the in-app terminal history contain no token; the hands-on CLI session replays without
LOG-01..LOG-04, TIM-01, TIM-02, SUB-01 and SUB-05. `main` accepts changes only through a pull request whose PR Gate
and Codacy checks are green; PR, `main` and release run one verification ladder; a release is a tag on `main`; the
desktop smoke passes on demand; every number the project holds itself to is stated once, in `LIMITS.md`.

**Sources:** [CLI review 2026-11](../reviews/cli-review-2026-11/README.md) (`CLIX-xx`, findings with evidence and the
regression test to add) and [UI/UX flow audit 2026-11](../reviews/ui-ux-flow-audit-2026-11/README.md) (`FLOW-xx`).
Every card ships the regression test named in its findings and updates the `CLI.md` lines it changes. Groups H and I
come from the [process review 2026-12](../reviews/process-review-2026-12/README.md) and the rules plan.

Groups are letters for related cards, not an order. The order is in the [dependency schema](#dependency-schema) at the
end of this file.

## Group A — Test baseline

### FLOW-29 — Stale layout spec; browser e2e specs follow the runtime

- **Group:** A — Test baseline
- **Owner:** Small
- **Size:** S
- **Scope:** `main-layout.spec.ts` expected the `db` tab the browser runtime hides. Specs follow the browser runtime's
  capabilities (no DB explorer, no Compact layout); the CLI drawer, task management and layout geometry specs were
  repaired.
- **Acceptance:** the full Playwright suite passes locally.
- **Closes:** [FLOW-29](../reviews/ui-ux-flow-audit-2026-11/README.md#follow-ups-found-during-flow-05-review)
- **Done:** #151, #154, #156

### CLIX-50 — Local Vitest passes under parallel cargo load

- **Group:** A — Test baseline
- **Owner:** Small
- **Size:** S
- **Scope:** the full Vitest run passes next to a cargo build without raised timeouts.
- **Acceptance:** `bun run test -- --maxWorkers=50%` passes while `cargo build` runs.
- **Closes:** [ARC-11](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-11-p3-local-full-vitest-run-times-out-under-parallel-cargo-load)
- **Done:** #150, #152

### P23-01 — Architecture suite builds the graph once

- **Group:** A — Test baseline
- **Owner:** Small
- **Size:** S–M
- **Depends on:** —
- **Files:** `tests/architecture/specs/*.arch.test.ts`, `tests/architecture/core/dependency-graph.ts`,
  `tests/architecture/core/source-cache.ts`, `vite.config.ts` (only if a `globalSetup` is used)
- **Shared files:** `vite.config.ts`
- **Scope:** the 16 spec files each rebuild the dependency graph of `src/` in their own `beforeAll`, in parallel
  workers, and hit the 10 s hook timeout under ordinary load. Build the graph once per run (one spec entry that runs
  every rule on one graph, or a `globalSetup` that caches the parsed graph for the specs). The timeout is not raised.
- **Acceptance:** `bun x vitest run tests/architecture` passes ten times in a row, and three times with
  `cargo build` running next to it; the time of the run is recorded in the PR.
- **Closes:** [ARCH-01](../reviews/architecture-tests-2026-12/README.md#arch-01-p1-the-typescript-suite-is-flaky-every-spec-rebuilds-the-whole-graph)
- **Done:** #171

### P23-02 — LOC limits enforced by an architecture test, with per-file downgrades

- **Group:** A — Test baseline
- **Owner:** Medium
- **Size:** M
- **Depends on:** P23-03
- **Files:** `tests/architecture/rules/loc-limits.rule.ts` (new), `tests/architecture/unit/loc-limits.test.ts` (new),
  `tests/architecture/specs/loc-limits.arch.test.ts` (new), `tests/architecture/loc-policy.json` (new),
  `.agents/rules/code_quality_standards.md` §1
- **Shared files:** `tests/architecture/specs/` (P23-01 reshapes how specs load the codebase)
- **Scope:** `code_quality_standards.md` documents LOC limits as enforced, but no rule exists. Owner decision of
  2026-12-17 sets the limits; the test makes them real without failing the files that are over today.
  - **Limits.** The warning and error limits for source files and for test files (`tests/**`, `src-tauri/tests/**`,
    `*.test.ts(x)`, `*.spec.ts`) are read from the file length rows of `docs/manifesto/LIMITS.md` (P23-03). One
    counting rule for every file type, documented in the same rows: physical lines.
  - **Scope of the scan.** `.ts`, `.tsx`, `.js`, `.rs` under `src/`, `src-tauri/src/`, `scripts/`, `tests/`,
    `src-tauri/tests/`. Exempt: data and asset files (`json`, `toml`, `yaml`, `svg`, `md`, lockfiles), generated
    code (`src/bindings/`), `node_modules/`, build output and tool directories (`testing_standards.md` §10). The TS
    suite scans the Rust files too, so the numbers live in one place.
  - **Policy file.** `tests/architecture/loc-policy.json` holds the exempt patterns and a `downgrades` list, never
    the limits themselves. Each downgrade names one file (no globs, no directories), the LOC measured when it was
    added, a reason and the card that will decompose it.
  - **Downgrade = error becomes a warning for that file only.** The file still shows in the warning output. It may
    not grow: a downgraded file above its recorded LOC fails again (a ratchet). A downgrade for a file that is back
    under the error limit, or no longer exists, fails as stale, so the list shrinks as files are split.
  - **Today's files.** Every file over its error limit at merge time gets a downgrade with a reason. At the time of
    writing, with the limits of P23-03: 4 source files (`DataTableViewer.tsx`, `ProjectFormFields.tsx`, `timeFormat.ts`,
    `ReportLogEditModal.tsx`) and 3 test files (`jsx-walker.test.ts`, `ReportLogEditModal.test.tsx`,
    `StackedBarActivityChart.test.tsx`); re-measure at implementation. Their decomposition is not part of this card.
  - **Rule text.** Rewrite `code_quality_standards.md` §1 to describe the exemptions and the downgrade mechanism and
    link to `LIMITS.md` for the values (U-08 of the rules plan).
- **Acceptance:** the suite passes on `main` with the downgrades in place; rule unit tests cover a file under the
  warning limit, a warning, an error, a downgraded file within its recorded LOC, a downgraded file that grew, a
  stale downgrade and an exempt extension; the failure message names the path, the measured LOC and the limit; the
  warning list is printed on every run.
- **Closes:** the LOC row of [ARCH-05](../reviews/architecture-tests-2026-12/README.md#arch-05-p2-documented-as-enforced-not-enforced)
- **Done:** #171

## Group B — Report data correctness

### FLOW-05 — Report multi-project scope and sidebar multi-select

- **Group:** B — Report data correctness
- **Owner:** Medium
- **Size:** M + M
- **Scope:** part 1: the report keeps its own multi-project scope (empty means all); chips and donut slices toggle
  projects, "All" resets, the Engine filters every card, chart and log list. Part 2: while Reports is active the
  sidebar toggles the same scope; in Tasks it keeps selecting the working project.
- **Closes:** [B-04](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-04-p1-interaction-cost--consistency-project-scope-is-single-select-and-all-does-nothing-known-defect-observable-behaviour)
- **Done:** #142, #164

### FLOW-01 — Report periods in the user's timezone

- **Group:** B — Report data correctness
- **Owner:** Medium
- **Size:** M
- **Scope:** report periods come from the Engine's timezone-aware period resolution; "All" gets a real day count; the
  `last30Days` count is corrected; `last30Days` and `year` presets in both engines.
- **Closes:** [B-13](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-13-p0-data-correctness-period-boundaries-are-computed-in-utc-a-log-made-just-after-local-midnight-is-reported-under-yesterday), [B-01](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-01-p1-data-correctness-daily-average-equals-period-total-for-the-all-period)
- **Done:** #162, #163

### FLOW-31 — Empty scope in billing

- **Group:** B — Report data correctness
- **Owner:** Small
- **Size:** S
- **Depends on:** FLOW-05
- **Scope:** `ReportBillingCard` is presentational and billing has one fetch path, so an empty project list means the
  same as in the statistics.
- **Closes:** [FLOW-31](../reviews/ui-ux-flow-audit-2026-11/README.md#follow-ups-found-during-flow-05-review)
- **Done:** #160

### FLOW-30 — One project attribution rule in both engines

- **Group:** B — Report data correctness
- **Owner:** Medium
- **Size:** M
- **Scope:** the task's project wins, the entry's own project is the fallback; documented in `ENGINEERING.md`, pinned
  by `range-metrics-parity-vectors.json`.
- **Closes:** [FLOW-30](../reviews/ui-ux-flow-audit-2026-11/README.md#follow-ups-found-during-flow-05-review)
- **Done:** #161

## Group C — Time log integrity

### CLIX-01 — `log add` through the Engine with the `log edit` rules

- **Group:** C — Time log integrity
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Needs decision:** —
- **Files:** `src-tauri/src/engine/timer.rs`, `src-tauri/src/engine/validation.rs`,
  `src-tauri/src/cli/handlers/log_handler/add.rs`, `src/plugins/engine/services/BrowserTimeLogsEngine.ts`,
  `src/features/cli/sandbox/router/handlers/sandboxLogHandlers.ts`,
  `src-tauri/tests/integration/cli/entities/log_test.rs`, `docs/manifesto/CLI.md` (§7.4, §11)
- **Shared files:** `tests/shared/fixtures/cli-parity-cases.json`, `src-tauri/src/engine/timer.rs`, `add.rs`
- **Scope:** an Engine entry point for a manual entry (`Engine::add_log`) applies `validate_time_log` (end before
  start, start in the future, overlap) and rejects zero-length windows; `log add` uses it instead of
  `insert_full`; the browser engine mirrors it. Overlap is `DOM_BUSINESS_VIOLATION`, exit 1, naming the colliding log.
- **Acceptance:** the three BDT cases of LOG-01 (overlap, `0m`, future end) pass on the real binary; a parity fixture
  row proves the same rejection in the sandbox; `CLI.md` §11 no longer lists the defect.
- **Closes:** [LOG-01](../reviews/cli-review-2026-11/findings-time-logs.md#log-01-p0-log-add-skips-every-validation-that-log-edit-applies)

### CLIX-02 — Unambiguous `log add` arguments

- **Group:** C — Time log integrity
- **Owner:** Small
- **Size:** S
- **Depends on:** CLIX-01 (same handler, rewritten there)
- **Files:** `src-tauri/src/cli/handlers/log_handler/add.rs`, `src-tauri/src/cli/parser/` (the `log add` arguments),
  `src-tauri/tests/integration/cli/entities/log_test.rs`, `docs/manifesto/CLI.md` (§7.4)
- **Scope:** a duration next to `--from`/`--to` is a syntax conflict (exit 2); an unparsable duration is an error
  instead of becoming the note; the note comes only from the note positional or `--note`.
- **Acceptance:** one test per rule on the real binary, exit code and error code asserted.
- **Closes:** [LOG-02](../reviews/cli-review-2026-11/findings-time-logs.md#log-02-p1-duration-argument-silently-dropped-or-turned-into-the-note)

### CLIX-03 — `log edit --duration` arithmetic

- **Group:** C — Time log integrity
- **Owner:** Small
- **Size:** S
- **Depends on:** —
- **Files:** `src-tauri/src/cli/handlers/log_handler/edit.rs`,
  `src-tauri/tests/integration/cli/entities/log_edit_test.rs`, `docs/manifesto/CLI.md` (§7.4)
- **Scope:** `--duration` applies to the `--end` or `--start` given in the same call; `--start`, `--end` and
  `--duration` together are rejected.
- **Acceptance:** the LOG-03 cases pass in `log_edit_test.rs`.
- **Closes:** [LOG-03](../reviews/cli-review-2026-11/findings-time-logs.md#log-03-p1-log-edit---duration-ignores---end-and---start-given-in-the-same-call)

### CLIX-04 — Local time inputs for `log add` / `log edit`

- **Group:** C — Time log integrity
- **Owner:** Medium
- **Size:** M
- **Depends on:** CLIX-02, CLIX-03 (it changes the parsing both of them settle)
- **Files:** `src-tauri/src/cli/shared/utils.rs`, `src-tauri/src/cli/handlers/mod.rs`,
  `src-tauri/src/cli/handlers/log_handler/add.rs`, `src-tauri/src/cli/handlers/log_handler/edit.rs`,
  `src-tauri/src/engine/range.rs` (helpers only), the two log test files, `docs/manifesto/CLI.md` (§6, §7.4)
- **Scope:** naive timestamps resolve in the user's zone (`--tz`, then the setting, then the system), like `log ls`
  and `report`; the confirmation names the zone.
- **Acceptance:** a test with `--tz Europe/Warsaw` and a naive `09:00` stores `08:00Z` in winter and `07:00Z` in
  summer; the confirmation line contains the zone.
- **Closes:** [LOG-04](../reviews/cli-review-2026-11/findings-time-logs.md#log-04-p1-naive-timestamps-are-read-as-utc-and---tz-does-not-apply-to-log-add--log-edit)

### CLIX-05 — `--exact` keeps the prompts

- **Group:** C — Time log integrity
- **Owner:** Small
- **Size:** S
- **Depends on:** —
- **Decision:** OD-1, answered 2026-12-17: outside a TTY `log rm` requires `--yes`/`-y` or machine mode; without
  them it fails with exit 2 and deletes nothing
- **Files:** `src-tauri/src/cli/resolver/prompter.rs`, `src-tauri/src/cli/handlers/mod.rs`,
  `src-tauri/src/cli/handlers/log_handler/mod.rs`, `src-tauri/src/cli/handlers/log_handler/remove.rs`,
  `src-tauri/src/cli/handlers/flow_handler/start.rs`, `src-tauri/tests/unit/cli/prompter_test.rs`
- **Scope:** `--exact` changes resolution only; the `log rm` confirmation and the `start` prompt depend on the TTY and
  machine mode alone (`TerminalPrompter::new(is_machine)`). Per OD-1, a non-TTY `log rm` without `--yes`/`-y` and
  without machine mode is a syntax error (exit 2) instead of a silent delete.
- **Acceptance:** prompter unit tests for TTY × machine × `--exact`; a subprocess test that piped `oxy log rm <id>`
  exits 2 and the row still exists; `CLI.md` §5.3 and §7.4 state the rule.
- **Closes:** [LOG-06](../reviews/cli-review-2026-11/findings-time-logs.md#log-06-p1---exact-disables-the-log-rm-confirmation-and-the-start-prompt)

## Group D — Timer & lifecycle rules

### CLIX-08 — Timer rules: archived tasks, `switch`

- **Group:** D — Timer & lifecycle rules
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Decision:** OD-2, answered 2026-12-17: an archived task can never be started or switched to
- **Files:** `src-tauri/src/engine/timer.rs`, `src-tauri/src/repositories/business/time_logs.rs`,
  `src-tauri/src/cli/resolver/entity_resolver.rs`, `src/plugins/engine/services/BrowserTimerEngine.ts`,
  `src-tauri/tests/integration/cli/flow/lifecycle_test.rs`, `src-tauri/tests/integration/cli/flow/shortcuts_test.rs`
- **Shared files:** `tests/shared/fixtures/cli-parity-cases.json`, `src-tauri/src/engine/timer.rs`,
  `BrowserTimerEngine.ts`
- **Scope:** `start` and `switch` refuse an archived task like a completed one, and the error names the way back
  (restore from the archive, Phase 25); `switch` closes logs by the same rule as `start`; switching to the running
  task reports `alreadyRunning`. Both engines.
- **Acceptance:** lifecycle and shortcut tests on the real binary; parity rows for the archived start and the
  same-task switch; `CrossRuntimeParity.test.ts` passes.
- **Closes:** [TIM-01](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-01-p1-an-archived-task-can-be-started-or-switched-to), [TIM-03](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-03-p2-switch-closes-every-active-log-and-reopens-an-already-running-task)

### CLIX-09 — Completing or archiving stops the timer

- **Group:** D — Timer & lifecycle rules
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `src-tauri/src/engine/timer.rs`, `src-tauri/src/cli/handlers/task_handler/update.rs`,
  `src-tauri/src/cli/handlers/project_handler.rs`, `src-tauri/src/repositories/business/constants.rs`,
  `src/plugins/engine/services/BrowserTimerEngine.ts`, `src-tauri/tests/integration/cli/flow/lifecycle_test.rs`
- **Shared files:** `tests/shared/fixtures/cli-parity-cases.json`, `src-tauri/src/engine/timer.rs`,
  `BrowserTimerEngine.ts`
- **Scope:** `task done`, `task archive` and `project archive` close their running logs in the same transaction and
  say so, in both engines. Per OD-2, archiving also closes the task (an archived task is never open). Restoring
  from the archive is not part of this card (Phase 25, see "Decisions that reach later phases").
- **Acceptance:** for each of the three commands a test asserts no active log afterwards and the message; a parity
  row for `task done` on a running task.
- **Closes:** [TIM-02](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-02-p1-task-done-task-archive-and-project-archive-leave-a-running-timer-open)

## Group E — Billing correctness

### CLIX-10 — Billing rounding coverage and default-rate errors

- **Group:** E — Billing correctness
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `src/common/engine/billing/utils.ts`, `src/common/engine/billing/defaultRate.ts`,
  `src/plugins/engine/services/BrowserBillingEngine.ts`, `src-tauri/src/engine/billing.rs`,
  `src-tauri/src/engine/reports/mod.rs`, billing unit tests in both runtimes
- **Shared files:** `src-tauri/src/engine/billing.rs`, `BrowserBillingEngine.ts`
- **Scope:** boundary assertions for banker's rounding until mutation testing reports no survivors; a malformed or
  unreadable default rate is an error instead of silent "unconfigured" time, in both engines.
- **Acceptance:** `bun run test:mutation` on the billing utilities reports no surviving mutants; a test per engine for
  a malformed stored rate.
- **Closes:** [ARC-09](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-09-p2-26-surviving-stryker-mutants-in-bankers-rounding), [RPT-15](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-15-p2-a-malformed-stored-default-rate-silently-turns-billable-time-into-unconfigured-the-settings-read-error-is-swallowed), [ARC-08](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-08-p2-browser-follow-ups-clampingts-location-and-getdefaultratecents-swallowing-errors) (billing part)

### CLIX-11 — Rate without currency

- **Group:** E — Billing correctness
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Decision:** OD-3, answered 2026-12-17: there is always a default currency, so a rate never resolves without one;
  legacy data without a currency is not handled (the compatibility break planned around Phase 27 cleans it up)
- **Files:** `src-tauri/src/engine/billing.rs`, `src-tauri/src/engine/reports/billing.rs`,
  `src/common/engine/billing/resolution.ts`, `src/common/engine/reports/` (billing part),
  `tests/fixtures/report-parity-vectors.json`
- **Shared files:** `src-tauri/src/engine/billing.rs`, `tests/fixtures/report-parity-vectors.json`
- **Scope:** the default currency is a required setting with a built-in default, so currency resolution (task →
  project → default) always returns one; the "rate without currency" branch is removed in both engines instead of
  being given a policy; no zero-amount currency buckets. No migration or fallback for old rows.
- **Acceptance:** parity vectors: a rate with no task or project currency bills in the default currency; a currency
  holding only unconfigured time has no bucket; no format prints an amount without a currency.
- **Closes:** [RPT-05](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-05-p1-an-amount-is-printed-without-a-currency-when-a-rate-resolves-but-no-currency-does), [RPT-06](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-06-p2-a-currency-bucket-with-amount-0-appears-for-currencies-that-hold-only-unconfigured-time)

## Group F — Secrets & destructive operations

### CLIX-06 — Secrets never printed

- **Group:** F — Secrets & destructive operations
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `src-tauri/src/cli/handlers/config_handler.rs`, `src-tauri/src/cli/handlers/sink_handler.rs`,
  `src-tauri/src/cli/parser/tier3_subsystems.rs`, `src/features/cli/context/CliSessionProvider.tsx`,
  `src/features/cli/utils/cliEngine.ts`, tests for both, `docs/manifesto/CLI.md` (§7.6, §7.7, §9, §11)
- **Scope:** `config ls`/`config get` mask secret keys unless `--reveal`; the webhook token can come from stdin or the
  environment; the in-app terminal redacts it from the echo and the history.
- **Acceptance:** `oxy config ls --json` on a database with `api_token` contains no token; an in-app terminal test
  finds no token in history after `sink set webhook --token …`.
- **Closes:** [SUB-01](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-01-p0-config-ls-and-config-get-print-the-external-api-token-in-clear-text), [SUB-02](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-02-p1-webhook-token-travels-as-a-plain-argument-is-stored-in-clear-text-and-is-echoed-into-the-in-app-terminal-history)

### CLIX-07 — Guarded `db restore`

- **Group:** F — Secrets & destructive operations
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `src-tauri/src/cli/handlers/db_handler.rs`, `src-tauri/src/persistence/core.rs`, db integration tests,
  `docs/manifesto/CLI.md` (§7.10)
- **Shared files:** `src-tauri/src/cli/resolver/prompter.rs` (used, not changed; coordinate with CLIX-05)
- **Scope:** a confirmation like `log rm` (TTY, `--yes`, machine mode), an automatic pre-restore backup and an
  `integrity_check` of the source before anything is overwritten.
- **Acceptance:** subprocess tests: a corrupt source fails without touching the live database; a successful restore
  leaves a pre-restore backup file.
- **Closes:** [SUB-05](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-05-p1-db-restore-overwrites-the-live-database-without-confirmation-or-a-pre-restore-backup)

## Group G — Unblocked keyboard input

### FLOW-02 — No accidental timer toggle; focus returns to the trigger

- **Group:** G — Unblocked keyboard input
- **Owner:** Small
- **Size:** S–M
- **Depends on:** —
- **Needs decision:** D3, answered: Ctrl+Space only
- **Files:** `src/common/hooks/useGlobalShortcuts.ts`, `tests/unit/hooks/use-global-shortcuts.test.ts`, the inline
  editors in `src/features/tasks/components/TaskItem/`, `src/components/ConfirmDialog.tsx`, the Settings reset dialog
- **Shared files:** `src/common/hooks/useGlobalShortcuts.ts`
- **Scope:** only Ctrl+Space toggles the timer; inline editors and confirm dialogs return focus to their trigger on
  commit, cancel and Escape.
- **Acceptance:** a hook test that bare Space does nothing; component tests for focus return after rename, subtask
  add, delete-task confirm and Settings reset.
- **Closes:** [A-21](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-21--p1-data-affecting--interaction-cost--a11y--rename-and-subtask-add-drops-focus-to-body-and-the-global-space-shortcut-then-stops-the-running-timer), [A-32](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-32--p2--a11y--interaction-cost--focus-return-is-inconsistent-billing-and-logs-dialogs-return-focus-to-the-trigger-the-delete-task-confirm-does-not), [C-11](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-11--p2--a11y--reset-dialog-focus-is-not-returned-to-the-trigger-after-escape--prior-expbout)

### FLOW-04 — Alt+digit follows the visible tabs

- **Group:** G — Unblocked keyboard input
- **Owner:** Small
- **Size:** S
- **Depends on:** —
- **Files:** `src/common/hooks/useGlobalShortcuts.ts`, `src/layouts/hooks/useLayoutManagerOrchestrator.ts`,
  `tests/unit/hooks/use-global-shortcuts.test.ts`
- **Shared files:** `src/common/hooks/useGlobalShortcuts.ts`
- **Scope:** Alt+1…9 map to the tab list the runtime shows (from `PlatformCapabilities`), never to a hidden tab.
- **Acceptance:** a test per runtime capability set that Alt+3 selects the third visible tab.
- **Closes:** [C-01](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-01--p1--interaction--dead-end--alt3-lands-on-a-hidden-tab-blank-content-no-tab-selected--prior-expa2out-a-alt3-hidden-db)

### FLOW-03 — Keyboard-operable sidebar

- **Group:** G — Unblocked keyboard input
- **Owner:** Medium
- **Size:** M
- **Depends on:** — (FLOW-05 part 2, which changed the same rows, is done)
- **Files:** `src/layouts/parts/Sidebar.tsx`, `src/layouts/parts/sidebar/SidebarProjectItem.tsx`,
  `src/layouts/parts/sidebar/SidebarHeader.tsx`, their tests, sidebar CSS in `src/styles/`
- **Scope:** project rows are focusable and selectable by keyboard; Tab no longer stops on invisible controls; the
  action cluster stops taking row width; the edit button has a name.
- **Acceptance:** an integration test that selects a project with Tab and Enter; the sidebar has at most one Tab stop
  per row plus its visible actions.
- **Closes:** [A-19](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-19--p0-a11y-blocks-keyboard-only--a11y--interaction-cost--projects-cannot-be-selected-with-the-keyboard-sidebar-tab-order-is-28-invisible-stops), [A-01](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-01--p1--visual--data-correctness--sidebar-project-rows-show-a-1-character-description-line--c-cr), [A-34](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-34--p2--sense-of-solution--project-row-shows-hover-only-editarchivereorder-controls-and-double-click-to-rename-and-a-separate-edit-dialog-three-ways-to-edit-one-name-none-discoverable-without-hover), [B-16](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-16-p1-a11y--interaction-cost-keyboard-40-tab-stops-from-the-tab-bar-before-the-reports-first-button-donut-slices-are-not-keyboard-reachable)

## Group H — Delivery pipeline

Owner decisions of 2026-12-17 from the [process review](../reviews/process-review-2026-12/README.md): the PR gate is
required on `main`, releases are tagged from `main`, Codacy is configured and required, and the desktop smoke runs in
CI on Linux on demand only.

### P23-04 — Codacy configured for this repository

- **Group:** H — Delivery pipeline
- **Owner:** Small
- **Size:** S
- **Depends on:** —
- **Files:** `.codacy.yml` (new), `.markdownlint.jsonc` (new), `package.json` (`docs:lint` script),
  `.github/workflows/pr-checks.yml` (docs job)
- **Scope:** Codacy started reporting on #166 with default rules. Configure it to check what the project means:
  - markdownlint with a config that matches the house style (table separators, blank lines, no line-length rule
    for prose), the same config run locally by `bun run docs:lint` and in the Documentation Gate;
  - Trivy on the dependency manifests (`bun.lock`, `src-tauri/Cargo.lock`, `package.json`, `Cargo.toml`) and the
    workflows; Codacy cannot narrow it to the lockfiles alone (review finding, 2026-12-17);
  - exclude generated and vendored paths (`src/bindings/`, `graphify-out/`, build output, tool directories).
- **Acceptance:** Codacy reports 0 issues on `main`; a planted markdownlint error fails both `docs:lint` and Codacy;
  the excluded paths never show up in Codacy.
- **Done:** #172

### P23-05 — `main` accepts changes only through a green PR

- **Group:** H — Delivery pipeline
- **Owner:** User (Small prepares the ruleset)
- **Size:** S
- **Depends on:** P23-04
- **Files:** `.github/rulesets/main.json` (new, the exported ruleset), `.agents/rules/development_workflow_standards.md`
  §2.7, `README.md` (contributing section)
- **Scope:** `main` protection requires linear history only, so `PR Gate (Unified Check)` is advisory and direct
  pushes skip every check (`e536fcb3`). Add a repository ruleset on `main`: pull request required, `PR Gate (Unified
  Check)` and `Codacy Static Code Analysis` required, linear history, no force push or deletion, owner bypass for
  emergencies. The ruleset is kept as JSON in the repository and applied with `gh api`. With required checks in
  place, auto-merge becomes usable; the workflow rule says how agents use it.
- **Acceptance:** a direct push to `main` is rejected; a PR with a failing gate cannot be merged or auto-merged; an
  auto-merge set on a PR merges after the gate turns green; the applied ruleset matches the committed JSON.
- **Done:** #173 (ruleset applied 2026-12-17 as id 29847935; direct push rejected with GH013, failing gate blocked in #175)

### P23-06 — Bindings drift check and one local `verify` command

- **Group:** H — Delivery pipeline
- **Owner:** Small
- **Size:** S
- **Depends on:** —
- **Files:** `.github/workflows/pr-checks.yml` (Rust job), `package.json`, `AGENTS.md` (Commands), `README.md`
- **Scope:** `export_bindings_when_testing` regenerates `src/bindings/` but nothing fails when the result differs
  from the commit. The Rust gate runs it and fails on `git diff --exit-code src/bindings/`. Locally, `bun run check`
  and `bun run test:quality` chain steps with `;` and hide failures: replace them with `bun run verify`, which runs
  the same steps as the PR gate and stops at the first failure.
- **Acceptance:** a Rust type change without regenerated bindings fails the PR gate; `bun run verify` exits non-zero
  when any step fails; `check` and `test:quality` are gone from `package.json`, `AGENTS.md` and the rules.
- **Done:** #172

### P23-07 — One verification ladder for PR, `main` and release

- **Group:** H — Delivery pipeline
- **Owner:** Medium
- **Size:** M
- **Depends on:** P23-06
- **Files:** `.github/workflows/verify.yml` (new, reusable), `pr-checks.yml`, `test.yml`, `verify-release.yml`
  (replaced), `.github/actions/*`
- **Scope:** today PR, push to `main` and the release pre-flight each define "green" differently: `main` never runs
  the architecture suites or smoke, the release pre-flight skips lint and Vitest, and the full Playwright suite runs
  nowhere. One reusable `verify.yml` takes a level:
  - `pr`: what `pr-checks.yml` does today, path filters included;
  - `main`: `pr` without path filters, plus the full Playwright suite and the coverage reports; also nightly;
  - `release`: `main` plus the Tauri builds.

  The job names the ruleset requires (P23-05) stay the same.
- **Acceptance:** each level is a superset of the one below, checked by reading one file; a push to `main` runs both
  architecture suites, smoke and every Playwright spec; the nightly run reports in the Actions summary.
- **Done:** #173

### P23-08 — Releases tagged from `main`

- **Group:** H — Delivery pipeline
- **Owner:** Medium
- **Size:** M
- **Depends on:** P23-07
- **Files:** `.github/workflows/release.yml`, `promote-to-release.yml` and `fix-down.yml` (removed),
  `scripts/bump_versions.js`, `.agents/rules/project_metadata_standards.md`, `README.md`, `docs/manifesto/MASTERMAP.md`
  (release notes), `CHANGELOG.md`
- **Scope:** the two-branch model (even/odd minors, `-X theirs` promotion, cherry-pick backports, version bumps in
  docs PRs) is replaced by tags on `main`. A release is a workflow run on `main` that sets the version once,
  runs the `release` level of P23-07 on that commit, tags `app-v<version>`, publishes the GitHub release and deploys
  Pages. A hotfix branches from the tag only when needed. The even/odd minor rule existed to tell the two branches
  apart and is retired. Version bumps leave docs and feature PRs.
- **Acceptance:** a dry run on a fork or with a pre-release tag builds, tags and publishes; no workflow references the
  `release` branch; `project_metadata_standards.md` describes one versioning rule; the next real release uses it.
- **Done:** #173

### P23-09 — IPC contract test

- **Group:** H — Delivery pipeline
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `tests/architecture/rules/ipc-contract.rule.ts` (new) and its unit test and spec, or the Rust
  counterpart under `src-tauri/tests/architecture/`
- **Scope:** the desktop app talks to Rust over IPC, and no test crosses that boundary for real. A static contract
  test closes the cheapest part of the gap on every PR: every `invoke('<name>', …)` in `src/` names a command that is
  registered in the Tauri builder, and every registered command is used or listed as intentionally unused; argument
  and result types come from `src/bindings/`.
- **Acceptance:** renaming a Rust command without the TypeScript side fails the suite; the rule has positive and
  negative unit tests.
- **Done:** #172

### P23-10 — Desktop smoke on Linux, on demand

- **Group:** H — Delivery pipeline
- **Owner:** Medium
- **Size:** M–L
- **Depends on:** —
- **Files:** `.github/workflows/desktop-smoke.yml` (new), `tests/desktop/` (new), `package.json`
  (`test:desktop`), `.agents/rules/testing_standards.md` §1 (new tier row)
- **Scope:** a short suite on the real Tauri app with `tauri-driver` and WebDriver on Linux: start the app on a
  temporary database, create a project and a task, start and stop the timer, check the log in SQLite. It runs only
  on demand (`workflow_dispatch` and a `desktop-smoke` PR label), because a desktop build per push is too slow. The
  phase verification card runs it once for its evidence.
- **Acceptance:** the workflow passes on `main` when started by hand; adding the label to a PR runs it on that PR;
  `bun run test:desktop` runs the same suite locally on Linux.
- **Done:** #172

## Group I — Documentation contract

### P23-03 — One document for every number

- **Group:** I — Documentation contract
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `docs/manifesto/LIMITS.md` (new), `tests/shared/limits.ts` and a Rust reader (new), `vite.config.ts`
  (coverage and timeout values), `AGENTS.md`, `.agents/rules/*`, `docs/task_list/README.md`, the architecture rules
  that use a limit (`max-nested-ifs` in both suites)
- **Scope:** owner decision of 2026-12-17: every number the project holds itself to lives in one document, and every
  other place links to it. Today the numbers are typed into several files and disagree (file length 200/400 in
  `code_quality_standards.md`, "~300" in `development_workflow_standards.md`; PR size in `AGENTS.md` and twice in
  `multi_agent_workflow_standards.md`; test timeouts in `testing_standards.md`; card sizes in this task list;
  coverage thresholds only in `vite.config.ts`).
  - `LIMITS.md` is one table: key, value, unit, what it applies to, why, and what enforces it. Tests and configs
    read the values from that table, so the document cannot drift from the checks.
  - The values in force at merge: the file length limits decided on 2026-12-17 (source files warning above 400 lines
    and error above 600, test files 600 and 900), nested `if` depth, PR size target and ceiling, the size of the always-loaded rules core, test timeouts and the
    test budget, coverage thresholds, card sizes. This card is the only other place that states the new file length
    values, until `LIMITS.md` exists.
  - Every other document replaces the number with a link to its row (`[file length](…/LIMITS.md#file-length)`).
    Dated records (`docs/reviews/`, `CHANGELOG.md`) keep the numbers they recorded.
- **Acceptance:** `LIMITS.md` exists and every listed consumer reads from it or links to it; changing one value in
  `LIMITS.md` changes the behavior of the test that enforces it; P23-11 finds no limit written elsewhere.
- **Done:** #171

### P23-11 — `docs:validate` covers the contract

- **Group:** I — Documentation contract
- **Owner:** Small
- **Size:** M
- **Depends on:** P23-03, P23-12
- **Files:** `scripts/validate-docs.js` (split into modules if it passes the file length limit), its tests
- **Scope:** the validator scans only the root README, the manifesto and the wiki, which is why the deletion of every
  rule file stayed green. Extend it:
  - links in `AGENTS.md`, `CLAUDE.md`, `.agents/rules/`, `docs/task_list/` and `docs/reviews/`;
  - every rule file listed in `AGENTS.md` exists and `CLAUDE.md` imports each one;
  - every `enforced: <test>` marker names a test that exists;
  - every `docs/task_list/phase-<N>.md` has a `P<N>-90` card and ends with the Mermaid schema and the lanes table;
  - no limit from `LIMITS.md` is written as a number in `AGENTS.md`, the rules, the manifesto or the task list (the
    patterns are listed in the validator).
- **Acceptance:** each check has a failing fixture in the validator tests; `bun run docs:validate` passes on `main`.
- **Done:** #171

### P23-12 — Rules: one home per fact, two layers

- **Group:** I — Documentation contract
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `AGENTS.md`, `CLAUDE.md`, `.agents/rules/*`
- **Scope:** PR 4 of the rules plan, with the process review:
  - one home per rule: the non-negotiable rules, commit discipline, the docs-only bypass and the self-assessment
    ban are each stated once and linked elsewhere (R1, R2, R5);
  - `AGENTS.md` becomes preamble and linker, `CLAUDE.md` a linker that imports the core and area rule files (R6, U-18; owner decision 2026-12-17:
    the development workflow counts as an area because every change goes through it);
  - two layers: a short core loaded always (architecture, non-negotiables, definition of done) and on-demand files
    (multi-agent workflow, documentation writing, tool notes) linked from the core (R7);
  - one set of Graphify tool names matching the installed server (R2);
  - rule changes travel in their own `docs(rules):` PRs with a one-line reason.
- **Acceptance:** no rule text appears in two files; `CLAUDE.md` contains only imports; the core layer fits the
  limit set for it in `LIMITS.md`.
- **Done:** #171

### P23-13 — Manifesto for people

- **Group:** I — Documentation contract
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `docs/manifesto/ENGINEERING.md`, `NAMING.md`, `CLI.md`, `USERINTERFACE.md`
- **Scope:** PR 5 of the rules plan: imperative agent rules move out of the manifesto into the rules (U-19); facts
  the code owns (architecture test lists, graph size, locale lists) are generated or replaced by links (M2–M4); wrong
  paths and env prefixes are fixed (M6); the roadmap copy in `CLI.md` is replaced by a link (M7); each document gets a
  `Verified against main <sha> on <date>` line that the phase verification card refreshes.
- **Acceptance:** `docs:validate` passes; the manifesto contains no MUST-style agent instructions; every hand-typed
  count named in M2–M4 is gone or generated.
- **Done:** #171

### P23-14 — Slim roadmap

- **Group:** I — Documentation contract
- **Owner:** Medium
- **Size:** M
- **Depends on:** —
- **Files:** `docs/manifesto/MASTERMAP.md`, `docs/task_list/README.md`
- **Scope:** PR 6 of the rules plan (M1): Phases 1–22 become one table of one-line summaries; each later phase keeps
  only goal, gate, status and a link to its card file; checkbox status leaves the roadmap because the task list owns
  it; delivered history stays in `CHANGELOG.md`.
- **Acceptance:** no item status is tracked in two places; every phase from 23 on links to its card file or says
  that cards are not written yet.
- **Done:** #171

## Group Z — Manual verification

### P23-90 — Phase 23 manual verification by an agent

- **Group:** Z — Manual verification (always the last card of a phase)
- **Owner:** Orchestrator
- **Size:** — (no production code)
- **Depends on:** every other card of this file
- **Files:** `docs/reviews/phase-23-gate-<yyyy-mm>/README.md` (new), `docs/reviews/phase-23-gate-<yyyy-mm>/shots/`,
  `docs/reviews/phase-23-gate-<yyyy-mm>/transcripts/`, the Status column in [`README.md`](README.md),
  `docs/manifesto/MASTERMAP.md` (Phase 23 status), `CHANGELOG.md`
- **Scope:** the agent checks the gate by hand, not with the automated suites:
  - **CLI, real binary.** Build `oxy`, seed a temporary database (`--db` under `%TEMP%`) and replay the hands-on
    session of the CLI review: the LOG-01..LOG-04, TIM-01, TIM-02, SUB-01 and SUB-05 steps. Record each command, its
    exit code and its stdout/stderr in `transcripts/`.
  - **Browser runtime, MCP.** `bun run dev`, then the preview/browser MCP tools: seed one dataset, compare totals in
    the cards, charts, billing and log list for one project, several, all, with and without a tag filter; enter the
    same overlapping log in the GUI and with `oxy log add` and confirm both reject it; run the Tasks flow by keyboard
    alone (project, task, subtask, start, rename, confirm dialogs) and confirm the timer never stops by accident;
    check Alt+digit and the sidebar by keyboard. Screenshots go to `shots/` as WebP.
  - **In-app terminal.** Run `sink set webhook --token …` and `config ls` in the in-app terminal and confirm the token
    appears neither in the output nor in the history.
  - **Same totals across runtimes.** For the seeded dataset, `oxy report --json` and `oxy today --json` give the
    totals the browser showed.
  - **Pipeline.** A direct push to `main` is rejected; a PR with a failing gate cannot merge; the desktop smoke
    (P23-10) is started by hand and passes; a pre-release tag goes through the release workflow (P23-08); a planted
    number in a rule file fails `docs:validate` (P23-11). Run links go to `transcripts/`.
- **Acceptance:** every gate sentence has a pass or fail with its evidence linked relatively; no committed file
  contains a machine-specific path; a failure becomes a new card in this file (or the next phase) before the gate
  is signed off; the user signs off on the evidence.

## Decisions that reach later phases

Owner answers of 2026-12-17 that this phase does not implement. They become cards when the phase file is written.

- **Restore from the archive** (OD-2): an archived task or project can be brought back, for when it was archived by
  mistake. Already planned as CLIX-18 in Phase 25 for tasks; extend it to projects.
- **Undo a deletion** (OD-2): the same for a deleted task, project or log, so a deletion is not final at once. New
  item for Phase 25; it needs a soft-delete or trash design in both persistence implementations.
- **Currency stored with the data** (OD-3, open): the currency may change over time, so a billed amount should keep
  the currency it was computed in. Whether a currency may change at all, and where it is stored, is decided before
  the compatibility break around Phase 27.

## Dependency schema

Solid arrows are real dependencies. Dotted arrows serialize cards that change the same file; either may go first, but
never both at once. Cards with no arrow between them may run in parallel. Letters only group the cards.

```mermaid
flowchart LR
  subgraph A["A · Test baseline"]
    FLOW29["FLOW-29 ✓"]
    CLIX50["CLIX-50 ✓"]
    P2301["P23-01"]
    P2302["P23-02"]
  end
  subgraph H["H · Delivery pipeline"]
    P2304["P23-04"] --> P2305["P23-05"]
    P2306["P23-06"] --> P2307["P23-07"]
    P2307 --> P2308["P23-08"]
    P2309["P23-09"]
    P2310["P23-10"]
  end
  subgraph I["I · Documentation contract"]
    P2303["P23-03"]
    P2312["P23-12"] --> P2311["P23-11"]
    P2313["P23-13"]
    P2314["P23-14"]
  end
  subgraph B["B · Report data"]
    FLOW05["FLOW-05 ✓"] --> FLOW31["FLOW-31 ✓"]
    FLOW01["FLOW-01 ✓"]
    FLOW30["FLOW-30 ✓"]
  end
  subgraph C["C · Time log integrity"]
    CLIX01["CLIX-01"] --> CLIX02["CLIX-02"]
    CLIX02 --> CLIX04["CLIX-04"]
    CLIX03["CLIX-03"] --> CLIX04
    CLIX05["CLIX-05"]
  end
  subgraph D["D · Timer rules"]
    CLIX08["CLIX-08"]
    CLIX09["CLIX-09"]
  end
  subgraph E["E · Billing"]
    CLIX10["CLIX-10"]
    CLIX11["CLIX-11"]
  end
  subgraph F["F · Secrets"]
    CLIX06["CLIX-06"]
    CLIX07["CLIX-07"]
  end
  subgraph G["G · Keyboard"]
    FLOW02["FLOW-02"]
    FLOW04["FLOW-04"]
    FLOW03["FLOW-03"]
  end

  CLIX01 -.->|parity fixture, timer.rs| CLIX08
  CLIX08 -.->|parity fixture, timer.rs| CLIX09
  CLIX10 -.->|billing.rs| CLIX11
  FLOW02 -.->|useGlobalShortcuts.ts| FLOW04
  CLIX05 -.->|prompter.rs| CLIX07
  P2301 -.->|architecture specs| P2302
  P2303 --> P2302
  P2303 --> P2311
  P2303 -.->|AGENTS.md, rules| P2312
  P2313 -.->|manifesto| P2314
  P2307 -.->|.github/workflows| P2310

  A & B & H & I --> GATE
  CLIX04 & CLIX05 & CLIX09 & CLIX11 & CLIX06 & CLIX07 & FLOW04 & FLOW03 --> GATE["P23-90 · manual verification"]
```

| Lane | In this order | Why this order |
| --- | --- | --- |
| 0 · Test baseline | P23-01, then P23-02 once P23-03 is merged; before the other lanes | a flaky architecture suite makes every later PR's checks unreliable; the LOC rule lands on the reshaped specs and holds every later card to the new limits |
| 1 · Engine and parity (one engine PR per fixture at a time) | CLIX-01 → CLIX-08 → CLIX-09 | all three change `engine/timer.rs`, the browser timer or time-log engine and `cli-parity-cases.json`; CLIX-01 first because it unblocks Group C |
| 2 · Billing | CLIX-10 → CLIX-11 | both change `engine/billing.rs`; the rounding tests of CLIX-10 guard the policy change of CLIX-11 |
| 3 · CLI handlers | CLIX-03 → CLIX-05 → CLIX-06 → CLIX-07; CLIX-02 as soon as CLIX-01 is merged, then CLIX-04 | small, independent handler cards fill the time lane 1 needs; CLIX-02 and CLIX-04 wait for the rewritten `log add` |
| 4 · React | FLOW-02 → FLOW-04, FLOW-03 in parallel with them | FLOW-02 and FLOW-04 both change `useGlobalShortcuts.ts`; the sidebar touches nothing of theirs |
| 5 · Pipeline | P23-04 → P23-05 first; P23-06 → P23-07 → P23-08; P23-09 any time; P23-10 after P23-07 | protecting `main` first makes every later card go through the gate; the ladder comes before the release change that uses it; P23-07 and P23-10 both edit `.github/workflows/` |
| 6 · Documentation contract | P23-03 → P23-12 → P23-11; P23-13 → P23-14 | the limits document comes first because P23-02, P23-11 and P23-12 link to it; the validator lands after the rules it checks |
| Gate | P23-90 | after every lane is merged |

Lanes 1 to 6 run at the same time. CLIX-05 goes before CLIX-07 because `db restore` reuses its confirmation rule.
