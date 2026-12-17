# Remediation Plan: CLI UX and One Report Model

> Archived English translation. Original (Polish) created 2026-11-11 22:38 CET, last modified 2026-11-14 13:23 CET. See [README.md](README.md) for what happened to this plan.

Status: draft for approval. Once approved it is a frozen contract and its checkboxes are not ticked.
Settled 2026-11-11: D1 (full ODS, limited ODT), D3 (i18n for 10 locales), D6 (break the contract with no transition period), D11 (reports pulled by external jobs, no integrations and no import). Open: the decisions with a recommendation in section 9.
Basis: the CLI UX analysis of 2026-11-11 (a hands-on session on `oxy 1.14.3` with a temporary `--db` database, plus a review of `src-tauri/src/cli/`).

---

## 1. Goal and Scope

**Goal.** Every report is built from one versioned data model computed in the Engine. Formats differ only in presentation:

- **Data formats** (JSON, JSONL, CSV, XML, TOML, XLSX, ODS) have two variants:
  - `summary`: time, shares and amounts by project, task and subtask, plus a per-day breakdown;
  - `full`: everything in `summary`, plus every time entry (data point) with ID, UTC boundaries, notes and rates.
- **Human formats** (MD, HTML, DOCX, ODT) have one readable `summary` variant with charts. They may optionally include an appendix with entries (decision D8).
- OpenDocument has two roles: ODS (spreadsheet, the XLSX counterpart) gets both variants including `full`, and ODT (document, the DOCX counterpart) gets only the limited variant.
- Human-facing text (reports, and in phase R9 also terminal output and error messages) is translated into all 10 supported locales. Data formats and `--json` mode stay in English.
- Reports must be safe to pull in pipelines: an external job runs `oxy report ...` and sends the result itself or adds it to a reporting system. oxy delivers a predictable file or stdout, a stable schema and exit codes; it does not know where the data goes (phase R7).
- Along the way: fix the CLI bugs from the analysis, one machine JSON contract, and order in terminal output.

**Out of scope:**

- Integrations with external systems (Jira, BI, invoicing systems, webhooks for reports). Delivery belongs to the user's job.
- Importing entries into oxy (`log import`). There is no such scenario (D11); it comes back with roadmap phase 25.
- Incremental export (cursor, "changes since last time"). The job pulls a report for a period and overwrites it on the receiving side; it detects changes through `contentHash` (TASK-704).
- Moving the CLI into its own crate (MASTERMAP, phase 19A).
- MCP server (phase 21) and WebMCP (phase 22). The report model from this plan should be a ready contract for them, but the servers are not built here.
- Event journal, JSONL for sinks and their import (phases 24/25). The report JSONL in this plan is a projection of `ReportDocument`, not of events; phase 25 may use it as a pattern, not the other way round.
- Natively generated PDF. HTML must be print-ready, so PDF comes from "Print → PDF".
- Rounding time for invoices (e.g. to 15 min). An idea for later, not part of this plan.

---

## 2. Baseline Findings Summary

Every item is confirmed in the code or in the test session.

| ID | Finding | Evidence |
| --- | --- | --- |
| F-01 | "Today/week/month" boundaries are computed from UTC midnight. A date without a zone is treated as UTC. The Engine does not know the user's zone, although a `Settings.timezone` setting exists (default `"System"`). | `cli/handlers/report_bounds.rs:17-53`, `cli/shared/utils.rs:128-139`, `cli/handlers/flow_handler.rs:225`, `types/settings.rs:25`, `engine/metrics/clamping.rs:24` |
| F-02 | `--week` in `report` means "since Monday", in `log ls` "the last 7 days". | `report_bounds.rs:30-41`, `log_handler.rs:261` |
| F-03 | `log ls` truncates the result to 20 entries, also in `--json`, without signalling the truncation. | `log_handler.rs:300` |
| F-04 | A repeated `start` on the active task creates 0-second entries; `start` on another task silently stops the previous one. | session: `log_1794431136660_0`, `log_1794431136853_0` |
| F-05 | `stop` with no active timer ends with an error (exit 5), although CLI.md describes it as idempotent. | `flow_handler.rs:137-140`, `docs/manifesto/CLI.md:139` |
| F-06 | clap parser errors bypass the JSON envelope: with `--json` plain text comes out. | `src-tauri/src/bin/oxy.rs:67-72` |
| F-07 | The `--today/--week/--month` flags are not mutually exclusive, and `--from/--to` silently overrides them. | `parser/tier3_subsystems.rs:9-22`, `report_bounds.rs:13` |
| F-08 | `-q` does not shorten mutation or export messages. | session: `task add -q`, `report export -q` |
| F-09 | `-o -` creates a file named `-`. A report cannot be sent to stdout in any format other than JSON. | `exporters/mod.rs:138-144`, session |
| F-10 | `log rm` deletes permanently without confirmation. | `log_handler.rs:557-562` |
| F-11 | Three duration formats: `90m 0s`, `90m 00s`, `01h 30m`. | `log_handler.rs:304-321`, `flow_handler.rs:460-467`, `formatters/tree_renderer.rs:64-73` |
| F-12 | `CliOutput::Success` appends `✅` to lists and cards. `status`/`stop` print jargon ("tracking threads", "active in SQLite") and bare UUIDs. | `shared/output.rs:19-32`, `handlers/constants.rs:133-137` |
| F-13 | Mixed JSON key naming: entities and `log ls` use camelCase (serde `rename_all`), `report`/`today`/`status` use snake_case. No shared envelope and no schema version. | `types/timelog.rs:105+`, `formatters/tree_renderer.rs:8-62`, `flow_handler.rs:214-218, 249-253` |
| F-14 | Report entries have no `projectId`/`taskId`. The model has no date range, zone, filters, version or amounts. | `handlers/report_dto_builder.rs:151-162`, `tree_renderer.rs:54-62` |
| F-15 | The report model is built by the CLI handler, not the Engine (project and task maps, subtask totals). | `handlers/report_handler.rs:125-227`, `report_dto_builder.rs:54-110` |
| F-16 | CSV and HTML contain only the summary, without entries and notes. CSV has no BOM and uses `,`. | `exporters/csv.rs:86-105`, `exporters/constants.rs:1-8, 20-39`, session (`od -c`) |
| F-17 | Browser exporters have their own, different data contract (`ExportPayload`, `rows`, camelCase) from Rust (`ReportTreeDto`, snake_case). | `src/plugins/contracts/IExporterPlugin.ts:1-48` |
| F-18 | The machine error envelope loses the candidate ID from "Did you mean", and pastes the candidate list for ambiguity into the `technical` text. | `resolver/entity_resolver.rs:40-50`, session |
| F-19 | `status --json` returns bare IDs, without name, start and time. | `flow_handler.rs:211-222` |
| F-20 | Amounts from `calculate_range_billing()` do not reach CLI reports. | `engine/billing.rs:326`, `CLI.md:204`, MASTERMAP phase 19F |
| F-22 | Every database open uses `SQLITE_OPEN_CREATE`, so `--db` with a typo in the path creates a new, empty database. The job then gets an empty report with exit 0 and does not know anything went wrong. Read-only commands also open the database for writing. | `repositories/shared/mod.rs:9-19`, session (the `ux.sqlite` database appeared on the first call with `--db`) |
| F-23 | The `-p/-t` filters match by name fragment and by ID suffix (`ends_with`). In a pipeline the meaning of a filter can change when someone adds a project with a similar name: it works once, then fails with an ambiguity error or points at another entity. | `resolver/entity_resolver.rs:291-329` |
| F-21 | The "localized" layer of the error envelope has only a `locale` label: `message` is always the English `technical`, and in machine mode the layer is skipped. As a result `cli_machine_locale` changes no text. CLI.md describes Polish messages. Rust does not read the dictionaries in `src/common/i18n/dictionaries/`. | `error/cli_error.rs:195-215`, `docs/manifesto/CLI.md:242-263`, grep `include_str` in `src-tauri/src` |

