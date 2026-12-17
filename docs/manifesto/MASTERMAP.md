# MASTERMAP.md

## oXyFlow — Architecture & Product Roadmap

### 🎯 Vision

Build a lightweight, native-first productivity suite focused on flow, correctness, maintainability, and long-term sustainability.

oXyFlow is built around a **single business domain model** with **multiple runtime implementations** (Native Desktop via Tauri/Rust and Web Browser). Every architectural layer is independently replaceable while exposing a single, consistent contract to the rest of the application.

> For strict coding standards and layer rules, see [`ENGINEERING.md`](./ENGINEERING.md).  
> For UI spatial logic and design tokens, see [`USERINTERFACE.md`](./USERINTERFACE.md).  
> For UX principles, see [`USEREXPERIENCE.md`](./USEREXPERIENCE.md).  
> For CLI architecture, modular engine contracts, and persona operations, see [`CLI.md`](./CLI.md).  
> For AI operational guardrails, see [`../../AGENTS.md`](../../AGENTS.md).

---

## 🏛 System Architecture (v3)

```text
                         React Frontend (Views & Hooks)
                                       │
                        ┌──────────────┴──────────────┐
                        ▼                             ▼
                   EngineRouter               PersistenceRouter
                        │                             │
      ══════════════════╪═════════════════════════════╪══════════════════  Runtime Boundary
                        │                             │
           ┌────────────┴────────────┐   ┌────────────┴────────────┐
           ▼                         ▼   ▼                         ▼
    EngineCommands             EnginePlugin             PersistenceCommands   PersistencePlugin
   (Tauri IPC → Rust)        (Browser In-Memory)       (Tauri IPC → SQLite)  (Browser LocalStorage)
           │                         │                             │                  │
           └────────────┬────────────┘                             └────────┬─────────┘
                        ▼                                                   ▼
             Rust Reference Engine                                SQLite / CSV Sinks
        (Timers, Metrics, Validation)                             (Repositories & Cache)
```

### Frontend Spatial Composition

The UI is a deterministic function of four orthogonal dimensions: **`UI = f(runtime, layout, size, theme)`**

```text
                    App Entry (App.tsx)
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
          AppTauri                      AppBrowser
   (PlatformCapabilities)        (PlatformCapabilities)
              │                             │
              └──────────────┬──────────────┘
                             ▼
                       LayoutManager
  (AppProviders + data-* state attributes + ThemeRegistry)
                             │
       ┌─────────────────────┼─────────────────────┐
       ▼                     ▼                     ▼
FullLayoutBuilder   MediumLayoutBuilder   CompactLayoutBuilder
       │                     │                     │
       └─────────────────────┼─────────────────────┘
                             ▼
            Composites (@components/*) & Views (@features/*)
                             │
                             ▼
               UI Primitives (@components/ui/*)
```

---

## 🗺 Development Roadmap & Status

Phases 1–22 are delivered and summarized below. Phases 23 onward are the roadmap in flight: each has a goal, a verifiable phase gate and a status. Its cards live in [`docs/task_list/`](../task_list/README.md), or stay in this file as items until the phase gets its card file. Release history lives in [`CHANGELOG.md`](../../CHANGELOG.md); project limits live in [`LIMITS.md`](./LIMITS.md).

### Delivered Phases (1–22)

| Phase | Outcome | Status |
| --- | --- | --- |
| 1 | Dual-runtime abstraction (`EngineRouter`, `PersistenceRouter`), Rust reference engine and SQLite foundation, `ts-rs` bindings, Vitest suite and CI. | Completed |
| 2 | Separate `AppTauri` and `AppBrowser` entry points, layout builders for Full, Medium and Compact, CSS-driven text and icon scale. | Completed |
| 3 | `IEngine` / `IPersistence` contract separation, cross-runtime parity suite, CSV sink and native CLI module. | Completed |
| 4 | Domain-split contexts and manager hooks, live elapsed calculation without polling tickers. | Completed |
| 5 | UI primitives and composites, AST architecture rules, theme registry, typed localization, Playwright E2E and mutation testing. | Completed |
| 6 | Backup and restore, database explorer and audit trail, full SQLite migration, ISP engine decomposition, temporal edge cases, test builders. | Completed |
| 7 | Tray menu, window management, global shortcuts, granular IPC queries, bindings deduplication. | Completed |
| 8 | Periodical reports, CLI emulator and drawer, webhook sync with outbox queue, analytics charts, workflow triggers. | Completed |
| 9 | AAA / BDT / E2E methodology, AST test governance, legacy suite refactoring, cross-runtime CLI parity, Rust builders, quality gate. | Completed |
| 10 | GUI-free CLI module, typed error codes and envelopes, machine mode, reports, sinks and masks, diagnostics and database backup/restore; open items moved to Phases 17, 18 and 34. | Closed |
| 11 | User guide and installation guide, showcase wiki, cross-platform release scripts, Windows console attachment, release checksums. | Completed |
| 12 | First-run empty state, timer concurrency safeguards, design-system typography refactor, input hardening, DST invariants, v1.8 GA release. | Completed |
| 13 | Canonical domain types and `UiSize`, polymorphic primitives, composite consolidation, component decomposition, report composition, `DataTable` database explorer, shared forms, semantic layouts, leave management. | Completed |
| 14 | Sidebar layout and label fixes, destructive-action guardrails with `ConfirmDialog`, event-tiered GitHub Actions PR workflow and architecture test variants. | Completed |
| 15 | Runtime capability gating and copy, adaptive guides, two-tier project form with emoji picker and tag suggestions, deletion versus archival invariant in both runtimes. | Completed |
| 16 | Billing models and migrations, Rust and browser billing engines with parity, project and task rates, currency selection, CLI billing operations; CLI billing reports moved to Phase 22. | Closed |
| 17 | Modular domain keys, ten locales with language selection and custom overrides, i18n quality rules, MCP visual validation; machine locale config moved from Phase 10. | Closed |
| 18 | Localized chart dates, financial totals and revenue card, tag and search filters, inline log correction, print stylesheet, credits refresh; XML, ODS and XLSX exports moved from Phase 10. | Closed |
| 19 | Timezone-aware periods, no silent truncation, idempotent timer commands, parser errors in the envelope, quiet-mode contract, confirmed log removal; export-to-stdout moved to Phase 22. | Completed |
| 20 | Canonical `ReportDocument` v2 contract, Rust `Engine::build_report`, CLI report through the Engine, browser mirror with parity vectors, exporter isolation guardrails; billing rounding coverage moved to Phase 23. | Closed |
| 21 | Versioned success envelope for flow, entity and subsystem commands, richer `status` / `today` / dashboard output, structured error details, published JSON Schema, envelope contract test. | Completed |
| 22 | One exporter registry and flags, JSON / JSONL / CSV / XML / XSD / XLSX projections of `ReportDocument`, deterministic stdout and ordering, quiet report; ODS, CLI billing view and cross-format consistency moved to Phase 24, `--lang` to Phase 29. | Closed |

---

### v1.16 Program — CLI Reports, Machine Contract & Export Formats (Phases 19–22, 29–33)

**Goal:** One canonical, versioned report model built by the Engine in both runtimes, a stable machine contract for every `--json` / `--machine` command, and data plus human report formats that are pure projections of that model.

The phases follow the logical order of the work, not strictly the delivery order: a few items were delivered ahead of their phase (marked *delivered early*) and a few were moved to a later phase where they share code with it (marked *moved*). The program spans Phases 19–22 and 29–33. On 2026-11-14 the Stabilization & Flow Program (Phases 23–28) was inserted between them, because fixing defects and flow comes before new formats and features; the open items of Phases 20 and 22 moved into it.

**Release gate (`1.16.0`):** Phases 19–33 complete; a pre-release audit of the report and envelope contracts; `CLI.md`, `ENGINEERING.md`, `README.md`, the user guide, the wiki and `CHANGELOG.md` updated; version `1.16.0` set once by the `Release` workflow on `main` and published as tag `app-v1.16.0`.

---

### Stabilization & Flow Program — CLI and UI (Phases 23–28)

**Goal:** Working with both runtimes and the CLI feels like one continuous movement ("Brazilian Zouk Flow"): the numbers are right in both engines, nothing is deleted or exposed by accident, no screen or command ends in a dead end, and every task takes as few interactions as possible.

**Sources:** [UI/UX flow audit, 2026-11](../reviews/ui-ux-flow-audit-2026-11/README.md) (packages `FLOW-xx`) and [CLI review, 2026-11](../reviews/cli-review-2026-11/README.md) (packages `CLIX-xx`). Each item names its package and links the findings it closes; the findings hold the repro steps, evidence and the regression test to add. Sizes and layers are in the two backlogs.

**Order:** Phase 23 first, because it fixes wrong numbers, unsafe operations and blocked users. Phases 24 (Reports) and 25 (Time Tracking) touch different features and can run in parallel after Phase 23. Phases 26–28 are smaller, mostly independent tracks that can be picked up as soon as their "Depends on" items are in. Packages that change both engines and the parity fixtures (FLOW-01, FLOW-30, CLIX-01, CLIX-08, CLIX-09, CLIX-11) are serialized: only one engine PR per fixture file is open at a time.

