---
trigger: always_on
---

# Testing Standards (Frontend & Backend)

This file is the single source of truth for test structure, naming and isolation in oXyFlow. Other documents link here instead of repeating these rules.

## 1. Test Tiers

| Tier | Location | Target | Structure | Allowed side-effects |
| :--- | :--- | :--- | :--- | :--- |
| **Unit** | `tests/unit/`, `src-tauri/tests/unit/` | Utilities, rules, algorithms, isolated hooks, UI primitives | **AAA** | None. Mocks and fakes only; no I/O, disk or real IPC |
| **Integration** | `tests/integration/`, `src-tauri/tests/integration/` | Routers, persistence, IPC bridge, composite views, daemons, CLI flows | **BDT** | In-memory DB, temp-dir SQLite, mock IPC handlers |
| **Architecture** | `tests/architecture/`, `src-tauri/tests/architecture/` | AST scanning, boundaries, cycles, max nested ifs, design-system rules | Rule assertions | File-system parsing only |
| **E2E** | `tests/e2e/` | Complete user journeys in the browser runtime | Page Object Model | Seeded browser storage |
| **Desktop smoke** | `tests/desktop/` | Short end-to-end flow on the real Tauri desktop app over WebDriver (Linux, on demand) | Page Object Model | Temporary SQLite database via `OXY_DB_PATH` |
| **Smoke** | `tests/smoke/`, `src-tauri/tests/smoke_test.rs` | App boots, core wiring works | Minimal | As integration |

Architecture tests are organized into decoupled submodules:

- **Rules**: `tests/architecture/rules/` (TS) and `src-tauri/tests/architecture/rules/` (Rust). Rules themselves must adhere to architecture rules (e.g. modular functions, nested `if` depth within [Nested if depth](../../docs/manifesto/LIMITS.md#nested-if-depth)).
- **Rule Unit Tests**: `tests/architecture/unit/` (TS) and `src-tauri/tests/architecture/unit/` (Rust).
- **Codebase Specs**: `tests/architecture/specs/` (TS) and `src-tauri/tests/architecture/*_test.rs` (Rust).

Rust tests live in the tier directories above, not in ad-hoc `#[cfg(test)]` modules inside production handler files.

## 2. Unit Tests (AAA)

### 2.1. Naming

- `describe`: the exact name of the unit under test (`describe('TaskItem', ...)`).
- `it`: `it('should <expected outcome> when <action or condition>')`.
- Forbidden: vague names (`it('works')`, `it('renders properly')`, `it('test 1')`) and snake_case titles. *(enforced: `test-governance.suite.ts`)*

### 2.2. Structure

```ts
it('should stop the timer when the hours limit is exceeded', () => {
  // Arrange
  const config = aWorkflowConfig({ autoStopHoursLimit: 4 });
  const activeLog = aTimeLog({ startTime: '2026-10-19T08:00:00Z', endTime: null });

  // Act
  const result = rule.evaluate(config, [activeLog], nowMs);

  // Assert
  expect(result?.stopped).toBe(true);
});
```

- Markers are exactly `// Arrange`, `// Act`, `// Assert`.
- One Arrange-Act-Assert cycle per test. If a scenario needs a second Act, split it into another test.
- Dependencies are injected and mocked. Never touch real persistence, real timers or global router singletons.

## 3. Integration Tests (BDT)

### 3.1. Naming and structure

```ts
describe('Given a running timer on task A', () => {
  describe('When the user switches to task B', () => {
    it('Then it should stop task A and start task B atomically', async () => {
      // Given
      ...
      // When
      ...
      // Then
      ...
    });
  });
});
```

- Markers are exactly `// Given`, `// When`, `// Then`.
- Never mix paradigms: no `// Given (Arrange)` or AAA markers in integration tests, no BDT markers in unit tests.

### 3.2. Rust test names

Rust has no nested `describe`, so the scenario goes into the function name: `test_given_<state>_when_<action>_then_<outcome>` (the prevailing convention in `src-tauri/tests/`). Section markers follow the tier: AAA in unit tests, Given/When/Then in integration and architecture tests.

## 4. E2E Tests

- Ensure all E2E tests adhere to the User Journey pattern.

### 4.1 Playwright

- Specs in `tests/e2e/specs/` interact only through Page Objects in `tests/e2e/pages/`. Specs never define ad-hoc selectors.
- Locators target `data-testid` or stable element IDs, never visible text or localized labels.
- Every spec seeds or resets state in `test.beforeEach` (`mainPage.seedStorage(...)`, `mainPage.resetStorage()`) and never depends on another spec.

### 4.2 Tauri rust tests

- Located in `tests/e2e'
- Focused on CLI tests

## 5. Triple Decoupling

1. **From localization**: never assert localized copy (e.g. `/Zatwierdź/i`). Query by role, `data-testid` or element ID.
2. **From theming and CSS**: never assert color classes, hex values or theme names.
3. **From native side-effects**: no real Tauri invocations, disk or network in unit tests. Wrap components in `MockProviders` (`MockDataProvider`, `MockSettingsProvider`, `MockLocaleProvider`) and use `tests/shared/mocks/tauri-ipc-mock.ts`.

## 6. Test Data Builders

- TypeScript: use `tests/shared/builders/entity-builders.ts` (`aProject()`, `aTask()`, `aTimeLog()`, `aPatchLog()`, `aWorkflowConfig()`), overriding only the fields relevant to the scenario.
- Rust: use `src-tauri/tests/shared/builders/` (`ProjectBuilder`, `TaskBuilder`, `TimeLogBuilder`) and shared setup helpers.
- Never handcraft raw domain literals with arbitrary missing fields.

## 7. What a Good Test Verifies

- Meaningful behavior: form submission, keyboard shortcuts (`Enter`, `Escape`), confirmation dialogs, error states, toggles, state transitions.
- Mount-only tests and snapshots without interaction are not acceptable as the only coverage of a component.
- Rules and strategies are tested individually; evaluators are tested with stub rules injected through the constructor.
- **Distinguish Data Validation vs Infrastructure Failures**: Testing an invalid string/format in a database does NOT substitute for testing database read/write failures. Corrupted records and database infrastructure errors (`CliError::Storage`) must be tested with distinct, dedicated test cases.
- **Real Subprocess CLI Testing**: In addition to internal command dispatcher tests (`execute_command_string()`), integration suites must test the standalone compiled binary process (`oxy`) using `std::process::Command`. Verify argument formats (both `--db <path>` and `--db=<path>`), exit codes, and stdout/stderr separation.
- **Machine Protocol & Stdout Purity**: Tests asserting `--machine` or `--json` outputs must strictly verify that `stdout` contains ONLY valid, parsable JSON without diagnostic logs, panic hooks, or banner text. Diagnostic logs must be directed to `stderr`.

## 8. Cross-Runtime Parity

- Engine parity: `CrossRuntimeParity.test.ts` compares the Rust engine with the browser `EnginePlugin`.
- CLI parity: the shared fixture matrix `tests/shared/fixtures/cli-parity-cases.json` is executed by `cli-cross-runtime-parity.test.ts` (Vitest) and `cli_parity_test.rs` (Cargo).
- A change to engine or CLI behavior updates both runtimes and the parity fixtures in the same change.

## 9. Timeouts and Hangs

- Vitest runs with its per-test timeout set in `vite.config.ts` from [Test timeouts](../../docs/manifesto/LIMITS.md#test-timeouts). Playwright timeouts are set in `tests/e2e/config/playwright.config.ts`.
- Subprocess tests (`std::process::Command`) must enforce an explicit timeout and pass flags that prevent opening a Tauri/WebView2 window.
- When running the full Vitest suite locally while Cargo compiles in parallel, use `bun run test -- --maxWorkers=50%` (see [Test timeouts](../../docs/manifesto/LIMITS.md#test-timeouts)) to prevent CPU starvation. The per-test timeout is not raised; slow tests must be made cheaper instead.
- A test that exceeds the [maximum test duration](../../docs/manifesto/LIMITS.md#test-timeouts) is a defect to fix, not a timeout to raise.

## 10. Temporary Tool Directories

Directories created by test or mutation tools (`.stryker-tmp/`, `.stryker-sandbox/`, `reports/`) must be excluded in `vite.config.ts` (`test.exclude`), `eslint.config.js` (`ignores`) and `.gitignore`.

## 11. Non-Testable Scope & Documentation PRs (Test Suite Bypass)

- When a change touches solely non-testable files (`docs/**`, `.agents/**`, `*.md`, `*.mdx`, `.markdownlint*`), running application test suites (Vitest unit/integration, Cargo unit/integration/arch, Playwright E2E, Smoke tests) is **completely unnecessary and strictly bypassed**.
- Required verification for non-testable scopes is limited to:
  1. Documentation integrity & link parity: `bun run docs:validate`.
  2. Markdown / formatting linters where applicable.
- Neither AI orchestrators, subagents, nor CI pipelines should execute heavy compilation or test suites when no executable application code, types, or dependencies have been modified.

## 12. Architecture Rule Enforcement

Architecture tests enforce explicit project-wide constraints, not subjective code style preferences.

- Every architecture rule must have a clearly defined scope, measurable condition and actionable failure message.
- A rule must not silently inspect generated files, dependencies, build output or unrelated artifacts.
- Static analysis must distinguish syntactic patterns from actual semantic violations. Do not reject valid code solely because it contains a particular token or method name.
- Rules that enforce LOC thresholds must follow `.agents/rules/code_quality_standards.md`.
- Rules that inspect error handling must distinguish:
  - Expected domain outcomes and validation failures.
  - Missing optional data.
  - Recoverable operational failures.
  - Infrastructure failures.
  - Unexpected or critical failures.
- Do not treat every `.ok()`, `unwrap_or_default()` or caught exception as automatically invalid. Inspect whether the operation is intentionally best-effort, whether failure is observable, and whether the fallback preserves the operation's contract.
- Architecture tests must include positive cases for valid patterns and negative cases for prohibited patterns.
- When a rule uses AST analysis, prefer syntax-aware inspection over broad regular expressions whenever practical.
- Architecture tests must themselves remain maintainable and follow the project's code quality standards.

## 13. Manual Verification Card (`P<N>-90`)

Every roadmap phase ends with a manual verification card, `P<N>-90` in `docs/task_list/phase-<N>.md`. Automated suites prove the code; this card proves the phase gate in `MASTERMAP.md` holds for a real user.

- **An agent runs it.** It drives the real application, not test doubles:
  - CLI: the compiled `oxy` binary against a temporary SQLite file passed with `--db` (never the user's database), recording each command, exit code, stdout and stderr.
  - Browser runtime: `bun run dev` driven through the preview or browser MCP tools, with seeded data, keyboard-only paths and screenshots.
  - Desktop-only behavior (tray, window, native dialogs) that no agent tool can reach is listed for the user instead of being skipped silently.
- **Evidence is committed** to `docs/reviews/phase-<N>-gate-<yyyy-mm>/` (`README.md`, `shots/` as WebP, `transcripts/`), with portable paths only (`%TEMP%` placeholders, no user directories).
- **Every gate sentence gets a verdict**: pass or fail, each with linked evidence. A failure becomes a new card in the same phase or an explicit, user-approved deferral; it is never closed as done.
- **It depends on every other card** in the phase and is the only card that may flip the phase status in `MASTERMAP.md`.
- **It does not replace** the automated suites in section 11 and `development_workflow_standards.md` section 2.5; it runs after them.