---

## 3. Target State

### 3.1. Flow

```text
CLI / Tauri IPC / React
        │  ReportRequest (range, zone, filters, variant)
        ▼
Engine::build_report()                 ← the only place that computes (Rust + mirrored EnginePlugin in TS)
        │  ReportDocument (ts-rs → src/bindings/)
        ▼
Exporter registry: pure projections  ReportDocument → bytes
  data:   json · jsonl · csv · xml · toml · xlsx · ods
  human:  md · html · docx · odt · table (terminal)
```

- **Engine** computes range boundaries in the user's zone, clamps entries, sums, computes shares and amounts, builds the per-day breakdown and fixes the order.
- **Exporter** receives only `&ReportDocument` and presentation options. It computes nothing, does not read the database and does not know the Engine. An architecture test enforces this (TASK-205).
- **CLI** only parses arguments, builds a `ReportRequest`, calls the Engine, picks the exporter and the output target.

### 3.2. `ReportDocument` model (draft for approval)

```text
ReportDocument
  schema: "oxy.report"            schemaVersion: 2           variant: summary | full
  generatedAt (UTC, Z)            generator { name, version }
  range { from, to (RFC3339 with offset), timezone (IANA), preset: today|week|month|custom|all, label }
  filters { projectId?, taskId? }
  totals { seconds, entryCount, billing[] { currency, amountMinor, billableSeconds, nonBillableSeconds, unconfiguredSeconds } }
  projects[] { id, name, seconds, share, billing?, tasks[] { id, name, directSeconds, seconds, share, rate?, amountMinor?, subtasks[] } }
  days[] { date (local), seconds }                         ← charts and timesheet layout
  entries[]?  (full only) { id, projectId, projectName, taskId, taskName, parentTaskId?, parentTaskName?,
                             start, end (UTC Z), seconds, originalSeconds, clamped, isPatch, note?,
                             rateMinor?, currency?, amountMinor? }
```

Model rules:

- time always in whole seconds, amounts in minor units (`*Minor`);
- `share` is a fraction rounded in the Engine to 4 decimal places;
- the model has no "formatted" fields, because formatting belongs to presentation;
- sorting is deterministic: time descending, ties broken by ID.

### 3.3. Format matrix

| Format | Group | `summary` | `full` | Charts | Stdout |
| --- | --- | --- | --- | --- | --- |
| `json` | data | document without `entries` | document with `entries` | — | yes |
| `jsonl` | data | — | 1 line = 1 entry (+ a header line with `range`) | — | yes |
| `csv` | data | row = task/subtask | row = entry | — | yes |
| `xml` | data | XSD v2, `variant="summary"` | XSD v2, `variant="full"` | — | yes |
| `toml` | data | `[[projects]]` | `+ [[entries]]` | — | yes |
| `xlsx` | data + presentation | "Summary" sheet | "Summary" + "Entries" + "Days" | native (rust_xlsxwriter) | file only |
| `ods` | data + presentation | as xlsx | as xlsx | none (spreadsheet-ods limitation) | file only |
| `md` | human | report | — | Mermaid + text bars | yes |
| `html` | human | report, light print style | — | inline SVG | yes |
| `docx` | human | report | — | chart image (D4) | file only |
| `odt` | human | report | — | chart image (D4) | file only |
| `table` | terminal | default `oxy report` view | — | Unicode bars | yes |

In XLSX and ODS durations are stored as a number of days with the `[h]:mm` format, so the spreadsheet can sum them. Amounts are currency cells.

### 3.4. Target syntax

```text
oxy report [--today|--yesterday|--week|--last-week|--month|--last-month | --from D --to D]
           [-p PROJ] [-t TASK] [--tz IANA]
           [--format table|json|jsonl|csv|xml|toml|md|html|xlsx|ods|docx|odt]
           [--variant summary|full] [--entries] [--no-notes] [--lang LOCALE] [-o PATH|-]
oxy report schema --format xml|json [--version 2]
```

`oxy report export` goes away. `oxy report --format ... -o ...` replaces it (D6: no known users, so no alias is kept).

Binary formats without `-o` return a syntax error, unless stdout is not a terminal.

---

## 4. Architectural Decisions