**Owner decisions:** UI decisions D1–D4 were answered on 2026-11-14 ([Owner decisions](../reviews/ui-ux-flow-audit-2026-11/README.md#owner-decisions)). CLI decisions OD-1..OD-3 were answered on 2026-12-17; OD-4..OD-10 are open ([Owner decisions needed](../reviews/cli-review-2026-11/README.md#owner-decisions-needed)). Items that follow or wait for a decision name it (*D1*–*D4*, *OD-x*).

**Scope:** The browser runtime in the Full and Medium layouts (the desktop receives the shared React fixes without a separate audit), the native `oxy` binary and the in-app CLI in both modes (desktop live mode and browser sandbox). The Compact layout, the tray and the Tauri windows were not audited.

**Rules for every item:** The regression test named in the finding ships with the fix; visual changes attach before and after screenshots to the PR; L-sized packages are split before dispatch; each CLI fix updates the `CLI.md` lines it changes in the same PR.

---

### Phase 23 — Correct Data & Safety 🚧 (In Progress)

**Goal:** Reports and timers show correct numbers in both runtimes, time logs obey the same rules however they are created, nothing is deleted or exposed by accident, and keyboard use never stops a timer or lands on a hidden view.

**Cards:** All cards (Groups A–I and the Group Z gate), statuses, the index and the dependency schema are in [`phase-23.md`](../task_list/phase-23.md).

**Phase Gate:** The e2e and Vitest suites pass locally and in CI without raised timeouts. For one seeded dataset, every report period and scope (one project, several, all; with and without a tag filter) gives the same totals in the cards, charts, billing, log list, `oxy report` and `oxy today`, in both engines; `oxy log add` and the GUI reject the same overlapping entry; a keyboard-only run of the Tasks flow never stops the timer by accident; `oxy config ls --json` and the in-app terminal history contain no token; the hands-on CLI session replays without LOG-01..LOG-04, TIM-01, TIM-02, SUB-01 and SUB-05. `main` accepts changes only through a pull request whose PR Gate and Codacy checks are green; PR, `main` and release run one verification ladder; a release is a tag on `main`; the desktop smoke passes on demand; every number the project holds itself to is stated once, in `LIMITS.md`.

---

### Phase 24 — Reports Flow & Exporter Correctness 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 23 (Groups B and E).
**Goal:** One scope bar above the numbers it changes, readable charts and logs, exports and printouts that state what they contain, and every CLI format a correct projection of `ReportDocument` with the same totals and amounts.

#### Group A — Scope & Readability

- **One Sticky Scope Bar** ([FLOW-06](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-2--reports-flow)): Period, projects and tags sit in one bar above the numbers, and filtering no longer moves the clicked control. [B-02](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-02-p1-sense-of-solution--interaction-cost-controls-that-change-the-numbers-sit-below-the-numbers-they-change), [B-03](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-03-p1-interaction-cost-filter-block-is-a-4-row-wall-that-grows-with-data), [B-23](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-23-p1-motiontransition-the-period-button-you-just-clicked-moves-under-the-pointer-up-to-1250-px-because-the-filter-sits-below-variable-height-content), [B-14](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-14-p1-motiontransition-selecting-a-donut-slice-or-clearing-the-filter-throws-the-user-to-another-place-in-the-page).
- **Readable Cards & Charts** ([FLOW-09](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-2--reports-flow)): Stat card labels, legends and the donut title are not clipped; bars for wide periods are aggregated. [B-07](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-07-p1-visual-project-share-title-is-truncated-by-its-own-filter-badge), [B-08](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-08-p1-visual-chart-legends-are-clipped-at-the-card-edges-with-many-projects--long-names), [B-10](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-10-p1-i18n--visual-stat-card-titles-break-mid-word-and-truncate-de-multi-currency), [B-22](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-22-p2-visual--consistency-3-px-wide-daily-bars-with-a-hover-target-of-3-px).

#### Group B — Log List & Billing

- **Usable Log List** ([FLOW-07](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-2--reports-flow)): Usable height, a date per row or day groups, start–end and note, windowed rendering for long lists. [B-18](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-18-p1-interaction-cost--visual-log-list-250-px-nested-scroller-holds-9000-px-of-rows-rows-have-no-date-text-is-10-12-px), [B-15](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-15-p1-performance--motion-every-period-or-project-click-blocks-the-main-thread-for-03-22-s-dev-build).
- **One Billing View** ([FLOW-08](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-2--reports-flow)): One representation grouped by project, readable at 390 px, no "UNKNOWN" currency card. [B-05](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-05-p1-responsiveness-billing-table-is-cut-off-at-390px-duration-and-amount-columns-are-not-visible), [B-11](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-11-p2-sense-of-solution-billing-appears-three-times-and-an-unknown-currency-card), [B-12](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-12-p1-sense-of-solution-billing-table-has-no-project-column-rows-ambiguous-in-multi-project-scope).
- **Cheaper Log Correction** ([FLOW-12](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-2--reports-flow)): Correcting a log from the report takes fewer steps; the reason for the edit is prefilled with a default the user can change, so the audit trail stays complete (D2). [B-19](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-19-p1-interaction-cost-fix-a-wrong-log-found-in-the-report-costs-9-12-interactions-and-a-mandatory-free-text-reason). *Needs D2.*

#### Group C (Parallel Track) — Export & Print

- **Custom Range & Export Naming** ([FLOW-10](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-2--reports-flow)): The custom range is prefilled and validated; the export dialog and the file name state the period and scope. [B-20](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-20-p1-interaction-cost--consistency-custom-range-starts-empty-and-equal-to-all-needs-two-typed-dates-a-reversed-range-silently-empties-the-report), [B-21](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-21-p2-consistency--i18n-export-dialog-shows-the-raw-period-id-and-no-scope).
- **Accessible Export Dialog** ([FLOW-13](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-2--reports-flow)): Focus trap and radio-group semantics. [B-17](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-17-p2-a11y-export-modal-focus-escapes-the-dialog-and-the-format-list-is-7-separate-tab-stops).
- **Clean Print Document** ([FLOW-11](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-2--reports-flow)): No app chrome, card titles kept, resolved dates and scope printed. [B-24](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-24-p1-consistency--sense-of-solution-print-output-app-chrome-prints-card-titles-vanish-period-has-no-dates-or-project-irrelevant-cards-stay).

#### Group D — CLI Formats on `ReportDocument`

- **HTML and ODS on `ReportDocument`** ([CLIX-12](../reviews/cli-review-2026-11/README.md#phase-24---reports-flow-and-exporter-correctness), absorbs the Phase 22 "ODS" item and the legacy adapter removal; split into ODS port, HTML port and adapter removal after CLIX-13): Both formats read the document directly, ODS keeps the XLSX sheet structure, and `rows.rs` with `report_tree_adapter.rs` are deleted. Closes [RPT-01](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-01-p1-html-and-ods-fail-on-task-trees-of-depth-3-or-more-because-the-legacy-rows-double-count-nested-subtasks), [RPT-03](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-03-p1-ods-drops-task-less-project-time-so-its-rows-do-not-sum-to-the-total-row), [RPT-16](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-16-p3-legacy-adapter-computes-reporttreedtoentries-that-nothing-reads).
- **Table with Variant and Money** ([CLIX-13](../reviews/cli-review-2026-11/README.md#phase-24---reports-flow-and-exporter-correctness), absorbs the Phase 22 "CLI Billing View" item; split into renderer and billing columns): The terminal table renders from the document, honours `--variant`, shows per-currency amounts per project and in the totals line, keeps the subtask hierarchy with the parent name, derives shares from basis points and labels the task count honestly. Closes [RPT-02](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-02-p1---variant-summary-is-ignored-by-table-html-and-ods), [RPT-09](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-09-p2-the-default-table-shows-no-money-although-the-document-carries-billing), [RPT-10](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-10-p2-table-flattens-nested-subtasks-to-one-level-and-loses-the-parent-name), [RPT-11](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-11-p3-table-and-html-round-shares-as-f64-every-other-format-as-half-even-basis-points), [RPT-12](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-12-p3-duration-and-task-count-conventions-differ-by-format-and-are-undocumented) (label).
- **XLSX Conventions and Determinism** ([CLIX-14](../reviews/cli-review-2026-11/README.md#phase-24---reports-flow-and-exporter-correctness)): One task-amount convention, UTC-labelled time columns and fixed document properties so two exports are byte-identical. The XLSX and ODS files are opened once in Excel and LibreOffice and the result is recorded (the manual check open since PR #148). Closes [RPT-04](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-04-p1-xlsx-task-amount-is-cumulative-while-csv-json-and-xml-carry-the-direct-amount), [RPT-07](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-07-p2-xlsx-mixes-a-local-date-with-unlabelled-utc-startend), [RPT-08](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-08-p2-xlsx-bytes-differ-between-runs). *Needs OD-4.*
- **Cross-Format Consistency Test** ([CLIX-15](../reviews/cli-review-2026-11/README.md#phase-24---reports-flow-and-exporter-correctness), *moved* from Phase 22, Group C): Every format and variant yields the same totals, entry count, per-project sums and per-task amounts for one fixture. Verifies [RPT-02](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-02-p1---variant-summary-is-ignored-by-table-html-and-ods) and [RPT-04](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-04-p1-xlsx-task-amount-is-cumulative-while-csv-json-and-xml-carry-the-direct-amount).
- **Delivery Edge Cases** ([CLIX-16](../reviews/cli-review-2026-11/README.md#phase-24---reports-flow-and-exporter-correctness)): `report schema -o -` writes to stdout, the CSV flags are either ignored or rejected in envelope mode (documented either way), and the variant check runs before the table branch. Closes [RPT-13](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-13-p3-report---json---csv-delimiter-fails-although---format-is-ignored-in-machine-mode), [RPT-14](../reviews/cli-review-2026-11/findings-reports-and-exporters.md#rpt-14-p2-report-schema--o---writes-a-file-named--).

**Phase Gate:** At 1440 px, changing the scope and reading the result needs no scrolling and the clicked control stays in place; exports and printouts show the period dates and the project scope; the cross-format consistency test passes for every `oxy report` format and both variants; `report_tree_adapter.rs` and `rows.rs` no longer exist; a depth-4 task tree exports to HTML and ODS.

---

### Phase 25 — Time Tracking Flow: Timer, Tasks & Logs 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 23 (Groups C, D and G).
**Goal:** A keyboard-first entry chain from project to running timer in the GUI, on a layout that does not jump, and CLI commands that name what they did, find what the user meant and never need a copied UUID.

#### Group A — Stable Geometry & Clean Rows

- **Stable Geometry** ([FLOW-15](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-3--tasks-flow)): One banner height for idle, active and break; a symmetric Full ↔ Medium switch. [A-05](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-05--p1--motiontransition--startingstopping-the-timer-shifts-the-whole-project-sheet-by-9px), [A-22](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-22--p2--motiontransition--take-break-swaps-the-active-banner-for-a-taller-break-banner-the-whole-task-sheet-jumps-down-18px-and-back), [A-28](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-28--p1--motiontransition--layout-switch-full--medium-is-asymmetric-fullmedium-snaps-mediumfull-animates-the-frame-while-the-full-layout-is-already-rendered-inside-it).
- **Task Row & Header Cleanup** ([FLOW-16](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-3--tasks-flow)): One status concept, no `Entity #id` line, badge spacing, no "SELECT PROJECT" eyebrow above a selected project, compact stats, long names wrap. [A-03](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-03--p1--sense-of-solution--timer-start-produces-a-second-parallel-status-chip-and-raw-entity-id-debug-line-on-every-task), [A-04](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-04--p2--visual--in-progress-badge-glyph-collides-with-its-label-n-progress), [A-07](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-07--p1--sense-of-solution--task-stats-and-project-header-duplicate-the-same-number-three-times), [A-08](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-08--p2--consistency--eyebrow-select-project-is-shown-above-an-already-selected-project), [A-11](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-11--p2--i18nvisual--long-task-name-truncated-with--at-45-chars-although-the-row-has-free-width), [A-09](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-09--p1--interaction-cost--task-actions-billing--logs-rename-delete-are-icon-only-appear-only-on-hover-12px-low-contrast).

#### Group B — Keyboard-First Entry

- **Entry Chain** ([FLOW-14](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-3--tasks-flow)): Focus moves from a new project to the task input; the subtask input takes focus and accepts batch entry; a new task scrolls into view; Medium selects the created project and closes its form on Esc. [A-20](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-20--p1--interaction-cost--after-add-project-via-enter-focus-stays-in-the-project-input-the-next-natural-step-task-name-needs-a-pointer-click), [A-14](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-14--p1--interaction-cost--subtask-creation--subtask-opens-an-inline-form-but-focus-is-not-moved-to-its-input-and-enter-keeps-the-form-open), [A-31](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-31--p1--interaction-cost--a-newly-added-task-is-appended-below-the-fold-and-the-list-is-not-scrolled-to-it), [A-30](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-30--p1--interaction-cost--consistency--medium-creating-a-project-does-not-select-it-full-does-and-gives-no-confirmation), [A-06](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-06--p1--interaction-cost--a11y--medium-layout-esc-does-not-close-the-new-project-form-and-the-open-form-covers-the-task-list-so-start-buttons-cannot-be-clicked).

#### Group C — Responsive Pass

- **Responsive Pass** ([FLOW-17](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-3--tasks-flow), split per view): 1024 px sidebar, long project names, phone-width Full layout, subtask rows at 390 px, touch target sizes, Settings tables at 390 px, Medium tiles. [A-24](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-24--p1--responsiveness--full-layout-at-1024x768-sidebar-is-squeezed-so-project-names-are-cut-to-12-characters-and-the-add-new-project-button-overflows-its-card), [A-25](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-25--p1--responsiveness--visual--long-project-name-is-hard-clipped-no-ellipsis-in-the-medium-sheet-header-and-collides-with-total-in-full-all-themeslocalessizes), [A-16](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-16--p1--responsiveness--interaction-cost--phone-390px-full-the-projects-list-fills-the-first-screen-tasks-are-reached-only-after-scrolling-past-7-projects-110px-each), [A-17](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-17--p1--responsiveness--a11y--phone-medium-subtask-row-action-glyphs--clock-overlap-the-todo-chip-sticky-banner-hides-the-running-timer-card), [A-26](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-26--p2--responsiveness--phone-390-full-stat-card-labels-clipped-total-duration-total-tasks-completed-tasks-and-the-footer-license-link-overlaps-the-last-visible-tag-chip), [A-27](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-27--p2--a11y--responsiveness--interactive-targets-below-24px-wcag-258-minimum-on-the-tasks-screen-including-on-touch), [B-06](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-06-p1-responsiveness--interaction-cost-full-layout-on-a-phone-the-report-is-buried-under-the-whole-projects-sidebar), [C-29](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-29--p1--visual--responsiveness--medium-settings-quick-language-tiles-truncated-to-one-letter-status-banner-overlaps-timer-card--shots-g-med-1440-settings-g-med-390-settings), [C-32](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-32--p1--responsiveness--390x844-holidays-table-hides-editdelete-off-screen-headings-and-footer-clipped--expiout-shot-390-dark-settings-default), [C-15](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-15--p2--responsiveness--390x844-language-tile-label-truncated--prior-m3json). Runs after Groups A and B; measured at the medium text size, and FLOW-24 repeats the checks at small and large.

#### Group D — Decision-Dependent

- **Starter Templates Worth the Click** ([FLOW-18](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-3--tasks-flow)): Readable first-run cards; each template creates its project with two or three starter tasks (D4). [A-02](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-02--p1--visual--starter-template-cards-on-first-run-description-text-overlaps-the-neighbour-card), [A-35](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-35--p2--sense-of-solution--quick-starter-templates--launch-your-workflow-with-one-click-creates-only-an-empty-project-cards-give-no-readable-title-or-description). *Needs D4.*
- **Medium Layout Chrome** ([FLOW-19](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-3--tasks-flow)): Medium is the PWA phone layout (D1): it fills the window, and its chrome and tab bar are sized for a phone screen. [A-12](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-12--p1--responsiveness--medium-layout-at-1024px-renders-a-500px-column-docked-to-the-right-with-an-empty-500px-void-on-the-left), [A-13](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-13--p2--visual--medium-tab-bar-active-tab-pill-clipped-at-left-edge-labels-icon-only), [A-33](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-33--p2--sense-of-solution--responsiveness--medium-layout-leaves-42-of-the-window-for-tasks). *Needs D1.*

#### Group E — CLI Flow Messages & Lifecycle

- **Flow Messages** ([CLIX-17](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs), absorbs the former Phase 24, Group B item "Flow Messages", now Phase 30): Confirmations name the task and project instead of a UUID, `stop` names the task and its elapsed time, idle status is a sentence, and one duration format comes from `human_duration.rs`. Closes [TIM-04](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-04-p2-stop-and-status-messages-are-jargon-and-name-nothing), [TIM-05](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-05-p2-human-output-prints-uuids-instead-of-names), [TIM-12](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-12-p2-per-entry-durations-use-mmm-sss-while-totals-use-hhh-mmm).
- **Lifecycle Visibility** ([CLIX-18](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): `task ls` says how many completed or archived tasks are hidden, `task reopen`, `task restore` and `project restore` exist, and the completed-task error names the way back. Closes [TIM-06](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-06-p2-done-and-archived-tasks-vanish-without-a-hint-no-reopen-or-restore).
- **Project List and Rename Messages** ([CLIX-19](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): Active task counts with plural forms, a rename confirmation that names the changed fields, and an error that lists every accepted flag. Closes [TIM-07](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-07-p2-project-ls-counts-archived-tasks-and-prints-1-tasks), [TIM-10](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-10-p3-project-rename-with-billing-flags-says-only-updated-project-uuid-stale-error-text).
- **Deterministic Default Project** ([CLIX-20](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): `task add` without `-p` picks a defined project and says which. Closes [TIM-08](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-08-p2-default-project-for-task-add-is-the-first-row-of-an-unordered-query).
- **Entity Command Hygiene** ([CLIX-25](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): Same-project `task move` is an explicit no-op and the cascade is one transaction, colors are validated, and the dashboard lists every active session. Closes [TIM-09](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-09-p3-task-move-same-project-no-op-reports-success-cascade-is-not-atomic), [TIM-11](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-11-p3-project-color-is-never-validated), [TIM-13](../reviews/cli-review-2026-11/findings-timer-and-entities.md#tim-13-p3-a-dangling-active-log-fails-status---json-and-the-dashboard-the-dashboard-shows-one-session).

#### Group F — CLI Target Resolution & Log Ergonomics

- **Resolver Rules** ([CLIX-21](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): IDs match by prefix only, typo suggestions ignore case, strict mode returns candidates for an ambiguous name, and a bad selection re-prompts. Closes [RES-01](../reviews/cli-review-2026-11/findings-timer-and-entities.md#res-01-p2-lenient-resolver-matches-id-suffixes-and-id-substrings-before-names), [RES-02](../reviews/cli-review-2026-11/findings-timer-and-entities.md#res-02-p2-strict-mode-reports-an-ambiguous-name-as-not-found-with-no-candidates), [RES-03](../reviews/cli-review-2026-11/findings-timer-and-entities.md#res-03-p2-typo-suggestion-compares-a-lowercased-target-with-original-case-names), [RES-04](../reviews/cli-review-2026-11/findings-timer-and-entities.md#res-04-p3-a-non-numeric-answer-to-the-selection-prompt-cancels-instead-of-re-asking).
- **Log Targets by Prefix and `last`** ([CLIX-22](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): `log edit` and `log rm` accept a unique 8+ character prefix and `last`. Closes [LOG-07](../reviews/cli-review-2026-11/findings-time-logs.md#log-07-p2-log-ids-must-be-typed-in-full-the-prompt-shows-a-prefix-the-command-rejects).
- **Log List in the Resolved Zone** ([CLIX-23](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): Human rows show local time with an offset; machine timestamps are whole-second `Z` instants. Closes [LOG-05](../reviews/cli-review-2026-11/findings-time-logs.md#log-05-p2-log-ls-prints-utc-without-a-zone-marker-json-timestamps-mix-formats).
- **Bounded Durations** ([CLIX-24](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): Checked arithmetic and an upper bound in the duration parser. Closes [LOG-08](../reviews/cli-review-2026-11/findings-time-logs.md#log-08-p2-huge-durations-overflow-and-panic).
- **Active-Log and Overlap Queries** ([CLIX-26](../reviews/cli-review-2026-11/README.md#phase-25---time-tracking-flow-timer-tasks-and-logs)): Repository queries for active logs and overlap-by-window replace the full-table scans in `status --json`, the dashboard, `validate_time_log` and `log ls`; the resolver loads once per command. Closes [ARC-06](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-06-p2-status---json-and-the-dashboard-scan-the-whole-time-log-table), [ARC-07](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-07-p2-full-table-scans-in-validate_time_log-log-ls-the-resolver-and-project-ls).

**Phase Gate:** Creating a project, a task and a subtask and starting the timer works by keyboard alone without a layout jump; no text is clipped at 390, 1024 and 1440 px; the hands-on CLI session replays with every confirmation naming the entity, no UUID required for `log edit`/`log rm`, and `oxy status` readable without a second command.

---

### Phase 26 — CLI Machine Contract Hardening 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 23 (Group C), Phase 25 (Group E, for the message texts that `-q` suppresses).
**Goal:** Every `oxy` command behaves the same way for a script as for a person: `-q` works everywhere, error codes and remediation match the cause, and nothing decorative lands in captured output.

#### Group A — Script-Safe Output

- **`-q` for Every Command** ([CLIX-27](../reviews/cli-review-2026-11/README.md#phase-26---cli-machine-contract-hardening)): `stop`, `status`, `today`, the dashboard and the subsystem commands honour `-q`, and `cli_quiet_mode_test.rs` covers all of them on the real binary. Closes [MCH-01](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-01-p1--q-is-ignored-by-stop-status-today-the-dashboard-config-sink-mask-db-and-doctor). *Needs OD-9.*
- **Undecorated Captured Values** ([CLIX-31](../reviews/cli-review-2026-11/README.md#phase-26---cli-machine-contract-hardening)): `config get`, receipts and `-q` output carry no prefix; decoration appears only on a TTY without `NO_COLOR`, through the existing `detect_decoration`. Closes [MCH-03](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-03-p2-every-human-success-line-is-prefixed-with-a-check-mark-including-captured-values).

#### Group B — Error Classes & Remediation

- **Remediation per Error Class** ([CLIX-28](../reviews/cli-review-2026-11/README.md#phase-26---cli-machine-contract-hardening)): Business errors, a missing database file and mask errors each get advice that matches the cause. Closes [MCH-02](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-02-p1-remediation-text-is-wrong-for-business-errors-and-for-a-missing-database-file).
- **Error Classification** ([CLIX-29](../reviews/cli-review-2026-11/README.md#phase-26---cli-machine-contract-hardening)): Path resolution failures are `STO_SQLITE_INIT`, the `db restore` source code is decided, and `doctor`/`sink test` failures are structured envelopes instead of JSON inside `technical`. Closes [MCH-05](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-05-p2-error-classification-gaps-path-resolution-db-restore-source-doctor-and-sink-test-failures).
- **Machine Mode from Parsed Flags** ([CLIX-30](../reviews/cli-review-2026-11/README.md#phase-26---cli-machine-contract-hardening)): Machine mode comes from the parsed flags instead of an argv scan, a missing subcommand produces an envelope, and human-mode clap errors use the oxy banner and did-you-mean format. Closes [MCH-04](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-04-p2-machine-mode-is-detected-by-scanning-every-argv-token-a-missing-subcommand-prints-clap-text-in-machine-mode), [MCH-06](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-06-p2-human-mode-clap-errors-and-oxy-errors-use-two-different-formats).
- **Typed Resolver Storage Errors** ([CLIX-34](../reviews/cli-review-2026-11/README.md#phase-26---cli-machine-contract-hardening)): `ResolveError` carries the `PersistenceError`, so initialization and constraint failures keep their codes. Closes [ARC-04](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-04-p2-resolver-storage-errors-are-stringly-typed-and-always-become-sto_sqlite_query).

#### Group C — Envelope Payloads

- **Names in `oxy.log.list`** ([CLIX-32](../reviews/cli-review-2026-11/README.md#phase-26---cli-machine-contract-hardening)): Items carry `taskName` and `projectName`. Closes [MCH-07](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-07-p2-log-ls---json-carries-ids-only-no-task-or-project-names).
- **One Envelope Convention** ([CLIX-33](../reviews/cli-review-2026-11/README.md#phase-26---cli-machine-contract-hardening)): Error envelope casing, the `report schema` export envelope, the `start`/`today` payload identities and `ENG_TIMER_ACTIVE` are settled in one breaking change before `1.16.0`. Closes [MCH-08](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-08-p2-error-envelope-keys-are-snake_case-report-schema--o---machine-is-not-an-envelope), [MCH-09](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-09-p3-oxy-today---json-wraps-a-document-that-carries-its-own-schema-start-without-a-target-emits-oxystatus), [MCH-11](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-11-p3-eng_timer_active-is-declared-and-documented-but-never-emitted). *Needs OD-7.*

**Phase Gate:** `cli_quiet_mode_test.rs` and `cli_json_contract_test.rs` cover every command on the real binary; for each error class one subprocess test asserts code, exit code and remediation; `oxy config get cli_machine_locale | cat` prints exactly `en`.

---

### Phase 27 — In-App CLI & Sandbox Parity 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 25 (Group E, message texts), Phase 26 (envelope conventions).
**Goal:** The in-app terminal accepts what the native binary accepts, says what the native binary says, and the parity harness proves it against the real binary.

OD-10 decides whether CLIX-37 and CLIX-40 patch the sandbox mirrors or pull the sandbox delegation to the Engine (Phase 34, Group C) forward for timer operations and metrics. Until it is answered, the items stay as written.

#### Group A — Input Routing & Validation

- **Global Flags in the Sandbox** ([CLIX-35](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity)): Leading global flags are routed and the short `-j`/`-m`/`-q` forms are honoured. Closes [SBX-01](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-01-p1-leading-global-flags-are-not-routed-in-the-sandbox), [SBX-02](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-02-p2-short--j---m-are-parsed-but-never-honoured).
- **Sandbox Validation Parity** ([CLIX-36](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity)): `log add` grammar and flags, project rename, task rate parsing and the parent/project rule match the native binary. Closes [SBX-03](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-03-p2-sandbox-log-add-invents-a-30-minute-default-turns-an-invalid-duration-into-0-s-and-ignores---from---to---note), [SBX-06](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-06-p2-sandbox-accepts-an-empty-project-rename-any-task-rate-string-and-a-parentproject-mismatch).
- **Honest "Not in Sandbox"** ([CLIX-38](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity)): Unmirrored commands get a dedicated error with a stable code instead of "Unknown command". Closes [SBX-05](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-05-p2-missing-sandbox-commands-fall-through-to-unknown-command).
- **Explicit `--db` in the In-App Terminal** ([CLIX-51](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity)): Desktop live mode rejects a non-existent `--db` path like the native binary instead of creating an empty database. Closes [SBX-13](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-13-p2-desktop-live-mode-creates-a-new-empty-database-for-a-mistyped---db-path).

#### Group B — Metrics, Help & Messages

- **Sandbox Metrics** ([CLIX-37](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity)): Today, week and subtask totals are correct. Closes [SBX-04](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-04-p2-sandbox-metrics-today-and-this-week-totals-equal-all-time-task-totals-exclude-subtasks). *Needs OD-10.*
- **Help and Legacy Commands** ([CLIX-39](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity)): In-app help reflects the active backend; the legacy browser commands use the user's zone for "today", fail `stop all` on idle and show full log dates. Closes [SBX-08](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-08-p2-desktop-in-app-help-lists-legacy-commands-that-the-native-parser-rejects), [SBX-10](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-10-p2-legacy-browser-commands-utc-today-stop-all-succeeds-on-idle-truncated-log-dates).
- **Failed Timer Commands Report the Failure**: In live mode, `start`, `stop` and `switch` print their success line even when the Engine rejects the operation, because the UI action runner swallows the error. The in-app terminal reports the Engine error instead. Found while fixing the in-app `switch` race (PR #155).
- **Mirrored Messages** ([CLIX-40](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity)): Sandbox flow messages use the native constants after CLIX-17, and one table renderer draws the sandbox lists. Closes [SBX-07](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-07-p2-human-text-diverges-from-the-native-binary-for-every-flow-command), [SBX-12](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-12-p3-sandbox-project-list-footer-has-four-columns-the-header-three). *Needs OD-10.*

#### Group C — Parity Proof & Layering

- **Parity Harness on the Real Binary** ([CLIX-41](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity), split into harness and fixtures): Machine-mode fixture rows run through a subprocess of `oxy` and through the sandbox, comparing envelope data; fixtures cover the missing domains and the count in `CLI.md` is corrected. Closes [SBX-09](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-09-p2-parity-harness-compares-nothing-with-the-native-binary-and-misses-whole-domains).
- **Resolver Layering** ([CLIX-42](../reviews/cli-review-2026-11/README.md#phase-27---in-app-cli-and-sandbox-parity)): Shared CLI envelope helpers leave the sandbox router. Closes [SBX-11](../reviews/cli-review-2026-11/findings-in-app-cli-and-parity.md#sbx-11-p3-entityresolverts-depends-on-the-sandbox-router).

**Phase Gate:** Every parity fixture row passes against both the sandbox and the real binary; `--json start` typed into the in-app terminal returns an `oxy.start` envelope in both modes; no in-app help line names a command the active backend rejects.

---

### Phase 28 — Shell & Subsystem Truthfulness 🚧 (In Progress)

**Cards:** not written yet.

**Goal:** The browser app and the CLI promise only what they do: no false health, no dead flags, no desktop-only wording in the browser, tabs and Settings speak one language, motion and scale follow the user's preferences, and `CLI.md` matches the parser.

#### Group A (Parallel Track) — Truthful Copy

- **Runtime-Aware Copy** ([FLOW-20](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency)): No Rust, SQLite, tray or daemon wording, no dead footer link, no false shortcut tiles or Manual title in the browser; the status banner and the "Registered today" value are correct. [C-02](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-02--p1--stale-content--sense-of-solution--manual-tab-shortcut-card-describes-desktop-tray-behaviour-in-the-browser--prior-1440-light-manual-expanded), [C-03](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-03--p2--stale-content--manual-tab-title-and-subtitle-promise-content-that-is-not-there-section-numbering-starts-at-ii--prior-1440-light-manual-expanded), [C-05](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-05--p1--stale-content--sense-of-solution--browser-runtime-still-advertises-native-stack--prior-all-shots), [C-18](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-18--p1--stale-content--manual-tab-hides-the-compilation-guide-in-the-browser-so-the-titledescription-describe-a-page-that-does-not-exist-here--code-manualtabtsx), [C-19](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-19--p1--stale-content--shortcut-card-is-not-capability-gated-except-cli-row--code-keyboardshortcutscardtsx29-52), [C-25](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-25--p1--sense-of-solution--dead-end--footer-database-management-link-does-nothing-in-the-browser--expeout-shots-e-db-link), [B-09](../reviews/ui-ux-flow-audit-2026-11/audit-b-reports.md#b-09-p2-data-correctness-registered-today-in-the-timer-banner-is-not-todays-time).
- **One Version Number** ([FLOW-21](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency)): One version in the header; Credits content and versions in one place. [C-04](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-04--p1--consistency--stale-content--three-different-version-numbers--prior-all-shots-header-1440-light-settings-expanded), [C-22](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-22--p2--sense-of-solution--credits-tab-content-is-personal-copy-partly-inaccurate-for-the-browser--code-creditstabtsx10-screenshot-1440-light-credits-expanded).
- **Documentation Drift** ([FLOW-28](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency)): User guide themes and paths, CHANGELOG release headings, the locale count in the manifesto. [C-21](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-21--p2--stale-content--user-guide-and-readme-disagree-with-the-real-ui--docs-vs-ui).

#### Group B (Parallel Track) — Header, Settings & Preferences

- **Locale-Independent Header** ([FLOW-23](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency)): Header geometry does not depend on the locale; language has one home; layout and text size are named distinctly; each tab label equals its view heading. [C-13](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-13--p1--motion--layout-shift--switching-language-moves-header-and-tab-bar--prior-expdout), [C-14](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-14--p2--sense-of-solution--language-can-be-set-in-three-places--prior-1440-light-settings-expanded), [C-24](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-24--p2--a11y--i18n--consistency--header-controls-naming-and-accessible-names--expeout-header-buttons), [C-27](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-27--p2--i18n--leftovers-and-naming-drift-across-locales-expfout).
- **Settings Polish** ([FLOW-27](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency)): Headings without jargon, card order and default expansion, the hours-limit field, translation key validation, the import error message, no toast for changes that are already visible. [C-06](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-06--p2--consistency--visual--duplicate-and-developer-jargon-headings-in-settings--prior-1440-light-settings-expanded), [C-07](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-07--p2--sense-of-solution--order-of-settings-cards-reset-separated-from-backup--prior-1440-light-settings-expanded), [C-08](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-08--p1--interaction--validation--auto-stop-hours-field-max-not-enforced-clearing-snaps-to-1--prior-expa2out), [C-09](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-09--p1--interaction--validation-feedback--invalid-backup-file-generic-message-stays-on-screen--prior-expcout), [C-10](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-10--p2--consistency--custom-translation-editor-accepts-unknown-keys-silently--prior-expcout), [C-30](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-30--p2--interaction-cost--consistency--needless-confirmation-toast-for-an-instant-visible-change--expg2out), [C-33](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-33--p2--consistency--default-expansion-state-of-settings-cards-is-arbitrary--expiout).
- **Reduced Motion** ([FLOW-25](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency)): `prefers-reduced-motion` is honoured. [A-29](../reviews/ui-ux-flow-audit-2026-11/audit-a-tasks-and-shell.md#a-29--p2--a11y--motion--prefers-reduced-motion-reduce-is-not-honoured-by-the-pulseping-indicators), [C-12](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-12--p2--a11y--motion--prefers-reduced-motion-is-not-honoured-by-the-active-tab-icon--prior-expdout).

#### Group C — Reach & Install

- **Everything Reachable in Medium** ([FLOW-22](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency)): Backup is a regular tab in the Medium layout; Manual, Credits and other secondary destinations are icon-only buttons with an accessible name and a tooltip on hover, keyboard focus and long press (D1). [C-28](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-28--p1--sense-of-solution--dead-end--medium-layout-cannot-reach-backup-manual-credits-versions-or-reset--expg3out-shots-g-med-), [C-23](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-23--p2--consistency--medium-layout-exposes-only-tasks--reports--settings--code-navigationts). *Needs D1.*
- **Discoverable PWA Install** ([FLOW-26](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency)): The app offers installation where the browser supports it. [C-20](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-20--p1--stale-content--pwa-nothing-tells-the-user-how-to-install-it--code-appbrowsertsx16-platformcapabilitiescontextts12), [C-26](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-26--p1--stale-content--pwa-install-not-discoverable-supports-c-20).

#### Group D — Scale

- **Text and Icon Size Scales the Whole UI** ([FLOW-24](../reviews/ui-ux-flow-audit-2026-11/README.md#wave-4--shell-truthfulness-and-tab-currency), token audit, split before dispatch): Not only the tab bar. [C-31](../reviews/ui-ux-flow-audit-2026-11/audit-c-settings-and-tab-currency.md#c-31--p1--consistency--sense-of-solution--text-and-icon-size-control-only-scales-the-tab-bar-not-the-settings-content--expjout-shots-h-text-large-settings). Repeats the FLOW-17 checks at the small and large sizes.

#### Group E (Parallel Track) — CLI Subsystem Truthfulness

- **Honest `sink test`** ([CLIX-43](../reviews/cli-review-2026-11/README.md#phase-28---shell-and-subsystem-truthfulness)): A webhook check says "syntax only, not contacted" without a healthy badge, and the CSV check has no side effects. Closes [SUB-03](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-03-p1-sink-test-calls-a-webhook-healthy-after-checking-only-the-url-prefix), [SUB-10](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-10-p3-csv-sink-test-creates-the-directory-as-a-side-effect).
- **No Dead `doctor --fix`** ([CLIX-44](../reviews/cli-review-2026-11/README.md#phase-28---shell-and-subsystem-truthfulness)): The flag is removed, or hidden until the recovery manager (Phase 43) implements it. Closes [SUB-04](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-04-p2-doctor---fix-is-accepted-and-never-read). *Needs OD-6.*
- **Config Key Registry** ([CLIX-45](../reviews/cli-review-2026-11/README.md#phase-28---shell-and-subsystem-truthfulness)): `config set` validates against a registry of known keys with per-key validation; the registry also marks the secret keys that CLIX-06 masks. Closes [SUB-06](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-06-p2-config-set-accepts-any-key). *Needs OD-8.*
- **Mask Hardening** ([CLIX-46](../reviews/cli-review-2026-11/README.md#phase-28---shell-and-subsystem-truthfulness)): Mask expansion shares the global flag list with clap, built-in names are reserved, and `$10` tokens expand correctly. Closes [SUB-07](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-07-p2-mask-expansion-drops---tz-and---exact-and-treats-the---tz-value-as-an-alias-or-positional), [SUB-08](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-08-p2-a-mask-named-like-a-built-in-command-shadows-it), [SUB-09](../reviews/cli-review-2026-11/findings-subsystems-and-security.md#sub-09-p3-1-is-replaced-inside-10).

#### Group F — CLI Contract Documentation

- (delivered) **`CLI.md` Rebuilt from the Drift Checklist** ([CLIX-47](../reviews/cli-review-2026-11/README.md#phase-28---shell-and-subsystem-truthfulness), delivered with the review): Every DOC row fixed, added or marked as a known defect, including the note that `cli_machine_locale` changes no output until Phase 33. Closes [DOC-01..DOC-65](../reviews/cli-review-2026-11/findings-docs-drift.md), [MCH-10](../reviews/cli-review-2026-11/findings-machine-contract.md#mch-10-p3-cli_machine_locale-is-validated-and-stored-but-changes-no-output).

**Phase Gate:** In the browser runtime no text mentions Rust, SQLite, the tray or the daemon; every tab label equals its view heading; Backup, Manual and Credits are reachable from every layout; reduced motion turns transitions off; the large text size scales every view; `oxy sink test` never says healthy for an uncontacted endpoint; after the phase's fixes, every command, flag and alias in `oxy --help` still appears in `CLI.md` and nothing in `CLI.md` is missing from the parser.

---

### v1.16 Program — continued (Phases 29–33)

The remaining v1.16 feature work, numbered after the Stabilization & Flow Program; the `1.16.0` release gate in the program header above applies.

---

### Phase 29 — Human-Readable Reports 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 20, Phase 22 (Group A).
**Goal:** Client-ready reports in the user's language, generated from the same document as the data formats.

#### Group A — Shared Translations in Rust

- **Rust Translator over Shared Dictionaries**: The native CLI reads the 10-locale dictionaries in `src/common/i18n/dictionaries/`, with a completeness test for every key used in Rust.

#### Group B — Layout & Formats

- **Shared Report Layout & SVG Charts**: One layout model and a generated SVG chart set, keys added to the `report` domain in all 10 locales.
- **Markdown**, **Print-Ready HTML**, **DOCX** and **ODT** (ODT conditional on the format decision recorded in the CLI reports plan).
- **`--lang` for Locale-Dependent Formats** (*moved* from Phase 22, Group A): The registry already marks which formats depend on the locale; `--lang` selects it for them.
- **Entries & Notes Switches**: `--entries` and `--no-notes` for the human formats.

**Phase Gate:** Golden tests pass, and the files open in Word and LibreOffice without warnings (manual check).

---

### Phase 30 — Terminal Output 🚧 (In Progress)

**Cards:** not written yet.

**Depends on:** Phase 19. Can run in parallel with Phase 29.

**Goal:** Human terminal output renders through one shared layer: readable tables, one duration format, decoration only on a TTY without `NO_COLOR`, and lists and help that show what commands accept.

**Phase Gate:** The shared table renderer, human duration format and decoration detection drive the terminal handlers; `oxy project ls` shows rates; `oxy --help` shows examples and separates global flags.

#### Group A — Rendering

- (delivered) **Table Renderer & Decoration Detection**: Shared table renderer, human duration format, TTY and `NO_COLOR` detection.

#### Group B — Messages & Help

- **Flow Messages**: Consistent `start` / `stop` / `status` messages, short IDs and no decorative symbols in lists. *Moved* to Phase 25 (CLIX-17).
- **Lists & Help**: `project ls` with rates, help with examples and separated global flags.

---

### Phase 31 — Pipeline Readiness 🚧 (In Progress)

**Cards:** not written yet.

**Depends on:** Phase 19, Phase 22, Phase 24 (CLIX-14, deterministic XLSX bytes).
**Goal:** Reports can be generated unattended and consumed by other programs.

#### Group A — Safe Inputs

- (delivered) **No Silent Database Creation** (*delivered early* with Phase 19): An explicit `--db` path must exist.
- (delivered) **Strict Machine Resolution** (*delivered early* with Phase 19): Machine mode and `--exact` resolve targets only by exact ID, a unique ID prefix of at least 8 characters or an exact name.

#### Group B — Deterministic Outputs

- **Empty Period Output**: A correct, well-formed result for an empty period in every format.
- **Content Hash & Export Metadata**: Deterministic output with a `contentHash`, and export metadata on stdout when writing to a file.
- **Predictable File Names**: `--output-dir` with documented file names.
- **Pipeline Documentation**: A "reports in pipelines" guide and a column dictionary.

**Phase Gate:** The pipeline contract test passes on the real binary without a TTY and with stdin closed.

---

### Phase 32 — Browser Export Parity 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 20 (Group B), Phase 22, Phase 29.

**Goal:** Browser exports use the same canonical report document and generated types as the native CLI, with any missing formats or intended differences documented.

**Phase Gate:** Browser exporters consume the generated `ReportDocument` bindings instead of local report shapes; every format the browser lacks is either implemented or listed as an intended difference in `CLI.md`.

#### Group A — Exporters on the Shared Model

- **TypeScript Exporters on `ReportDocument`**: Browser exporters consume the generated bindings instead of their own report shapes.
- **Missing Formats or Documented Differences**: Add the formats the browser lacks, or list the intended differences in `CLI.md`.

---

### Phase 33 — Terminal & Error Localization 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 29 (Group A), Phase 30.

**Goal:** Human terminal output and the error `user` layer speak the user's language, while machine output stays deterministic and independent of language.

#### Group A — Localized Output

- **Localized Terminal Messages**: Lists, confirmations and the dashboard read their text from the `cli` domain.
- **Localized Error User Layer**: A genuinely localized `user` layer in the error envelope; `cli_machine_locale` is removed or merged with `cli_locale`.
- **clap Help Decision**: Decide whether clap help is translated, and document it.

**Phase Gate:** `oxy --lang pl` prints Polish messages for humans, while `--json` stdout is byte-identical for `--lang pl` and `--lang en`.

---

### Phase 34 — Engine Parity, CLI Modularity & Structural Hygiene 🚧 (Planned)

**Cards:** not written yet.

**Goal:** Remove architecture debt identified by reviewing the codebase at `62877c4` without changing user-visible behavior: extract the CLI crate, route validation and sandbox logic through the Engine, and bring source files within the project limits.

**Phase Gate:** The CLI builds as a standalone crate; validation and sandbox timer and metrics operations go through the Engine; no production `unwrap()` remains; files meet the [File length](./LIMITS.md#file-length) thresholds; one logical webhook dispatch path is documented in `ENGINEERING.md`; the full test suites and architecture checks pass.

Architecture debt identified by reviewing the codebase at `62877c4`. Each group is an architecture change and must be approved separately from feature work (see `AGENTS.md`, Refactoring scope).

#### Group A (Parallel Track) — CLI Crate Extraction (moved from Phase 10)

- **CLI Crate Extraction**: Move the CLI into a standalone crate (`crates/oxy-cli`).

#### Group B (Parallel Track) — Engine Parity: Validation

- **Native Validation via IPC**: `TauriValidationEngine` currently delegates to the browser implementation in `@plugins/engine/validation`. Route validation through `src-tauri/src/engine/validation.rs` via Tauri commands and confirm the cross-runtime parity matrix covers it.

#### Group C (Parallel Track) — Sandbox Delegation to Engine

- **Sandbox Engine Delegation**: `sandboxTimerOps`, `sandboxTaskOps`, `sandboxProjectOps` and `sandboxMetricsCalculator.ts` re-implement timer and metrics logic. Delegate to `IEngine` so each runtime keeps a single implementation. The v1.16 program (Phases 19–33) added further sandbox mirrors (envelopes, quiet output, `log rm`, period flags, error details) and a browser report engine (`EnginePlugin.buildReport`) that this delegation should reuse; until then, new sandbox copies are limited to what the parity matrix requires. OD-10 in the [CLI review](../reviews/cli-review-2026-11/README.md#owner-decisions-needed) may pull this item forward into Phase 27 for timer operations and metrics.

#### Group D (Parallel Track) — Structural Hygiene

- **File Length Decomposition**: Split files above the [File length](./LIMITS.md#file-length) warning threshold: `DataTableViewer.tsx` (758), `ActiveTimerBanner.tsx` (376), `useTauriWindow.ts` (315), `MediumProjectSelector.tsx` (303), `sandboxEmulatorStore.ts` (344), and Rust `error/cli_error.rs` (404), `resolver/entity_resolver.rs` (382). Done for the CLI handlers: `task_handler`, `flow_handler` and `log_handler` are directory modules with files of at most ~210 lines, and `report_handler.rs` dropped to 142 lines after Phase 20 moved report figures into the Engine; `task_handler::handle` (~77 lines) still exceeds the thin-dispatcher guideline.
- **Production unwrap Removal**: Replace the six `.unwrap()` calls in production Rust code (`app/builder.rs`, `engine/metrics/computed.rs`, `workflows/daemon.rs`, `cli/resolver/prompter.rs`, `cli/resolver/entity_resolver.rs`) with typed error handling.
- **CLI Structural Hygiene** ([CLIX-48](../reviews/cli-review-2026-11/README.md#phase-34---engine-parity-cli-modularity-and-structural-hygiene-structural-after-the-fix-program), split per module): Dead code deleted, one home per constant, user-facing strings in `constants.rs`, `cli_error.rs`, `entity_resolver.rs`, `xml.rs`, `sheets.rs` and the HTML template split along responsibilities, no `unwrap()` or `MockPrompter` in production. Overlaps the two items above; whichever lands first closes the shared files. Closes [ARC-01](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-01-p2-thirteen-production-files-over-300-loc-eight-in-cli-scope), [ARC-02](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-02-p2-dead-code-in-exporters-formatters-constants-and-the-error-codes), [ARC-03](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-03-p2-duplicated-constants-and-inline-user-facing-literals), [ARC-05](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-05-p3-unwrap-in-production-resolver-and-prompter-code-a-test-double-lives-in-production).
- **Shared Clamping Module** ([CLIX-49](../reviews/cli-review-2026-11/README.md#phase-34---engine-parity-cli-modularity-and-structural-hygiene-structural-after-the-fix-program)): `clamping.ts` moves to `src/common/engine/metrics/`. Closes [ARC-08](../reviews/cli-review-2026-11/findings-architecture-and-tests.md#arc-08-p2-browser-follow-ups-clampingts-location-and-getdefaultratecents-swallowing-errors) (location part).

#### Group E (Parallel Track) — Webhook Dispatch Verification

- **Single Webhook Dispatch Path**: Audit the TypeScript WebhookDispatcher, native Tauri/CLI sink paths and Browser queue adapters. Select one logical dispatch contract and document runtime-specific adapters in ENGINEERING.md; Phase 39 must build on this decision rather than introduce a second dispatcher.

---

### Phase 35 — Native CLI → Desktop Reactive State Propagation 🚧 (Planned)

**Cards:** not written yet.

**Goal:** Changes made by an external oxy CLI process become visible immediately in every relevant Tauri window, without polling and without coupling the CLI to Tauri GUI APIs.

#### Group A — Outbound Event Contract & IPC Transport

- **Typed State-Change Contract**: Define a versioned, typed notification contract for successful CLI operations. Include the operation/source, affected entity types and IDs, and a revision or equivalent ordering information where available. Treat notifications as state invalidation signals, not as authoritative copies of application state.
- **CLI → Desktop IPC**: Add an outbound IPC client for the standalone CLI and a receiver owned by the Tauri runtime. Select the transport after checking the existing runtime and platform constraints; preserve the CLI's strict isolation from Tauri GUI types (tauri_isolation_test.rs).
- **Commit-Before-Notify Semantics**: Publish a notification only after the corresponding persistence transaction succeeds. Failed operations and rolled-back transactions must never produce success notifications.
- **Shared Operation Path**: Keep CLI, in-app terminal and GUI actions on the existing native Engine / command path. Where an operation is exposed through more than one interface, reuse the same operation implementation rather than creating CLI-specific or GUI-specific business logic.
- **Local IPC Safeguards**: Restrict the local endpoint to the current user/session, validate incoming messages, handle unavailable or restarting GUI instances, and avoid exposing arbitrary command execution through the notification channel.

#### Group B — Reactive Tauri → React Synchronization

- **Tauri Event Forwarding**: Translate accepted IPC notifications into typed Tauri events and deliver them to all relevant windows, including the main window and Compact Timer.
- **React State Refresh**: Subscribe through the runtime-specific integration and refresh the affected data using the existing data lifecycle (DataContext / targeted refresh mechanisms). Do not make event payloads a second source of truth.
- **In-App CLI Alignment**: Align the existing cli_execute → DataContext.refreshData() flow with the same state-change semantics, avoiding duplicate refreshes or parallel event systems.
- **Delivery Resilience**: Handle duplicate, delayed and missed notifications safely. Reconcile from persisted state after reconnect/startup; do not rely on event delivery as durable storage.
- **SQLite Watcher Boundary**: Keep database/WAL observation, if needed, as a narrowly scoped recovery mechanism rather than the primary application event bus.

#### Group C — Verification & Architecture Guardrails

- **IPC Contract Tests**: Cover serialization, validation, unsupported versions, malformed messages, unavailable receivers and transport failures.
- **Process Integration Tests**: Execute the compiled oxy process against a temporary database while the Tauri-side receiver is active; verify that a committed change reaches the GUI and a failed operation does not.
- **Multi-Window E2E**: Verify synchronization in the main window and Compact Timer, including timer start/stop/switch and project/task changes.
- **Architecture Tests**: Enforce that CLI, Engine and Persistence remain free of Tauri GUI dependencies and that notifications are emitted only from the appropriate post-commit boundary.
- **Error & Logging Coverage**: Use the existing typed error contracts and currently supported diagnostics; distinguish expected operational failures from infrastructure failures. Phase 38 later standardizes native Rust handling and logging without blocking this phase. Never silently discard an error.

**Phase Gate:** An external CLI operation updates the running Desktop UI reactively; CLI behavior remains correct when Desktop is closed or IPC is unavailable; all relevant tests and architecture rules pass.

---

### Phase 36 — Native MCP for CLI & Desktop + Generated Contracts 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 35.  
**Goal:** Expose the native TimeLog capabilities to AI agents through one consistent MCP interface, usable with the standalone CLI and the Desktop runtime, without duplicating business logic.

#### Group A — Canonical MCP Contracts & TypeScript Bindings

- **MCP Contract Source of Truth**: Define typed MCP tool inputs, outputs, resource payloads and error envelopes in the native contract layer. Keep contracts separate from Engine and Persistence implementation details.
- **Generated TypeScript Bindings**: Export the contract types into src/bindings/ using the existing ts-rs binding pipeline. Generated files are never edited manually.
- **JSON Schema Generation**: Generate JSON Schemas for MCP inputs and outputs from the same contract definitions (e.g. via schemars), so Rust and TypeScript adapters do not maintain separate handwritten schemas. Started in Phase 21: the `schemars` generator already produces the committed schemas of `oxy.report` v2 and the CLI envelope (`schemas/json/`) with a drift test; MCP contracts extend the same pipeline.
- **Build & CI Integration**: Extend the existing binding-generation workflow to produce and verify MCP contract artifacts. CI must fail when generated bindings/schemas are stale or differ from the committed output.
- **Contract Compatibility Tests**: Verify required/optional fields, enum values, nullability, serialization and schema compatibility across Rust and TypeScript.

#### Group B — Native MCP Server & CLI Entry Point

- **MCP Server Lifecycle**: Add an oxy mcp entry point using the native Rust MCP SDK (e.g. rmcp) and stdio transport, with clean separation between protocol handling and application operations.
- **Tool Surface**: Expose a deliberately small set of typed, atomic operations for timer/session control, project/task management and reporting. Finalize exact tool names and parameters during discovery against the existing CLI and Engine contracts.
- **Read-Only Resources**: Expose useful contextual resources (for example, active session/state and project/task structure) without leaking persistence internals.
- **Shared Execution Path**: MCP tools must invoke the same native operations used by oxy CLI and Desktop commands. Do not implement a second timer/task engine, shell out to arbitrary CLI strings, or expose a generic raw-command execution tool.
- **Typed MCP Errors**: Map existing typed CLI, Engine and Persistence failures into stable MCP error categories and structured messages. Preserve the distinction between invalid user actions, missing entities, business conflicts and infrastructure failures.
- **Observability**: Log tool invocation outcomes and unexpected failures with operation/source context; never swallow errors or return raw internal error details as the public contract.

#### Group C — Desktop Compatibility, Safety & Verification

- **Desktop State Propagation**: When an MCP operation changes native state while Desktop is running, reuse the Phase 35 notification path so all relevant windows refresh through the normal React data lifecycle.
- **Local Access & Safeguards**: Define local process access, tool permissions and confirmation requirements for destructive or historical-data operations. Reuse existing Time Safeguards; do not let MCP bypass them.
- **Protocol Tests**: Cover MCP initialization, stdio request/response flow, tool discovery/calls, resources, malformed arguments, unsupported methods and graceful shutdown.
- **Behavioral Parity**: Verify that equivalent CLI, MCP and Desktop operations produce the same persisted state and domain outcomes.
- **Failure-Path Tests**: Verify typed error mapping, logging, transaction rollback and absence of success notifications after failed operations.
- **Documentation & Agent Setup**: Document oxy mcp invocation, supported tools/resources, permissions, configuration examples and troubleshooting in the CLI/MCP documentation.

**Phase Gate:** An external MCP client can discover and invoke the supported native tools with Desktop either open or closed; Desktop reflects successful changes reactively; generated contracts are current and all protocol, parity, security and error-path tests pass.

---

### Phase 37 — PWA WebMCP Adapter & Browser Agent Integration 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 36 contract definitions.  
**Goal:** Expose the supported TimeLog capabilities to browser-context AI agents from PWA, using TypeScript and the Browser runtime. No Rust runtime or native stdio server is required in PWA.

#### Group A — Browser Adapter & Runtime Integration

- **PWA MCP Adapter**: Implement a TypeScript adapter in the Browser runtime that exposes the canonical MCP tool semantics through the supported WebMCP browser API (e.g. navigator.modelContext, subject to browser/API availability).
- **Capability Detection**: Feature-detect WebMCP support and register tools only when the browser provides the required capability. Unsupported browsers must retain normal PWA behavior without startup failures.
- **Browser Application Path**: Route tool calls through the existing Browser Engine / Persistence implementations and their established application operations. Do not import Rust/Tauri modules or access LocalStorage directly from the adapter when an existing router/plugin API owns the operation.
- **Generated Contract Reuse**: Consume the generated src/bindings/ types and generated JSON Schemas from Phase 36. Avoid independently maintained tool definitions, payload types or error codes.

#### Group B — Tool Parity, Permissions & State Consistency

- **Supported Tool Parity**: Expose the same semantic operations as native MCP wherever the Browser runtime supports them. Document intentional capability differences rather than silently changing tool behavior.
- **Typed Browser Errors**: Map Browser Engine and Persistence failures to the canonical MCP error contract; log unexpected failures and never return unhandled/raw exceptions to the agent.
- **Permission & Confirmation Rules**: Apply the same safety policy for destructive actions and historical data changes. Use browser-appropriate user confirmation where required; an agent must not silently bypass user-facing safeguards.
- **Reactive PWA Updates**: Ensure tool calls update the same React state/data lifecycle as normal PWA actions, without duplicate state stores or manual component-level mutations.
- **No Native Transport Assumption**: WebMCP serves agents operating in the browser context. A remote/desktop MCP client connecting to a PWA tab is a separate bridge/transport concern and is explicitly out of scope unless approved as a follow-up.

#### Group C — Browser Verification & Documentation

- **Contract Conformance Tests**: Run shared contract vectors against native MCP and the PWA adapter to verify tool names, schemas, outputs and error semantics.
- **Browser Capability Tests**: Verify registration when WebMCP is available, graceful degradation when unavailable, and no Rust/Tauri dependency leakage into Browser bundles.
- **PWA E2E Journeys**: Verify read and write tool calls, confirmation flows, persisted state and reactive UI updates in supported browser environments.
- **Documentation**: Document browser requirements, supported tools, capability limitations, permission behavior and the distinction between WebMCP and the native oxy mcp stdio server.

**Phase Gate:** PWA exposes the agreed tool contract through WebMCP when supported, uses only Browser runtime operations, degrades safely when unsupported, and passes shared contract-conformance and browser E2E tests.

---

### Phase 38 — Centralized Rust Error Handling & Diagnostic Logging 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Existing typed error contracts and CLI error envelopes from Phase 10. Phases 35–37 may proceed using the current mechanisms; this phase standardizes and consolidates them.  
**Runtime scope:** Native Rust, Tauri Desktop and standalone oxy CLI. Browser/PWA keeps browser-native diagnostics and shared error semantics; it must not depend on Rust file logging.

**Goal:** Establish consistent native error handling and diagnostic logging so failures are classified, handled, reported and never silently discarded.

#### Group A — Error Model & Handling Policy

- **Error Taxonomy Audit**: Audit error definitions, propagation and handling across Engine, Persistence, Repositories, CLI, Tauri commands, workflows and sinks. Record existing typed contracts before changing them.
- **Canonical Classification**: Define stable categories and severity policy for domain, validation, configuration, persistence, network, infrastructure, unexpected and critical failures. Reuse existing CLI/MCP-facing semantics where possible; do not create competing taxonomies.
- **Typed Error Completeness**: Replace ambiguous string-only variants such as generic Storage(String) or OperationFailed(String) where they prevent reliable classification, while preserving useful source errors and context.
- **Central Handling Policy**: Separate error creation, propagation, handling, user notification and diagnostic reporting. Do not turn expected domain outcomes into infrastructure errors or collapse typed errors into generic strings.
- **Boundary Mapping**: Preserve stable typed semantics across Rust → Tauri IPC, CLI machine envelopes and frontend-facing contracts. Keep CLI exit codes and machine-readable output backward-compatible unless a separately approved migration is required. Phase 21 performed one approved migration to the versioned success envelope; later machine-output changes are signalled through `schemaVersion`.
- **No Silent Error Loss**: Audit ignored Result values and discarded failures. Classify each intentional best-effort operation explicitly; all other failures must be handled or propagated. Prefer compiler/linter enforcement where sufficient over broad custom AST rules.
- **Existing Guardrail Alignment**: Extend current architecture/error tests to detect genuinely untyped error variants and broken mappings; do not duplicate checks already enforced by error_handling_test.rs.

#### Group B — Native Diagnostic Logging

- **Logging Backend Selection**: Select a Rust logging/tracing backend compatible with the existing Tauri isolation constraints and standalone CLI. Do not adopt a Tauri plugin unless tauri_isolation_test and CLI isolation remain green.
- **Structured Logs**: Write structured JSONL diagnostic records with UTC timestamp, level, component, operation, error category, process/runtime identity and correlation identifiers where available.
- **Severity Policy**: Support TRACE, DEBUG, INFO, WARN and ERROR, with an explicit critical/fatal classification field where required. Define production defaults and configurable verbosity.
- **Process-Safe Output**: Avoid unsafe concurrent rotation when Desktop and CLI run simultaneously. Use per-process files or a verified single-writer/locking strategy; document retention and collection behavior.
- **Machine Mode Isolation**: Never write diagnostic log text to stdout or stderr in --machine/--json modes where those streams carry protocol output. Keep machine envelopes deterministic.
- **Privacy & Redaction**: Redact JWTs, credentials, authorization headers and sensitive payloads. Prefer stable entity IDs over project/task names; define field-level redaction rules before logging arbitrary event payloads.
- **Rotation & Retention**: Bound file size, total storage and retention. Logging failure must not recursively invoke the same failing logger or destabilize core application operations.
- **Ad Hoc Diagnostic Export**: Allow users to export a diagnostic bundle with relevant logs and safe environment metadata, excluding secrets and unnecessary personal/domain data.

#### Group C — Verification & Migration

- **Legacy Secret Exposure Audit**: Identify existing secret-bearing settings and queued headers so redaction covers historical diagnostic paths as well as new logs. Secret storage migration itself is coordinated with Phase 40.
- **Error Path Tests**: Verify classification, propagation, boundary mapping, user-facing handling and logging for expected, unexpected, infrastructure and critical failures.
- **Logging Concurrency Tests**: Verify simultaneous Desktop/CLI operation, rotation, process restart, disk-full and unavailable-log-directory behavior.
- **Static Enforcement**: Add only targeted Clippy/configuration and architecture checks for ignored must-use results, production unwraps and unapproved generic error representations.
- **Runtime Scope Tests**: Verify native logging does not leak into Browser bundles and machine-mode output remains protocol-clean.

**Phase Gate:** Native failures follow a consistent typed handling strategy; important failures are handled and diagnostically recorded without leaking secrets; logs are bounded, process-safe and exportable; CLI machine output and Tauri isolation remain intact.

---

### Phase 39 — Transactional Event Journal & Sink Reliability 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 38 error/logging policies and Phase 34 Group E (single logical webhook dispatch path).  
**Runtime scope:** SQLite-backed Native/Tauri and standalone CLI are authoritative for the native event journal. Browser/PWA must retain its own runtime boundary and must not pretend LocalStorage is transactionally equivalent to the native SQLite outbox.

**Goal:** Replace best-effort audit emission with a durable, replayable domain-event foundation. Domain mutations and their event records must commit atomically; CSV/JSONL and remote delivery are projections/adapters, not independent sources of truth.

#### Group A — Existing Persistence & Sink Audit

- **Persistence Transaction Audit**: Map every domain write path and identify the actual SQLite connection/transaction boundaries. Verify whether repositories currently share a transaction; introduce an explicit transaction/unit-of-work boundary where required.
- **CSV Gap Analysis**: Record the current CSV limitations: best-effort emission, ignored sink errors, incomplete event coverage and absence of replayable payloads. Treat existing per-project CSV files as legacy projections, not as a durable event source.
- **Webhook Path Consolidation**: Complete the Phase 34 dispatch-path decision across TypeScript, Tauri, Browser and CLI. Retain runtime-specific transport adapters only where required; do not maintain competing delivery queues or policies for the same runtime.
- **Configuration & Status Alignment**: Align sink configuration, enablement, delivery status and diagnostics across GUI, CLI, Tauri and Browser without bypassing their runtime boundaries.
- **Failure Semantics**: A sink outage must not roll back an already committed domain mutation, but it must not erase the durable event or its pending delivery state.

#### Group B — Atomic Domain Event Outbox & Journal

- **Transactional Event Write**: Persist the domain mutation and its canonical event record in the same SQLite transaction. Refactor repository APIs around a shared transaction/unit of work if separate connections currently prevent atomicity.
- **Durable Event Source**: Establish an append-only SQLite domain-event journal as the canonical native event history. The transactional outbox/dispatch state must be recoverable from these committed records; CSV and JSONL are derived projections.
- **Canonical Event Envelope**: Define a versioned envelope containing at minimum event_id, schema_version, stream_id, origin_device_id, device_sequence, timestamp_utc, entity_type, entity_id, action, replayable payload, correlation_id, causation_id, previous_hash and hash.
- **Device Identity & Sequence**: Define stable device identity lifecycle and allocate monotonically increasing sequence numbers per device stream transactionally. Do not assume a single global sequence across independently operating devices.
- **Complete Domain Coverage**: Cover Project, Task, Subtask and the complete TimeLog lifecycle, including create/start/stop/edit/correction/delete/archive and relationship changes. Verify every mutation path emits exactly the intended event.
- **Deterministic Payloads**: Include sufficient before/after or complete domain data to reconstruct state deterministically. Define event semantics for patches, deletions, archival, moves and relationship changes.
- **Canonical Serialization**: Specify deterministic serialization and hash input independently of CSV formatting, field order or line endings. Version the canonicalization rules together with the event schema.
- **Per-Device Hash Chains**: Maintain a separate ordered hash chain per device stream. Validate sequence continuity and previous-hash linkage within each stream; do not force unrelated devices into one linear chain.
- **Tamper-Evidence Boundaries**: Document that SHA-256 chains detect alteration only relative to a trusted checkpoint. Define a future-compatible external checkpoint/anchor strategy (for example, signed or remotely retained chain-head checkpoints); do not describe an unanchored hash chain as immutable.
- **Schema Evolution**: Define compatibility rules and migration policy for event schema versions before events are exchanged between devices.

#### Group C — Dispatch, Projections & Recovery

- **Transactional Dispatch State**: Track per-sink delivery state separately from immutable event content, including pending, delivered, retryable failure and dead-letter states. Ensure a crash cannot lose a committed event or falsely mark it delivered.
- **Single Dispatcher Contract**: Dispatch committed events through the logical path selected in Phase 34, with adapters for supported runtimes. Define ownership, concurrency control and restart recovery.
- **CSV Projection**: Serialize the canonical envelope and replayable payload to CSV while preserving compatibility/migration behavior for existing timelog_<project_id>.csv files. Decide and document whether new exports remain per-project projections or include a global journal export.
- **Idempotency & Retry**: Use stable event_id values as idempotency keys; retry delivery safely and document at-least-once delivery semantics and receiver requirements.
- **Audit Replay**: Provide a read-only operation-history view from validated journal records, distinct from state reconstruction.
- **State Replay**: Support controlled reconstruction into a separate target/database or verified recovery copy. Never replay over the only known-good database without an explicit recovery plan.
- **Projection Rebuild**: Rebuild CSV and delivery state from validated canonical journal records; report events that cannot be projected or delivered.

#### Group D — Validation & Verification

- **Journal Validator**: Detect missing records, per-device sequence gaps, duplicate IDs, invalid hashes, broken previous-hash links, unsupported schema versions and incomplete payloads.
- **Atomicity Tests**: Prove that domain mutation and journal append either both commit or both roll back, including injected failures at every transaction boundary.
- **Crash Recovery Tests**: Simulate process termination after commit and before dispatch, during projection write and during delivery; verify no committed event disappears.
- **Replay Tests**: Verify deterministic audit ordering per stream and state reconstruction against known database fixtures.
- **Migration Tests**: Cover legacy CSV files, old webhook queues and event schema upgrades without silently dropping records or credentials.
- **Cross-Runtime & Concurrency Tests**: Verify native CLI/Desktop dispatch ownership, Browser adapter boundaries, multiple windows/processes and duplicate dispatch prevention.

**Phase Gate:** Every supported native domain mutation and its event record commit atomically; the SQLite journal is the durable source of truth; per-device streams validate and replay; CSV is a rebuildable projection; interrupted delivery is recoverable without losing committed domain events.

---

### Phase 40 — Sink Expansion & Secure Remote Delivery 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 39 canonical event envelope, journal and dispatch contract.  
**Runtime scope:** Shared event and delivery semantics across Native/Tauri, CLI and Browser; native HTTP transport for Desktop/CLI and browser fetch transport for PWA. Browser proxy support is out of scope because it is controlled by the browser environment.

**Goal:** Extend the established sink system with JSONL and secure remote delivery without creating a second webhook dispatcher or duplicating retry/queue semantics.

#### Group A — JSONL Projection

- **JSONL Serialization**: Implement JSON Lines as a projection of the Phase 39 canonical event envelope.
- **Semantic Parity**: Ensure CSV and JSONL represent the same canonical events and preserve equivalent identity, schema, ordering and replay semantics.
- **Integrity Verification**: Include per-device sequence and hash metadata and verify each stream independently.
- **Import & Export**: Support controlled import/export with schema validation, integrity verification and explicit duplicate/conflict handling.

#### Group B — Unified Remote Delivery

- **Webhook Evolution**: Extend the existing webhook integration through the Phase 34/39 logical dispatcher contract. Do not add an independent Remote API queue, retry engine or delivery-status model.
- **Transport Adapters**: Implement a native HTTP(S) adapter for Tauri/CLI and a Browser fetch adapter for PWA. Keep shared request semantics, event identity and error classification; document Browser CORS and capability restrictions.
- **JWT Authentication**: Support manually configured bearer credentials without embedding secrets in event payloads or ordinary queue headers.
- **Secure Credential Storage**: Define a platform-specific credential provider. Use OS-backed secure storage where available; do not claim Browser LocalStorage is secure credential storage.
- **Existing Secret Migration**: Migrate or invalidate existing plaintext webhook tokens in cli_sinks.config and secret-bearing queued headers. Remove secret copies from queue records; if safe migration is impossible, require re-authentication and explain the consequence. Phase 21 already stopped `oxy sink ls --machine` from printing the token (it reports `hasToken`); storage migration remains here.
- **Proxy Support**: Support system and explicit proxy configuration only in native transports where technically available. Clearly report that Browser proxy behavior is browser-managed and cannot be configured by the application.
- **Transport Security**: Require HTTPS for remote credentials, validate TLS certificates and define timeout/response-size limits.
- **Connection Configuration**: Support endpoint, timeout, authentication reference and connection-test settings without exposing credentials in diagnostics.
- **Response Classification**: Distinguish authentication/authorization failures, permanent 4xx responses, rate limiting (429 and Retry-After) and transient server/network failures.
- **Retry & Idempotency**: Use bounded exponential backoff, honor Retry-After, and send stable event IDs so receiving systems can deduplicate at-least-once delivery.

#### Group C — Delivery Operations & Verification

- **Unified Delivery State**: Expose pending, delivered, retryable, failed and dead-letter states through the shared delivery contract.
- **Dead Letter Handling**: Preserve permanently failed or exhausted events for inspection and controlled reprocessing; never delete the canonical journal record because delivery failed.
- **Manual Retry & Replay**: Allow selected deliveries to be inspected and retried without creating a new domain event.
- **Diagnostics**: Expose endpoint health, last successful delivery, queue age, pending count and sanitized failure reasons.
- **Security Tests**: Verify token redaction, credential migration, secure storage adapters, TLS validation and absence of secrets in logs/queue exports.
- **Transport Tests**: Verify native proxy behavior, Browser CORS handling, timeouts, 401/403, permanent 4xx, 429, 5xx, network loss and duplicate receiver handling.

**Phase Gate:** CSV, JSONL and remote delivery share one event and dispatch contract; native and Browser transports respect their capabilities; credentials are not stored in plaintext queue/config records; failures remain inspectable and recoverable.

---

### Phase 41 — Google Drive Backup Provider 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Existing Phase 10 oxy db backup / oxy db restore and SQLite Online Backup API. This phase does not depend on event sourcing or multi-device synchronization.  
**Runtime scope:** Native/Tauri and standalone CLI. Browser/PWA cloud backup behavior is explicitly out of scope unless separately designed and approved.

**Goal:** Add Google Drive as a remote destination for existing verified backup artifacts, reusing current SQLite-aware snapshot and restore mechanisms rather than introducing a second backup engine.

#### Group A — Provider Discovery & Authentication

- **OAuth Architecture Discovery**: Decide OAuth application ownership, consent-screen/verification implications, supported account types and distribution model for this MPL-2.0 open-source application.
- **Least-Privilege Scope Selection**: Compare drive.file and app-data options against required user-visible folder selection, backup discovery and restore workflows. Select the minimum scope that satisfies product requirements; do not assume full Drive access.
- **Credential Lifecycle**: Define secure token storage, refresh, revocation, logout and re-authentication behavior using the platform credential provider established in Phase 40 where available.
- **Provider Boundary**: Keep Google Drive API types and behavior behind a provider interface so future providers do not leak into backup/domain logic.

#### Group B — Backup & Restore Integration

- **Backup Artifact Reuse**: Upload artifacts produced by the existing SQLite Online Backup API and existing validated backup format. Do not copy a live SQLite database and its WAL independently.
- **Remote Destination**: Support user-selected application folder or supported app-data storage according to the approved OAuth scope.
- **Upload & Download**: Support upload, download, metadata inspection, resumable transfers where appropriate and clear progress/error reporting.
- **Versioning & Retention**: Track remote object IDs, versions, timestamps, sizes and checksums; define retention and safe replacement behavior.
- **Restore Workflow**: Download to a staging location, verify checksum and database integrity, then use the existing controlled restore path. Preserve the current database and backup if validation fails.
- **Mounted Drive Boundary**: Do not use a mounted Google Drive folder as a live SQLite database location in this phase. Any future mounted-filesystem support requires a separate proof of locking, WAL and provider semantics.

#### Group C — Verification

- **Authentication Tests**: Cover consent, denied permissions, expired/revoked tokens, refresh failure and account switching.
- **Transfer Tests**: Cover interrupted/resumed upload/download, duplicate remote objects, quota limits and unavailable network.
- **Integrity Tests**: Verify remote checksums, downloaded artifact validity and safe restore staging.
- **Data Safety Tests**: Prove that failed download, invalid backup or failed restore never overwrites the only known-good local copy.

**Phase Gate:** Users can securely upload, inspect, download and restore verified TimeLog backups through Google Drive using existing snapshot/restore infrastructure; OAuth scope and application ownership are documented; failed operations preserve known-good data.

---

### Phase 42 — Multi-Device Data Synchronization 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 39 versioned per-device event streams and Phase 41 Google Drive provider.  
**Runtime scope:** Native/Tauri and standalone CLI devices. Browser/PWA participation requires a separately verified persistence and credential capability contract; it must not be implied by native support.

**Goal:** Synchronize independent local databases through validated event streams and checkpoints, without concurrent access to a shared cloud-hosted SQLite database.

#### Group A — Synchronization Protocol

- **Device Registration**: Define device identity, registration, revocation and recovery when a device is lost or reinstalled.
- **Stream Discovery**: Discover per-device event streams, schema versions, sequence ranges and trusted checkpoints in remote storage.
- **Sync Metadata**: Track last uploaded/downloaded sequence per device stream, remote object versions, checksums and sync session IDs.
- **Incremental Transfer**: Upload and download only missing validated events, with resumable transfers and idempotent application.
- **Schema Compatibility**: Negotiate supported event schema versions and define upgrade/downgrade behavior. Never silently discard events from a newer schema.
- **Checkpointing**: Define signed or otherwise trusted remote checkpoints for stream heads and sync progress; distinguish checkpoint trust from ordinary SHA-256 integrity checks.

#### Group B — Applying Changes & Conflicts

- **Deterministic Apply**: Apply validated remote events to a separate local transaction, preserving original event identity and origin-device sequence.
- **Duplicate Detection**: Deduplicate by stable event identity and stream sequence without assuming arrival order equals causal order.
- **Causality & Ordering**: Use causation/correlation metadata and explicit dependency rules where ordering matters. Do not infer a global total order from device timestamps.
- **Conflict Detection**: Detect concurrent edits, incompatible operations, divergent stream histories and deleted/modified entity conflicts.
- **Conflict Resolution Policy**: Apply deterministic merges only for explicitly safe domain cases. Otherwise preserve both candidate states/events and require a user decision; never silently use last-write-wins for consequential data.
- **Conflict UX**: Present actionable conflict details and allow users to inspect, resolve or defer conflicts without losing either version.
- **Sync Scheduling**: Support manual and configurable automatic sync, connectivity changes, retry and pause/resume behavior.

#### Group C — Verification & Operations

- **Multi-Device Tests**: Cover two or more devices, out-of-order delivery, offline edits, concurrent updates and device revocation.
- **Failure Simulation**: Cover interrupted sync, partial upload/download, stale remote metadata, quota limits and network loss.
- **Conflict Tests**: Verify deterministic safe merges and preservation of unresolved conflicting data.
- **Recovery Interop**: Verify sync can resume after restoring a backup and that restored devices do not reuse an existing device sequence incorrectly.
- **Operational Status**: Expose last successful sync, pending upload/download counts, device streams, conflicts and actionable failure reasons.

**Phase Gate:** Independent native devices can exchange validated event streams through Google Drive, resume interrupted synchronization, detect schema/history divergence and preserve unresolved conflicts without sharing a live SQLite file.

---

### Phase 43 — Unified Data Integrity & Recovery Manager 🚧 (Planned)

**Cards:** not written yet.

**Depends on:** Phase 39 journal validator and recovery primitives, Phase 41 verified backup/restore provider, and Phase 42 synchronization metadata.  
**Runtime scope:** Native/Tauri and standalone CLI recovery orchestration. Browser/PWA exposes only capabilities supported by its own persistence adapter and must not claim native SQLite recovery.

**Goal:** Orchestrate existing specialized validators and recovery procedures into one consistent integrity, diagnosis and controlled-repair workflow. This phase coordinates existing capabilities; it does not reimplement their validators.

#### Group A — Recovery Orchestration

- **Unified Recovery Model**: Define a common recovery report and operation contract while keeping SQLite, cloud storage, event journal and sink validators specialized.
- **Health Assessment**: Run the relevant validators and correlate their results across database, backup artifacts, device streams, checkpoints and sink delivery state.
- **Recovery Point Selection**: Identify candidate known-good snapshots and the validated event range available after each snapshot. Explain data-loss boundaries before restore.
- **Recovery Plan**: Produce a preview of actions, affected data, expected outcome, unresolved conflicts and rollback path before applying repairs.
- **Recovery Execution**: Coordinate staged restore, event replay, synchronization reconciliation and sink projection rebuild using the owning subsystem APIs.
- **Repair Isolation**: Execute destructive repairs only against a staged copy or after preserving a verified known-good copy. Never overwrite the only known-good copy.
- **User Approval**: Require explicit confirmation for destructive, ambiguous or conflict-resolving operations; safe read-only validation may run automatically.
- **Rollback**: Preserve a rollback path and verify post-repair integrity before marking recovery successful.

#### Group B — Specialized Recovery Coordination

- **SQLite Recovery**: Reuse the existing oxy db doctor, backup/restore and SQLite integrity/schema validation capabilities; add only missing checks.
- **Cloud Artifact Recovery**: Reuse the Google Drive provider to locate versions, verify checksums and retrieve known-good artifacts.
- **Event Journal Recovery**: Reuse Phase 39 per-device stream validators, checkpoints and deterministic replay; report unrecoverable gaps instead of fabricating history.
- **Synchronization Recovery**: Reconcile interrupted sessions, stale checkpoints and divergent histories using Phase 42 protocol rules.
- **Sink Recovery**: Rebuild projections and reconcile pending/delivered/dead-letter state from the canonical journal and dispatcher; do not duplicate Phase 39/40 validators.
- **Recovery Boundaries**: Clearly distinguish recoverable delivery failure, projection corruption, event-history corruption, database corruption and unresolved domain conflict.

#### Group C — Reporting & Verification

- **Recovery Reports**: Record detected issues, evidence, selected recovery point, actions, approvals, verification results and unresolved risks.
- **Dry Run**: Support a non-mutating diagnostic/recovery plan before any repair is executed.
- **Failure Injection**: Test interrupted restore, failed replay, corrupted backup, unavailable remote storage, partial repair and rollback.
- **Known-Good Preservation**: Verify every destructive path preserves at least one independently validated recovery copy.
- **End-to-End Recovery Journeys**: Test database restore, journal replay, sink rebuild and multi-device resynchronization as separate and combined scenarios.
- **Runtime & CLI Tests**: Verify recovery status and machine-readable reports without contaminating CLI machine output; verify Desktop user approval and progress flows.

**Phase Gate:** A single recovery workflow can diagnose and coordinate specialized validators and repair procedures across SQLite, Google Drive, event history, synchronization and sinks; every repair is auditable, verified and preserves a known-good recovery point.

---
