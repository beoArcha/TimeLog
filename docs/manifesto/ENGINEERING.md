# ENGINEERING.md

Verified against main 833023db on 2026-12-17.

## Engineering Guide

This document describes the architecture, layer responsibilities and engineering principles of oXyFlow. It is the reference for contributors and reviewers.

Mandatory rules for day-to-day work (AI assistants and humans alike) are in [`../../AGENTS.md`](../../AGENTS.md) and the topic files in [`../../.agents/rules/`](../../.agents/rules/). This document explains the architecture those rules protect and does not repeat them.

---

## Engineering Goals

Every engineering decision should improve at least one of the following without unnecessarily harming the others:

- Simplicity
- Maintainability
- Correctness
- Predictability
- Testability
- Runtime Independence
- Native User Experience
- Long-Term Sustainability

When goals conflict, prefer in this order: correctness, maintainability, readability, performance. Architecture is not traded for hypothetical optimizations.

---

## Core Principles

- **KISS**: prefer the simplest solution that satisfies the current requirements. Avoid architecture created only for possible future scenarios.
- **SOLID, pragmatically**: apply it when it genuinely improves maintainability. Avoid interfaces, inheritance or indirection without practical value.
- **DRY for business logic**: business logic is never duplicated within a runtime. The browser and Rust engines are deliberate parallel implementations kept equal by parity tests.
- **YAGNI**: no features for hypothetical needs; extension points exist only when they solve a real problem.
- **Composition over inheritance**: the application is assembled from routers, managers, builders and runtime implementations.

---

## Architectural Layers

```text
React UI
        │
        ▼
Application Routers (EngineRouter, PersistenceRouter)
        │
        ▼
Runtime Implementations (Tauri IPC | Browser plugins)
        │
        ▼
Business Engine / Persistence
```

Every layer has exactly one responsibility.

---

## Backend Architecture

### EngineRouter & PersistenceRouter (`IRouter<T>`)

Select and route to the active runtime implementation (Tauri IPC vs browser in-memory / LocalStorage):

- Implement `IRouter<T>`, which provides `setImplementationForTesting(implementation: T): void`.
- Expose domain sub-interfaces through getters (`timer`, `metrics`, `timeLogs`, `validation`).
- Contain no business logic, transformation or fallback heuristics.

### Engine (`IEngine`)

All business logic and calculations belong to the Engine, split into sub-engines:

- `timer: ITimerEngine`: timer lifecycle (`startTimer`, `stopTimer`, `resumeTimer`, `getActiveLogs`)
- `metrics: IMetricsEngine`: snapshot metrics and elapsed calculations (`getComputedMetrics`, `getTaskElapsed`, `getProjectElapsed`, `getElapsedRange`, `getProjectStatistics`)
- `timeLogs: ITimeLogsEngine`: interval edits, corrections and audit history (`editTimeLog`)
- `validation: IValidationEngine`: entity validation (`validateProjectName`, `validateTaskName`, `validateTaskHierarchy`)

Rust is the reference implementation; the browser `EnginePlugin` must behave identically, verified by `tests/integration/engine/CrossRuntimeParity.test.ts`.