| ID | Decision | Rationale and trade-off |
| --- | --- | --- |
| AD-1 | The Engine builds the report model. In Rust it is `engine::reports`, the type lives in `types/` with a ts-rs export. The browser `EnginePlugin` gets a mirrored implementation and a parity test. | AGENTS.md, rule 1: logic only in the Engine. Today the CLI handler computes it (F-15), and the browser has its own model (F-17). |
| AD-2 | Exporters are pure functions `(&ReportDocument, &ExportOptions) -> Result<(), ExportError>` writing to `impl Write`. | Golden tests without I/O. The same code serves a file and stdout. |
| AD-3 | The variant is an Engine parameter (`full` includes `entries`), not a separate exporter. | Data formats are guaranteed the same content. Human formats ignore `entries` unless `--entries` is given. |
| AD-4 | The Engine computes range boundaries in an IANA zone: `--tz`, then `Settings.timezone`, then the system zone. Stored data stays in UTC. | Fixes F-01/F-02. Requires the `chrono-tz` and `iana-time-zone` crates (D9). |
| AD-5 | One machine contract for the whole CLI: success `{ "schema", "schemaVersion", "data", "meta" }`; an error is the current envelope plus structured `details` (`candidates[]`, `suggestion{ id, name }`). Keys in camelCase. | camelCase is already used by entities and ts-rs bindings. The change breaks the contract; per D6 it is done at once, and `schemaVersion` signals it. |
| AD-6 | Human text is produced by one table renderer. Durations have one format (`1h 05m`, below an hour `45m`, below a minute `12s`). Decorations (emoji, borders) are printed only in a TTY and without `NO_COLOR`. | F-11, F-12. |
| AD-7 | Human formats share one layout: header, KPIs, project table, share chart, per-day chart, optional entries. Each format has only its own "writer". | One structure in four formats, without four separate logics. |
| AD-8 | ODS is in the data group (spreadsheet, the XLSX counterpart, `summary` and `full` variants). ODT is in the human group (the DOCX counterpart, `summary` only). | Settled in D1. |
| AD-9 | Order of work: correctness, then model, contract, data exporters and pipeline readiness, human formats, terminal. Every subphase is cut into PRs of 100–300 LOC. | Formats without a correct model would copy bugs F-01..F-04 into 12 places. |
| AD-10 | Translations have one source: the existing dictionaries `src/common/i18n/dictionaries/<domain>.json` (already 10 locales each). Rust embeds them in the binary (`include_str!` + serde) and reads them through a small translator with an `en` fallback identical to `translator.ts`. Report keys go into the `report` domain, terminal and error keys into the `cli` domain. | No second set of translations in Rust. Rule 7 of AGENTS.md requires all 10 locales for every new key; a test enforces it (TASK-511). Cost: a dictionary change requires rebuilding the binary. |
| AD-12 | Contract for external consumers: CSV columns and JSON/XML fields have a fixed order and names. New fields are only appended (a compatible change); removing a field or changing its meaning bumps `schemaVersion`. The column glossary lives in CLI.md. | Reporting tools (BI, spreadsheets, ETL) map columns by name or position. The schema version is the only change signal, because there are no integrations. |
| AD-13 | Read-only commands (`report`, `log ls`, `status`, `today`, `* ls`, `report schema`) neither create the database nor write to it. An explicit `--db` to a missing file ends with a storage error (exit 3) for every command; database creation stays only for the default application path. | Fixes F-22. An empty report with exit 0 on a wrong path is the worst possible failure for a job. |
| AD-11 | Locale of human text: `--lang`, then the `cli_locale` config key, then `en`. Data formats, `--json` and error codes are always in English, regardless of locale. | Scripts and AI get stable text. Translation covers only what a human reads. |

Explicit assumptions (after D6):

- The machine contract is broken once, without aliases or a v1 mode. `schemaVersion` in every response and a CHANGELOG entry carry the information.
- `report export`, `ReportTreeDto` and XSD v1 are removed from the CLI during phases R2–R4. `ReportTreeDto` may live only as an internal adapter between subphases, never as a released contract.
- Browser plugins use their own copy of XSD v1 (`src/plugins/exporters/reportXmlSchema.ts`) until R8. Until then the browser and the CLI differ in XML version, which must be recorded in CLI.md.

---

## 5. Phases

Every phase ends with a review subphase and a phase gate per `development_workflow_standards.md`.

### Phase R1: CLI correctness (without the new model)

- R1.1: time zone and consistent ranges (TASK-101, TASK-102)
- R1.2: lists without silent truncation (TASK-103)
- R1.3: idempotent `start`/`stop` (TASK-104, TASK-105)
- R1.4: argument validation, clap errors in the envelope, `-q`, `log rm` (TASK-106..TASK-109)
- R1.Review

**Dependencies:** none. **Gate:** parity fixtures and CLI.md updated, the manual session from the analysis passes without F-01..F-10.

### Phase R2: Canonical report model in the Engine

- R2.1: `ReportRequest`/`ReportDocument` types + ts-rs (TASK-201)
- R2.2: `Engine::build_report` in Rust, moving logic out of `report_handler`/`report_dto_builder` (TASK-202)
- R2.3: amounts and per-day breakdown in the model (TASK-203)
- R2.4: mirrored implementation in `EnginePlugin` + parity (TASK-204)
- R2.5: architecture test for exporters (TASK-205)
- R2.Review

**Dependencies:** R1.1. **Gate:** `oxy report --json` returns `ReportDocument` v2. Browser and Rust produce an identical document for the same fixture.

### Phase R3: CLI machine contract

- R3.1: success envelope for every command (TASK-301)
- R3.2: structured `details` in errors (TASK-302)
- R3.3: richer `status`/`today`/dashboard in JSON (TASK-303)
- R3.Review

**Dependencies:** R2.1 (shared type conventions). **Gate:** the contract test passes over every command with `--json`, and the JSON Schema is published.

### Phase R4: Data exporters v2

- R4.1: exporter registry, `--format/--variant/-o -` (TASK-401)
- R4.2: JSON + JSONL (TASK-402)
- R4.3: CSV with options for Excel (TASK-403)
- R4.4: XML + XSD v2 (TASK-404)
- R4.5: XLSX with sheets and a native chart (TASK-405)
- R4.6: ODS (TASK-406)
- ~~R4.7: TOML (TASK-407)~~ cut (D2, owner decision 2026-11-14)
- R4.8: `report schema --format json|xml` (TASK-408)
- R4.Review

**Dependencies:** R2. **Gate:** the cross-format consistency test passes (TASK-409).

### Phase R5: Human reports

- R5.0: Rust translator on the shared dictionaries + 10-locale completeness test (TASK-510, TASK-511)
- R5.1: shared report layout + SVG chart generator (TASK-501)
- R5.2: Markdown (TASK-502)
- R5.3: print-ready HTML (TASK-503)
- R5.4: DOCX (TASK-504)
- R5.5: ODT (TASK-505, conditional on D1)
- R5.6: `--entries`, `--no-notes` (TASK-506)
- R5.Review

**Dependencies:** R2, R4.1. **Gate:** files open in Word/LibreOffice without warnings (manual check by the user), golden tests pass.

### Phase R6: Terminal output

- R6.1: table renderer, shared duration format, TTY/`NO_COLOR` detection (TASK-601)
- R6.2: `start/stop/status` messages, short IDs, `✅` removed from lists (TASK-602)
- R6.3: `project ls` with the rate, help with examples and separated global flags (TASK-603)
- R6.Review

**Dependencies:** R1. Can run in parallel with R2–R5.

### Phase R7: Pipeline readiness

- R7.1: no silent database creation, reads without writes (TASK-701)
- R7.2: strict filter matching in machine mode (TASK-702)
- R7.3: correct output for an empty period in every format (TASK-703)
- R7.4: determinism and `contentHash`, export metadata on stdout (TASK-704)
- R7.5: predictable file names (`--output-dir`) (TASK-705)
- R7.6: "reports in pipelines" documentation and the column glossary (TASK-706)
- R7.Review

**Dependencies:** R1, R4 (R7.1 and R7.2 can land earlier, right after R1). **Gate:** the pipeline contract test (section 7) passes on the real binary, with no TTY and stdin closed.

### Phase R8: Export parity in the browser

- R8.1: TS exporters moved to `ReportDocument` from the bindings (TASK-801)
- R8.2: missing formats in the browser or an explicit list of differences (TASK-802, per D7)
- R8.Review

**Dependencies:** R2.4, R4, R5.

### Phase R9: i18n of terminal output and errors

- R9.1: terminal messages (lists, confirmations, dashboard) from the `cli` domain (TASK-901)
- R9.2: a truly localized user layer in the error envelope, `cli_machine_locale` removed or merged into `cli_locale` (TASK-902)
- R9.3: clap help: decide whether to translate (TASK-903)
- R9.Review

**Dependencies:** R5.0, R6. **Gate:** `oxy --lang pl` gives Polish human messages, and stdout in `--json` is byte-for-byte identical for `--lang pl` and `--lang en`.

---

## 6. Task Register

> Card format: Problem/evidence → Goal → Scope → Solution → Dependencies → Risk → Tests → Acceptance criteria.

### TASK-101: Range boundaries in the user's zone

- **Problem:** F-01. For example `report --today` at 00:30 in Warsaw (CET) still shows the previous UTC day.
- **Goal:** `today/week/month` and the job presets `yesterday/last-week/last-month` computed in an IANA zone. `--from 2026-11-11` means local midnight. `--to` is exclusive (`[from, to)`), so consecutive periods neither overlap nor lose the 23:59:59 second. The response states the zone used.
- **Scope:** `cli/handlers/report_bounds.rs`, `cli/shared/utils.rs::parse_date_bound`, `flow_handler.rs::handle_today`, `build_dashboard_dto`, `log_handler.rs::filter_and_sort_logs`. New global flag `--tz`.
- **Solution:** one Engine function `resolve_range(preset|custom, tz) -> ResolvedRange { from_utc, to_utc, timezone, label }`. The zone comes from `--tz`, then `Settings.timezone`, then `iana_time_zone::get_timezone()`. The CLI only calls it.
- **Dependencies:** D9.
- **Risk:** changes the results of existing scripts and parity fixtures. Browser `periodRanges.ts` must produce the same boundaries.
- **Tests:** unit (AAA): boundaries for UTC, Europe/Warsaw and America/New_York, including DST changes (last Sunday of October and March). Rust integration: `report --today --tz Europe/Warsaw` on a fixture with a 23:30 UTC entry. TS↔Rust parity.
- **Acceptance:** an entry at 2026-10-25 23:30 UTC lands in "today" 2026-10-26 for Europe/Warsaw. Every command with a range uses the same function (grep: no `Utc::now().format(DATE_FORMAT_DATE_ONLY)` in handlers).

### TASK-102: One definition of a week and mutually exclusive flags

- **Problem:** F-02, F-07.
- **Goal:** a week always starts on Monday (or on the setting, if one exists). `--today/--week/--month/--from|--to` in one clap group.
- **Scope:** `parser/tier3_subsystems.rs`, `parser/tier2_entities.rs` (`log ls`), `log_handler.rs:258-283`.
- **Solution:** `ArgGroup` with `multiple(false)`. `--from/--to` in the same group as the presets. `log ls` uses `resolve_range` from TASK-101.
- **Dependencies:** TASK-101.
- **Tests:** parser unit: a flag conflict gives `CLI_SYNTAX_INVALID_ARGS`, exit 2. Integration: `log ls --week` and `report --week` return the same entries.
- **Acceptance:** for the same fixture both commands have the same set of IDs.

### TASK-103: Lists without silent truncation

- **Problem:** F-03.
- **Goal:** a default limit only in human mode. In JSON no limit by default, and with an explicit `--limit` the meta contains `truncated` and `total`.
- **Scope:** `log_handler.rs:254-301`.
- **Tests:** integration: 25 entries and `log ls --json` returns 25; with `--limit 5` it returns 5 plus `meta.truncated=true`, `meta.total=25`.
- **Acceptance:** as above. In human mode a line under the list says "… and 5 more (use --limit)".

### TASK-104: Idempotent `start`

- **Problem:** F-04.
- **Goal:** `start X` while X is running changes nothing and returns `action: "already_running"`. `start Y` while X is running works like `switch`: in human mode the message says plainly that X was stopped, in JSON `action: "switched"` and `stopped` appear.
- **Scope:** `flow_handler.rs:76-130`. The decision lives in the Engine (`engine/timer.rs`), because the browser `EnginePlugin` has the same behavior.
- **Risk:** an Engine contract change, so parity with `CrossRuntimeParity.test.ts` is needed.
- **Tests:** Engine unit tests in both runtimes. CLI integration: two consecutive `start` calls create no new entry.
- **Acceptance:** after `start X; start X; stop` exactly one entry exists for X.

### TASK-105: `stop` predictable for scripts

- **Problem:** F-05.
- **Goal:** by default the `ENG_TIMER_INACTIVE` error stays (compatibility). A new `--if-running` flag gives exit 0 and `action: "noop"`. CLI.md is corrected.
- **Scope:** `parser/tier1_flow.rs`, `flow_handler.rs:132-160`, `docs/manifesto/CLI.md:139`.
- **Tests:** integration: subprocess `oxy stop --if-running --json` with no timer gives exit 0 and clean JSON.

### TASK-106: Parser errors in the machine envelope

- **Problem:** F-06.
- **Goal:** with `--json/--machine` every parser error (unknown command, missing argument, bad value) comes out as a `CliErrorEnvelope` on stderr with exit 2 and `code` = `CLI_SYNTAX_UNKNOWN_COMMAND` / `CLI_SYNTAX_INVALID_ARGS`. Help and version are unchanged.
- **Scope:** `src-tauri/src/bin/oxy.rs:15-21, 67-72`, mapping `clap::error::ErrorKind` → `CliSyntaxError`.
- **Tests:** subprocess: `oxy frobnicate --json` leaves stdout empty, and stderr parses as an envelope.

### TASK-107: `-q` semantics

- **Problem:** F-08.
- **Goal:** with `-q`, mutations print only the ID, exports print nothing, and lists print only rows without headers. Errors still go to stderr.
- **Scope:** `shared/output.rs`, `project/task/log/report` handlers.
- **Tests:** subprocess: `ID=$(oxy task add X -q)` returns exactly the UUID and `\n`.