Date-range resolution (presets and custom bounds on the local calendar of an IANA timezone, half-open `[from, to)` UTC output) lives in `engine/range.rs` (Rust) and `src/common/engine/range/` (TypeScript, platform `Intl` only). Parity is enforced by the shared vectors in `tests/fixtures/range-parity-vectors.json`, which `parity_vectors_test.rs` and `tests/integration/engine/RangeParity.integration.test.ts` both execute. The browser report engine, the sandbox period flags and the GUI report periods (`src/features/reports/utils/periodRanges.ts`, in the user's effective timezone) use the TypeScript implementation.

Project attribution is one rule across range metrics, computed metrics, reports and billing: an interval belongs to the project of its task, and the interval's own `project_id` is used only when its task cannot be found. Moving a task therefore re-homes its logs and patches in every engine and in both runtimes. Native time logs carry no stored project (the repository derives it from the task by join), so only patches and the browser snapshot can disagree with their task; the shared vectors in `tests/fixtures/range-metrics-parity-vectors.json` pin the rule, executed by `range_metrics_parity_test.rs` and `tests/integration/engine/RangeMetricsParity.integration.test.ts`.

### Canonical Report Model (`ReportDocument`)

Every report is built once, as the versioned `ReportDocument` (`schema: "oxy.report"`, `schemaVersion: 2`, `src-tauri/src/types/report.rs`, generated into `src/bindings/ReportDocument.ts`). Exporters and renderers are projections of this document; they never query storage or recompute figures (enforced by the `exporter_isolation` architecture tests in Rust and TypeScript).

- **Rust reference:** `engine/reports/` (`Engine::build_report`, `build_report_at`) builds the document from one data snapshot: entries clamped to the half-open range, a flattened task tree with direct and cumulative seconds, integer `shareBasisPoints` (half-to-even), billing per task on its own direct seconds with banker's rounding and per-currency totals, and per-local-day totals split at local midnight.
- **Browser mirror:** `src/common/engine/reports/` (`buildReportAt`), reached through `EnginePlugin.buildReport` (`BrowserReportEngine`). It is not on `IEngine` yet because Tauri exposes no matching command.
- **Parity:** `tests/fixtures/report-parity-vectors.json` holds documents generated by the Rust engine; `src-tauri/tests/integration/report_parity_vectors_test.rs` verifies them in Rust and `tests/integration/engine/ReportParity.integration.test.ts` requires the browser output to be deep-equal and byte-identical (key order included).
- **Published contract:** `oxy report schema` prints a JSON Schema generated from the Rust types with `schemars`; committed copies under `schemas/json/` are checked against the generator.
- The native `oxy report` command computes its figures through `Engine::build_report`; its human and legacy JSON output still go through a temporary `ReportDocument → ReportTreeDto` adapter until the exporters consume the document directly.

### Persistence (`IPersistence`)

Persistence stores, retrieves and mutates entity state:

- state operations (`load`, `overrideState`, `reset`)
- entity CRUD (`projects`, `tasks`, `timeLogs`, `holidays`, `patches`)
- configuration (`settings`, `runtimeConfigs`, `uiState`, `externalApi`, `locale`)
- backup and export
- parity between SQLite (Tauri) and the LocalStorage `PersistencePlugin` (browser)

Domain persistence services execute targeted queries or IPC calls; granular mutations (`rename`, `getProjectId`, `getSubtasks`) never download the full state via `core.load()`.

Persistence never validates time-overlap rules, calculates statistics or orchestrates active timers. Repositories access storage only.

### Native Modules (`src-tauri/src/`)

| Module | Responsibility |
| --- | --- |
| `engine/` | Reference engine: timers, metrics, validation, date ranges, reports (`ReportDocument`) |
| `persistence/`, `repositories/` | SQLite storage; raw SQL only in `repositories/` |
| `commands/` | Tauri IPC commands |
| `cli/` | Headless native CLI (binary `oxy`), see [`CLI.md`](./CLI.md) |
| `sinks/` | CSV and webhook output |
| `workflows/` | Automated triggers (auto-stop, day boundary) |
| `tray/` | System tray |
| `types/` | Shared domain types, exported to `src/bindings/` via `ts-rs` |

Boundaries between these modules are enforced by the Rust architecture tests in `src-tauri/tests/architecture/`.

---

## Frontend Architecture

Business logic stays outside React. The frontend is split into independent responsibilities.

### Runtime

A runtime is the execution environment: currently **Browser** and **Tauri**.

A runtime is responsible only for environment integration, native APIs, window management, runtime wrappers and runtime styling. It never changes business logic, layout composition or component hierarchy.

Each runtime has its own application entry point (`src/app-browser/AppBrowser.tsx`, `src/app-tauri/AppTauri.tsx`) with its own `PlatformCapabilities`. Both expose the same frontend architecture; only runtime integration, window behavior, runtime CSS and native APIs differ.

### LayoutManager

`LayoutManager` (`src/layouts/manager/`) composes the application inside the current runtime: it hosts the application shell, shared providers, root state classes and `ThemeRegistry`, and renders the selected LayoutVariant.

It never decides the runtime, the layout variant or the visual scale; those come from configuration.

### LayoutVariant and Builders

LayoutVariant defines application composition: page composition, column layout, navigation placement and major screen regions.

| Variant | Builder |
| --- | --- |
| Full | `FullLayoutBuilder` |
| Medium | `MediumLayoutBuilder` |
| Compact | `CompactLayoutBuilder` |

Builders (`src/layouts/builders/`) only compose views. They never calculate sizes, detect the runtime or contain business logic. A new layout means a new builder registered in `LayoutManager`; runtimes stay unchanged.

### Semantic Layout Primitives and Shared Forms

Layout components use the shared primitives in `src/components/ui/` rather than recreating flex and surface behavior in individual views:

- `Area` provides a polymorphic semantic surface/container with tokenized variant, padding, radius, and elevation.
- `Stack` is the base horizontal/vertical flex primitive. Use `HStack` and `VStack` for directional composition, and `InlineCluster` for wrapping inline groups.
- These primitives own presentation only. They do not decide runtime capabilities, application state, or business behavior.

Project form inputs live in `src/features/projects/components/ProjectFormFields.tsx`. The shared fields cover identity, metadata, tags, billing rates, and concurrency. Each consumer owns its form state and persistence callback; the shared components do not introduce a project-specific state manager.

### TextAndIconSize

TextAndIconSize (`small`, `medium`, `large`) defines visual scale: typography, icon sizes, spacing, paddings, border radius. It is implemented purely as CSS design tokens and never changes layout composition. A new scale means new token values; components stay unchanged.

### CSS and Theming

CSS owns presentation. `LayoutManager` exposes application state as data attributes on its root element (`data-runtime`, `data-layout-variant`, `data-text-size`), CSS selects on them, and components consume CSS variables and semantic tokens (`bg-card`, `border-border`, `text-foreground`):

```css
padding: var(--spacing-card);
```

Themes follow dependency inversion: components never know the active theme. `ThemeRegistry` (`src/styles/themeRegistry.ts`) holds the built-in themes (`light`, `dark`, `high-contrast`) and custom ones, and applies a theme by setting `data-theme` on `document.documentElement`. Layout components do not pass theme values through props; visual differences are expressed through semantic CSS tokens and theme-scoped variables.

### Contexts

Contexts are split by domain to avoid unnecessary re-renders:

| Context | Responsibility |
| --- | --- |
| `WindowShellContext` | Window lifecycle, tray minimization, toasts, shell alerts |
| `PlatformCapabilitiesContext` | Capabilities of the current runtime (supported layouts, tray, always-on-top, autostart, PWA) |
| `DataContext` | Projects, tasks, time logs, selections, CRUD and the metrics snapshot (`useMetricsManager`) |
| `SettingsContext` | Preferences: layout variant, theme, visual scale |
| `LocaleProvider` | Current locale and dictionaries |
| `CliSessionContext` | Terminal session, history, `CliDrawer` state, live vs sandbox mode |

### Live Elapsed Time

Elapsed-time display is centralized:

- `useLiveTaskElapsed(taskId, options)`: reconciles the engine metrics snapshot (`EngineComputedMetrics`) with the live delta of the active timer.
- `useLiveProjectElapsed(projectId, options)`: aggregate live elapsed time for a project.

### CLI Integration

The in-app CLI (`src/features/cli/`) is integrated through `CliRouter` (`src/common/cli/CliRouter.ts`):

- **Desktop runtime (Tauri):** Terminal commands delegate directly to the native Rust reference CLI via the `cli_execute` Tauri IPC command (`TauriCliClient`). Any mutating command triggers `DataContext.refreshData()`, synchronizing GUI views instantaneously with SQLite.
- **Browser runtime & simulator:** Commands route through `SandboxCommandRouter` and execute against `SandboxEmulatorStore` in memory, guaranteeing zero side-effects to persistent storage.
- **Report commands:** The native `oxy report` builds its figures with `Engine::build_report` (see Canonical Report Model). The sandbox emulator still derives report durations from `IMetricsEngine.getComputedMetrics()` and `getElapsedRange()`; moving it onto the report engine belongs to the sandbox delegation work in MASTERMAP Phase 34 (Group C).
- **Machine contract:** successful `--json` / `--machine` output is a versioned envelope `{ schema, schemaVersion, data, meta }` with camelCase keys (types in `src-tauri/src/types/cli*.rs`, generated into `src/bindings/`); errors keep the `stderr` error envelope. See [`CLI.md`](./CLI.md) for the per-command schemas.
- **Atomicity & Parity:** `switch <task-id>` stops and starts timers atomically. Identical syntax, exit codes (`0`..`5`), envelopes and error envelopes are verified across both runtimes by the shared parity matrix (`tests/shared/fixtures/cli-parity-cases.json`).

---

## Quality Strategy

| Tier | What it covers |
| --- | --- |
| Unit | Utilities, plugins, rules, builders, design-system primitives and composites |
| Integration | Routers, runtime communication, Tauri commands, persistence, composite views, CLI flows |
| Architecture | AST and module-boundary rules (TS: `tests/architecture/`, Rust: `src-tauri/tests/architecture/`) |
| E2E | Timer, project, task, configuration and CLI journeys (Playwright) |
| Parity | Engine and CLI behavior identical across Rust and browser |
| Mutation | Stryker on core logic |

Test structure, naming and isolation rules: [`testing_standards.md`](../../.agents/rules/testing_standards.md).

Architecture tests guard the boundaries this document describes, once for each runtime. The TypeScript suite ([`tests/architecture/`](../../tests/architecture)) holds the specs in `specs/` and the rule/core unit tests in `unit/`; it checks module layers and cycles, component and runtime boundaries, raw HTML and motion primitives, theming, i18n dictionaries and quality gates, test governance and the nested-if depth cap ([LIMITS.md](LIMITS.md#nested-if-depth)). The Rust suite ([`src-tauri/tests/architecture/`](../../src-tauri/tests/architecture)) checks module layers, cycles, typed errors, SQL and Tauri isolation, exporter isolation and the report bindings. Each directory holds the specs and is the source of truth for what is enforced.

### Continuous Integration & PR Quality Gates

One reusable workflow, [`.github/workflows/verify.yml`](../../.github/workflows/verify.yml), defines "green" for every level of the verification ladder. Each level is a superset of the one below, expressed with `inputs.level` conditions in that file:

| Level | Caller | What runs |
| --- | --- | --- |
| `pr` | `pr-checks.yml` on `pull_request` | Path-filtered `dorny/paths-filter@v3` matrix (`frontend`, `rust`, `documentation`, `e2e`, `layout_geometry`, `ci_config`). `opened` runs full unit and integration suites; `synchronize` / `reopened` runs related tests. Includes both architecture suites (TypeScript `tests/architecture` — specs and rule unit tests — and Rust `architecture_tests`), smoke, reports-print and layout-geometry E2E, and the TypeScript bindings drift check. |
| `main` | `test.yml` on push to `main` and nightly schedule | `pr` without path filters, so every job runs, plus the full Playwright suite (`bun run test:e2e`), per-suite coverage artifacts, the merged coverage report, and an application build. The summary job writes a short job summary on every non-`pr` run (push to `main`, nightly schedule, manual dispatch and release pre-flight). |
| `release` | `release.yml` pre-flight | `main` plus the Tauri desktop packages and the web/PWA build, both waiting for every verification job before building. |

- **Documentation Parity**: Changes touching documentation trigger `docs:validate` (link validity and naming across the manifesto and the public wiki, plus file parity across the wiki locale directories under [`docs/wiki/`](../../docs/wiki/)) and `docs:lint`. The app's own locale set is `SUPPORTED_LOCALES` in [`src/common/i18n/locales.ts`](../../src/common/i18n/locales.ts); it is separate from the wiki locales.
- **Unified Status Gate**: On pull requests the `PR Gate (Unified Check)` job stays in `pr-checks.yml` and evaluates the results exposed by `verify.yml`, so the required check name stays exact. Jobs inside `verify.yml` keep their labels (`Detect Changes`, `Documentation Quality Gate`, `Frontend Quality Gate`, `Rust Quality Gate`, `E2E Smoke Tests`, `Layout Geometry E2E`), which GitHub renders with the caller job as a prefix (`Verify PR / <job>`).
- **Shared setup**: Bun install with cache, the Rust toolchain with cache, and Playwright browsers live in composite actions under [`.github/actions/`](../../.github/actions/).

---

## Knowledge Graph Topology & Graphify Integration

oXyFlow TimeLog maintains a living semantic knowledge graph generated via Graphify (`graphify . --directed`). The graph captures AST symbols, calls, imports, type references, and modular communities across both the TypeScript/React frontend and the Rust/Tauri backend.

The generated report at `graphify-out/GRAPH_REPORT.md` holds the current corpus scale, edge integrity and the most connected nodes; run `bun run graphify:report` to print it. The graph is rebuilt from source, so the report is the place to read the current numbers.

### Graphify Tooling Workflow

| Command | Purpose |
| --- | --- |
| `bun run graphify:build` | Full graph extraction across AST sources (`graphify . --directed`) |
| `bun run graphify:update` | Incremental update reflecting recent commit changes |
| `bun run graphify:watch` | Watch mode re-indexing touched files automatically |
| `bun run graphify:report` | Print summary report (`graphify-out/GRAPH_REPORT.md`) |
| `bun run graphify:viz` | Open interactive visual graph in browser (`graphify-out/graph.html`) |
| `bun run graphify:diagnose` | Run edge collapse, dangling pointer, and multi-graph diagnostics |

---

## Toolchain

Bun is the only JavaScript package manager and script runner (`bun install`, `bun run <script>`, `bun x <binary>`); `bun.lock` is the only lockfile. Commands are listed in [`../../AGENTS.md`](../../AGENTS.md#commands).