### TASK-108: Confirmation for `log rm`

- **Problem:** F-10.
- **Goal:** in a TTY it asks "Delete entry … (45m, API tests)? [y/N]". Outside a TTY or with `--yes` it deletes without asking. In JSON it returns the deleted entry (undo possible through `log add`).
- **Scope:** `parser/tier2_entities.rs`, `log_handler.rs:557-574`, `resolver/prompter.rs`.
- **Tests:** unit with a fake `Prompter` (a refusal deletes nothing). `--yes` integration.

### TASK-109: `-o -` and export cleanup

- **Problem:** F-09.
- **Goal:** `-o -` writes to stdout. Binary formats to a terminal return a syntax error.
- **Scope:** `exporters/mod.rs:138-144`, `report_handler.rs:42-60`.
- **Tests:** subprocess: `report export -f csv -o -` gives CSV on stdout and creates no file named `-`.

### TASK-201: `ReportRequest` and `ReportDocument` types

- **Problem:** F-13, F-14, F-17.
- **Goal:** the types from section 3.2 in `src-tauri/src/types/` with `#[derive(TS)]` and `serde(rename_all = "camelCase")`, generated into `src/bindings/`.
- **Scope:** a new module in `types/` (the implementation picks the name), `export_bindings_when_testing`.
- **Tests:** serialization unit tests (stable keys, `entries` omitted in `summary`). Bindings test.
- **Acceptance:** `ReportDocument.ts` exists in `src/bindings/`, and the type has no "formatted" fields.

### TASK-202: `Engine::build_report`

- **Problem:** F-15.
- **Goal:** all logic from `report_handler.rs:125-227` and `report_dto_builder.rs` moves to `engine::reports`. The CLI handler is under 60 LOC.
- **Scope:** `engine/` (new submodule), `cli/handlers/report_handler.rs`, `report_dto_builder.rs` (removed), `exporters/rows.rs` (invariant validation moved to the Engine).
- **Solution:** the Engine takes a `ReportRequest`, calls `calculate_range_metrics` and `calculate_range_billing_from_snapshot` on one data snapshot, then assembles the document.
- **Risk:** old exporters use `ReportTreeDto`. Between subphases R2 and R4 an internal `ReportDocument → ReportTreeDto` adapter may exist; removing it is part of the R4 acceptance criteria.
- **Tests:** Engine unit tests (AAA, builders `ProjectBuilder/TaskBuilder/TimeLogBuilder`): subtask totals, an entry crossing the range boundary (`clamped=true`, `originalSeconds`), patches, an empty range. `report --json` integration.
- **Acceptance:** the same numeric result as today for fixtures without a zone change.

### TASK-203: Amounts and per-day breakdown

- **Problem:** F-20; charts need `days[]`.
- **Goal:** `totals.billing[]`, `projects[].billing`, `tasks[].rate/amountMinor`, `entries[].amountMinor`, `days[]`.
- **Scope:** `engine::reports`, `engine/billing.rs` (no logic change; usage only).
- **Tests:** unit: several currencies, a task without a rate (`unconfigured`), rate 0 (`nonBillable`), banker's rounding consistent with `calculate_bankers_amount`.
- **Acceptance:** the sum of `entries[].amountMinor` equals `totals.billing[].amountMinor` per currency; if rounding differs, the rule is documented in the model.

### TASK-204: Parity in the browser

- **Goal:** `EnginePlugin` builds `ReportDocument` from the types in `src/bindings/`.
- **Scope:** `src/plugins/` (Engine implementation), `CrossRuntimeParity.test.ts`, `tests/shared/fixtures/cli-parity-cases.json`.
- **Tests:** parity: the same fixture yields deeply equal documents (with an injected clock and zone).

### TASK-205: Exporter architecture test

- **Goal:** exporter modules (Rust and TS) do not import `persistence`, `repositories`, `engine` or the routers; they accept only `ReportDocument`.
- **Scope:** `src-tauri/tests/architecture/`, `tests/architecture/` (rule + positive and negative tests per `testing_standards.md` §12).

### TASK-301: Success envelope

- **Problem:** F-13.
- **Goal:** every command with `--json` returns `{ schema: "oxy.<command>", schemaVersion, data, meta }`. Formatting depends on the mode: compact for `--machine`, readable for `--json` in a TTY.
- **Scope:** `shared/output.rs` (a new variant instead of a raw `Json(String)`), all handlers.
- **Risk:** the biggest breaking change of the contract (D5). Per D6 without a compatibility mode; requires updating every parity fixture and subprocess test in one PR per command group.
- **Tests:** a contract test over the command list: stdout parses, has `schema` and `schemaVersion`, keys are camelCase.

### TASK-302: Structured error details

- **Problem:** F-18.
- **Goal:** the error envelope has `details: { candidates?: [{id,name}], suggestion?: {id,name}, field?, value? }`, also in machine mode.
- **Scope:** `types/cli.rs` (`CliErrorEnvelope`), `error/cli_error.rs`, `error/envelope.rs`.
- **Tests:** subprocess: an ambiguous target gives `details.candidates` of length 2.

### TASK-303: Richer `status` and `today`

- **Problem:** F-19.
- **Goal:** `status --json` returns, for every active timer, `taskId, taskName, projectId, projectName, start, elapsedSeconds`. `today` moves to `ReportDocument` with the `today` preset, and the dashboard to a shared DTO.

### TASK-401: Exporter registry and flags

- **Goal:** `--format`, `--variant`, `-o` and `--lang` on `report`. The `report export` and `report tree` subcommands removed (`--tree` too, because `table` is the default). A format → exporter map with a declaration: group, supported variants, binary or not, locale-dependent or not.
- **Scope:** `parser/tier3_subsystems.rs` (`ExportFormat` extended), `exporters/mod.rs`, `report_handler.rs`.
- **Tests:** parser unit: `--variant full` with `--format md` gives a readable syntax error.

### TASK-402: JSON and JSONL

- **Goal:** JSON is the serialization of `ReportDocument`. JSONL: the first line is `{"type":"header", schema, range, filters, totals}`, then `{"type":"entry", ...}` lines.
- **Tests:** golden files. Round-trip: deserializing the JSON yields a `ReportDocument` equal to the input.

### TASK-403: CSV

- **Problem:** F-16.
- **Goal:** `summary` has one row per task/subtask with IDs, `full` has one row per entry with ID, note and amount. The table is flat: one header row, project and task names repeated in every row, local date and UTC timestamps in separate columns, numbers with a decimal point and no thousands separators. BI tools read such a file without transformation. Options `--csv-delimiter ';'` and `--bom` for Excel. No BOM by default, with a hint in the help on Windows. Formula protection stays.
- **Scope:** `exporters/csv.rs`, `exporters/constants.rs`.
- **Tests:** golden. Polish characters with BOM. Formulas (`=SUM(...)` in a note gets a `'` prefix).

### TASK-404: XML + XSD v2

- **Goal:** a new XSD in `schemas/xml/report/v2/` with a `variant` attribute. `report schema` returns v2 by default. XML v1 export disappears from the CLI; `schemas/xml/report/v1/report.xsd` stays only for the browser until R8.
- **Tests:** validation of the generated XML against XSD v2 for both variants.

### TASK-405: XLSX

- **Goal:** `summary` is a "Summary" sheet with a table and a pie chart of project shares. `full` adds "Entries" (table with autofilter) and "Days" (bar chart). Time in numeric cells with the `[h]:mm` format.
- **Scope:** `exporters/xlsx.rs` (rust_xlsxwriter supports charts natively).
- **Tests:** unit: reading the ZIP structure (sheet names, row count). Manual: opening in Excel and LibreOffice.

### TASK-406: ODS

- **Goal:** the same sheets as XLSX in both variants (`full`: "Summary" + "Entries" + "Days"), without charts. Time as a time value with an hours format, amounts as currency cells.
- **Scope:** `exporters/ods.rs`.

### TASK-407: TOML (cut: D2, 2026-11-14)

- **Goal:** `[report]`, `[[projects]]`, `[[projects.tasks]]`, `[[entries]]`. No `null`, so optional fields are omitted.
- **Dependencies:** D2. New dependency: the `toml` crate.

### TASK-408: Schema publication

- **Goal:** `oxy report schema --format json` emits a JSON Schema for `ReportDocument` v2 (generated, e.g. by `schemars`), and `--format xml` emits the XSD.
- **Dependencies:** the choice of schema generator (consistent with phase 21: "Generated Contracts").

### TASK-409: Cross-format consistency test

- **Goal:** for one fixture every data format (except binary ones, for which the XML inside the ZIP is read) yields the same `totals.seconds`, entry count and per-project totals.
- **Scope:** `src-tauri/tests/integration/cli/subsystems/`.

### TASK-510: Rust translator on the shared dictionaries

- **Problem:** F-21. Rust has no access to translations, and CLI texts are only in English in `constants.rs`.
- **Goal:** a module (name decided at implementation, outside `cli/` so Tauri commands can use it too) embeds `report.json` and `cli.json` with `include_str!`. It exposes `translate(locale, key, args)` with a `locale → en` fallback and placeholders compatible with `translator.ts`.
- **Scope:** a new module in `src-tauri/src/`; `Cargo.toml` without new dependencies (`serde_json` is already there).
- **Risk:** the `include_str!` path leaves the crate (`../../src/common/i18n/...`); when the crate is split out later (phase 19A) the dictionaries will have to move or be copied in a build script.
- **Tests:** unit: fallback to `en` for a missing key and an unknown locale, argument substitution, Polish characters.
- **Acceptance:** `translate("pl", "report.Title", …)` returns the text from `report.json`. No second copy of translations in Rust.

### TASK-511: 10-locale completeness for keys used in Rust

- **Goal:** a test that collects every key used in Rust (e.g. constants from a keys module) and checks that it exists in all 10 locales of the dictionary and is registered in `src/common/i18n/keys/<domain>.ts`.
- **Scope:** `src-tauri/tests/architecture/` or `tests/architecture/` (wherever both sources are easier to read).
- **Acceptance:** removing a key from one locale fails the test with the key and locale name.

### TASK-501: Shared report layout and charts

- **Goal:** the section structure of a human report: header with range and zone, KPIs (time, entry count, amounts), project→task table, share chart, per-day chart, footer with the generator version. An SVG generator without external dependencies (bars, ring) uses color tokens defined in one place.
- **Scope:** a new submodule in `cli/exporters/`. Every label comes from the `report` domain through the translator (TASK-510). New keys go into all 10 locales. Dates, numbers and amounts are formatted per locale (decimal separator, date format, currency symbol).
- **Dependencies:** TASK-510, TASK-511.
- **Tests:** golden for `en` and `pl` (different text length, decimal comma); for the other locales a smoke test that the report renders and contains no raw keys instead of text.

### TASK-502: Markdown

- **Goal:** a GFM table, text bars (`█░`) in the table and a Mermaid `pie` / `xychart-beta` block (with a `--no-mermaid` switch). The format can be pasted into AI tools, PRs and wikis.
- **Tests:** golden.

### TASK-503: Print-ready HTML

- **Goal:** light theme by default and `prefers-color-scheme` for dark, `@media print` (page breaks, no background), inline SVG. Colors as CSS variables in the template, not in application components.
- **Scope:** `exporters/html.rs`, `exporters/constants.rs:41-218`.

### TASK-504: DOCX

- **Goal:** header, KPI table, project table with indented tasks, chart as an image (D4), footer with page number.
- **Dependencies:** a new dependency (e.g. `docx-rs`) to be approved. D4.
- **Tests:** unit: `word/document.xml` structure (sections, table row count). Manual: Word and LibreOffice.

### TASK-505: ODT (conditional)

- **Goal:** the DOCX counterpart. There is no mature crate, so ODT is assembled from an XML template in a ZIP.
- **Dependencies:** D1. Possible `zip` dependency (already used indirectly by spreadsheet-ods).

### TASK-506: `--entries` and `--no-notes`

- **Goal:** human formats can include an entries table (date, local times, task, duration, note). `--no-notes` removes notes from every format, for example for a report sent to a client.

### TASK-601: Table renderer and duration format

- **Problem:** F-11, F-12.
- **Goal:** one human `format_duration`, aligned tables (width computed for Unicode), decorations only in a TTY. Local date and time with the zone in the header.
- **Scope:** `cli/formatters/`, list handlers.

### TASK-602: Flow messages

- **Goal:** `▶ Code review (Client ACME) — start 14:02`, `■ Code review — 1h 05m (today in total 4h 50m)`. `status` shows name, project and time. Short IDs everywhere (8 characters); the resolver already accepts them (`find_prefix_id`).
- **Scope:** `shared/output.rs`, `handlers/constants.rs:133-137`, `flow_handler.rs`.

### TASK-603: Lists and help

- **Goal:** `project ls` shows rate and currency instead of the color. Help has examples (`after_help`), the export description lists all formats, and global flags have their own heading (`help_heading`).
- **Scope:** `parser/*`, `project_handler.rs`.

### TASK-701: No silent database creation, reads without writes

- **Problem:** F-22.
- **Goal:** per AD-13. An explicit `--db` to a missing file gives `STO_SQLITE_INIT`, exit 3 and a message with the path. Read commands perform no writes (schema initialization, migrations, config changes). When the database schema is older than the binary requires, a read command fails with a request to run the application or a write command, instead of migrating silently.
- **Scope:** `repositories/shared/mod.rs::establish_connection`, repository constructors (where schema initialization happens, decided at implementation), `persistence/shared.rs:17-30`, `src-tauri/src/bin/oxy.rs:23-53`.
- **Solution:** an open mode passed from the CLI (`ReadOnly`/`ReadWrite`, `CreateIfMissing` only for the default path). `SQLITE_OPEN_READ_ONLY` for reads.
- **Risk:** WAL in read-only mode requires an existing `-shm` file or a writable directory; check on Windows with the desktop application running. The first application start must still create the database.
- **Tests:** subprocess: `oxy --db missing.sqlite report --json` gives exit 3 and creates no file. Integration: a report during an open writing connection (simulating a running application) does not block longer than `busy_timeout`.
- **Acceptance:** no read test changes the checksum of the database file.

### TASK-702: Strict filter matching in machine mode

- **Problem:** F-23.
- **Goal:** with `--machine` (and with an `--exact` flag in human mode) `-p/-t` accept only a full ID, a unique ID prefix of at least 8 characters, or an exact name. No fragment matching and no `ends_with`. Interactive mode stays as convenient as today.
- **Scope:** `resolver/entity_resolver.rs:173-329`.
- **Tests:** resolver unit: a name fragment in strict mode gives `DOM_ENTITY_NOT_FOUND` with candidates in `details`.
- **Acceptance:** adding a project with a similar name changes the result of no `--machine` call that uses an ID.

### TASK-703: Empty period

- **Goal:** a period without entries gives exit 0 and a valid, empty document in every format: CSV with only the header, JSON/XML/TOML with empty arrays and zeros in `totals`, XLSX/ODS with headers, human reports with a translated "no data" message. Never text instead of a file in a data format.
- **Tests:** an empty-period golden for every format.

### TASK-704: Determinism and `contentHash`

- **Goal:** the same request on the same data gives identical bytes, except `generatedAt`. The document gets `meta.contentHash` (SHA-256 of the canonical form of the data without `generatedAt`); in JSONL it is in the header line. `report -o file --json` prints metadata on stdout: `{ path, format, variant, schemaVersion, range, entryCount, totalSeconds, contentHash }`. A job can skip delivery when the hash has not changed.
- **Scope:** `engine::reports` (hash computed from the model), `report_handler.rs`. Possible new dependency `sha2`.
- **Tests:** integration: two calls give the same bytes after zeroing `generatedAt`. Editing one entry changes the hash.

### TASK-705: Predictable file names

- **Goal:** `--output-dir DIR` writes a file named `oxy-report_<from>_<to>_<variant>.<ext>` (local dates, no colons, safe on Windows). `-o` stays for full control.
- **Tests:** unit tests of the name generator (single-day range, zone with an offset, characters forbidden on Windows).

### TASK-706: Pipeline documentation

- **Goal:** a section in `docs/manifesto/CLI.md` (and its wiki counterpart) describing: exit codes, stdout/stderr purity, recommended flags (`--machine`, `--tz`, presets or absolute `--from/--to`, filters by ID), the CSV column glossary, fetching schemas, `contentHash`. Example invocations: cron + bash, Task Scheduler + PowerShell, a generic CI step. No ready-made integrations.

### TASK-801/802: Export in the browser

- **Goal:** plugins in `src/plugins/exporters/` accept `ReportDocument` instead of `ExportPayload`. Missing formats are built or explicitly marked as unavailable in the browser (D7). XML moves to XSD v2, and the v1 copy in `reportXmlSchema.ts` and `schemas/xml/report/v1/` goes away.

### TASK-901: Localized terminal output

- **Goal:** human-facing texts from `handlers/constants.rs` and `formatters/constants.rs` move to the `cli` domain (10 locales). Constants in Rust remain only as keys. Texts in `--json` do not change.
- **Dependencies:** TASK-510, TASK-601, TASK-602.
- **Tests:** a test that stdout in `--json` is identical for `--lang pl` and `--lang en`; terminal golden for `en` and `pl`.

### TASK-902: A real user layer in errors

- **Problem:** F-21.
- **Goal:** `LocalizedUserMessage.message/suggestion/remediation` come from translations. `technical` and `code` stay in English. The layer is also returned in machine mode when `--lang` is given (an AI can show the message to the user). The `cli_machine_locale` key is merged into `cli_locale` or removed, because today it changes nothing.
- **Scope:** `error/cli_error.rs:195-260`, `error/envelope.rs`, `handlers/config_handler.rs`, `shared/validation.rs`, `docs/manifesto/CLI.md`.

### TASK-903: clap help

- **Goal:** decide and implement: either help stays in English (simpler, consistent with CLI tool conventions), or it is built dynamically from translations (clap `Command` instead of derive macros only).
- **Recommendation:** help in English, examples in `after_help` also in English. Translate results and errors, not syntax.

---

## 7. Testing Strategy

| Level | What it checks | Where |
| --- | --- | --- |
| Unit (AAA) | `resolve_range` across zones and DST changes; `build_report` (totals, clamping, patches, amounts); every exporter as a pure `ReportDocument → bytes` function | `src-tauri/tests/unit/`, `tests/unit/` |
| Golden | a fixed `ReportDocument` (injected clock and zone) → a reference file for every text format; for ZIP formats a comparison of selected XML parts | `src-tauri/tests/unit/cli/` |
| Integration (BDT) | handler → Engine → exporter on a temporary SQLite database; cross-format consistency (TASK-409); XSD validation | `src-tauri/tests/integration/cli/` |
| Subprocess | the real `oxy` binary: exit codes, stdout purity in `--json`, clap errors in the envelope, `-o -`, `-q`; timeout and no WebView window | `src-tauri/tests/integration/cli/` |
| Pipeline contract | the binary with no TTY and stdin closed: no prompts; two runs give the same bytes (except `generatedAt`); an empty period gives exit 0 and a valid file; a wrong `--db` path gives exit 3 without creating a file; `--lang` does not change data formats | `src-tauri/tests/integration/cli/` |
| Parity | Rust ↔ `EnginePlugin`: `resolve_range`, `build_report`, `start/stop`; extending `cli-parity-cases.json` | `tests/integration/cli/`, `CrossRuntimeParity.test.ts` |
| Architecture | exporters without access to Engine/Persistence; no date computation in CLI handlers (a rule on `Utc::now()` in `cli/handlers/`) | `tests/architecture/`, `src-tauri/tests/architecture/` |
| Mutation | Stryker for TS Engine changes (`resolve_range`, report builder) | `bun run test:mutation` |
| Manual (user) | how XLSX/ODS/DOCX/ODT/HTML look in Excel, Word and LibreOffice; printing HTML to PDF | R4/R5 gate |

Data tests use builders (`ProjectBuilder`, `TaskBuilder`, `TimeLogBuilder`, `aTimeLog()` etc.), with no hand-written literals.

---

## 8. Risks and Constraints

| Risk | Effect | Mitigation |
| --- | --- | --- |
| The JSON contract change (R3) breaks scripts | no known users today (D6), so the risk is mainly our own tests and fixtures | `schemaVersion` in every response, a CHANGELOG entry as a breaking change, fixtures updated in the same PR; from v2 every later shape change bumps `schemaVersion` |
| Translation quality across 10 locales (reports, terminal, errors) | odd or wrong messages in some languages | short keys and no sentences glued from fragments; full sentences with placeholders; `pl` reviewed by the user, the rest through the project's existing translation process |
| Different text length per locale breaks tables and DOCX/HTML layout | clipped columns, broken print | column width computed from the data, a golden test for `pl` and a smoke test for `ja` (full-width characters) |
| The time zone changes historical report results | "different numbers than yesterday" | every document shows the zone; `--tz UTC` reproduces the old behavior |
| New dependencies (chrono-tz, docx-rs, toml, possibly resvg) grow the binary and build time | slower CI, a bigger installer | each dependency is a separate decision; resvg only after D4 is accepted |
| Browser parity for 12 formats is a large scope | delay | R8 on its own; an explicit list of differences instead of silent gaps |
| Images in DOCX/ODT: not every reader supports SVG | missing chart | PNG as a fallback (D4) or a table with bars instead of an image in v1 |
| `report_handler.rs` and the exporters grow | files > 300 LOC | one file per format; the report layout extracted (TASK-501) |
| Read-only open (TASK-701) clashes with WAL or with the first application start | the report fails with the application open, or the application does not create the database | a Windows test with the desktop running; database creation stays for the default path; fall back to an RW open without writes if RO with WAL proves unstable |
| Strict matching in `--machine` (TASK-702) changes existing calls | a script using a name fragment stops working | consistent with D6 (no users); the error lists candidates with IDs to copy |

Rollback: every phase is a set of separate PRs merged with squash. Without a transition period (D6), reverting R3 or R4 means reverting the whole group of PRs of that phase; that is why every subphase leaves the CLI in a consistent, releasable state.

---

## 9. Decision Points

| ID | Question | Recommendation |
| --- | --- | --- |
| D1 | ~~ODS in the text group, is that ODT?~~ **Settled:** ODS (the Excel counterpart) gets the full variant, ODT (the DOCX counterpart) the limited variant | — |
| D2 | TOML: is there a concrete consumer? With many entries TOML is verbose, has no `null`, and almost no tool reads reports in TOML | **Decision 2026-11-14: cut.** |
| D3 | ~~Language of human reports?~~ **Settled:** i18n yes, but only with all 10 locales. Delivery: AD-10, AD-11, TASK-510/511, phase R9 | — |
| D4 | Charts in DOCX/ODT: SVG + PNG (resvg), native Office charts, or only tables with bars in v1? | v1: tables with bars; v2: SVG + PNG through resvg. XLSX with native charts from the start |
| D5 | JSON keys across the CLI: camelCase? | Yes, consistent with entities and ts-rs bindings |
| D6 | ~~Do we break the machine contract?~~ **Settled:** yes, at once and without a v1 mode; no known users, `schemaVersion` carries the information | — |
| D7 | Browser: format parity in the same release or later? | Later (R8); in R2 only model parity |
| D8 | Can a human report include entries (`--entries`)? An invoice often needs a "what I did" list | Yes, as an option; off by default |
| D9 | Approval for `chrono-tz` + `iana-time-zone`? | Yes, without them "today" cannot be computed correctly |
| D10 | `full` variant with edit history (audit) and patches? | Patches yes (`isPatch`); edit history behind a `--with-audit` flag |
| D11 | ~~Which scenario is "c) automatic adding"?~~ **Settled:** an external job pulls the report and sends it or adds it to a reporting system itself. No integrations and no import. Delivery: phase R7, AD-12, AD-13 | — |
| D12 | clap help translated or in English (TASK-903)? | In English |

### D11: the "pull" model in a pipeline

```text
job (cron / CI / scheduler)
  └─ oxy --machine --db <path> report --last-week --tz Europe/Warsaw \
         --format csv --variant full --output-dir ./out
       ├─ stdout: metadata { path, contentHash, entryCount, ... }
       ├─ file:   ./out/oxy-report_2026-11-02_2026-11-09_full.csv
       └─ exit:   0 ok · 2 syntax · 3 database · 4 entity
  └─ the job decides: send / skip (same hash) / report an error
```

oxy is responsible for a correct, stable and predictable result. Delivery, authentication and retries belong to the job.

---

## 10. Definition of Done

- Every command with a date range uses one Engine function and states the zone. The DST test passes in Rust and TS.
- `oxy report --format X --variant V` works for every pair in matrix 3.3. The cross-format consistency test passes.
- Every command with `--json` returns an envelope with `schema`/`schemaVersion`. Errors (parser errors included) have structured `details`. JSON Schema and XSD v2 are published.
- CLI handlers compute neither metrics nor date boundaries (architecture test). Exporters do not import Engine/Persistence (architecture test).
- Human reports and (after R9) terminal output and error messages work in all 10 locales, with one source of translations. The key completeness test passes. `--json` is identical regardless of `--lang`.
- `report export`, `report tree`, `ReportTreeDto` and XML v1 export no longer exist in the CLI.
- The pipeline contract test passes: no prompts without a TTY, a deterministic result with `contentHash`, a valid empty period, an error instead of a new database on a wrong `--db` path, strict filters in `--machine`.
- CLI.md has a pipelines section with the column glossary and example invocations.
- The manual session from the analysis reproduces none of F-01..F-20.
- `bun run test`, `typecheck`, `lint`, `test:rust`, `lint:rust`, `fmt:rust:check`, `test:arch:rust` pass, and `test:mutation` passes for the changed TS Engine.
- Updated: `docs/manifesto/CLI.md` (commands, flags, contract, codes), `ENGINEERING.md` (the Engine builds reports, exporters as projections), `MASTERMAP.md` (phase 19F marked as covered), `CHANGELOG.md`, `README.md` (format list), wiki (reports section in 6 locales).
