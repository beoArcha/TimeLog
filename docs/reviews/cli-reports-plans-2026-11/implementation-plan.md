# Implementation Plan: CLI UX and Reports → Release 1.16

> Archived English translation. Original (Polish) created 2026-11-11 22:56 CET, last modified 2026-11-14 13:23 CET. See [README.md](README.md) for what happened to this plan.

Status: accepted 2026-11-11 (I1–I4 as recommended; I5: further Antigravity instances have no usage quota and are excluded). Execution: W1 started.
Source of requirements: [`remediation-plan.md`](remediation-plan.md). That plan says **what** to build (tasks `TASK-xxx`, acceptance criteria). This one says **who, in what order, on which branch and at what cost**. Acceptance criteria are not repeated; every item refers to the `TASK-xxx` cards.
Mode: multi-agent, per `.agents/rules/multi_agent_workflow_standards.md`.

---

## 1. Goal and Scope

**Goal:** deliver phases R1–R7 and R9 of the remediation plan plus R8.1 (browser exporters on `ReportDocument`). Finish by updating the documentation and releasing **1.16.0**.

**Out of scope for 1.16** (recommendation, decision I2):

- R8.2: new formats in the browser (DOCX, ODT, TOML, JSONL). In 1.16 the browser gets an explicit list of differences in CLI.md.
- Charts as images in DOCX/ODT (D4, v2). In 1.16 these documents have tables with bars; XLSX and HTML have full charts.

**Version:** `metadata.json` is at `1.14.4` today. Main uses even minors, and CI bumps `release` on every merge to main (`scripts/bump_versions.js --main`). Moving to 1.16 is a manual minor change in the last PR (decision I3).

---

## 2. Baseline

- Requirements, findings F-01..F-23 and task cards: `remediation-plan.md`, sections 2 and 6.
- Settled: D1 (full ODS, limited ODT), D3 (i18n for 10 locales), D6 (break the contract with no transition period), D11 (pull in a pipeline, no integrations).
- Available models (checked with `orchestrator_capabilities` on 2026-11-11):

| Slot | Provider / instance | Model | Role |
| --- | --- | --- | --- |
| **MAIN** | Claude | Opus 5.5 (this session) | orchestration, briefs, review, integration, contact with the owner |
| **S** | Claude | Sonnet 5.5 | harder implementation: Engine, TS↔Rust parity, contracts, persistence |
| **H** | Claude | Haiku 5.5 | small mechanical changes: flags, constants, help, version |
| **B** | Antigravity instance B | Gemini 3.8 Flash | well-specified tasks that follow a pattern: exporters, tests, moving strings |
| **N** | Antigravity instance N | Gemini 3.8 Flash | like B, plus translations (10 locales) and wiki (6 locales) |
| **F** | Claude | Fable 5.2 | sparingly: at most 2–3 targeted reviews (section 4, AD-4) |

Further Antigravity instances, Mistral and Pi are available but unused because they were not selected. Antigravity also offers Claude Sonnet 4.6, kept as a reserve when slot S is busy for more than one wave.

---

## 3. Target State: Contents of Release 1.16

- Engine builds `ReportDocument` v2 (Rust + mirrored `EnginePlugin`). CLI and browser export from the same model.
- `oxy report --format {table,json,jsonl,csv,xml,toml,xlsx,ods,md,html,docx,odt} --variant {summary,full}`; `report export`/`report tree` removed.
- `--json` contract with `schema`/`schemaVersion` for every command, structured errors, JSON Schema and XSD v2.
- Time zone, presets for jobs, no silent database creation, strict filters in `--machine`, `contentHash`.
- Human reports, terminal output and error messages in 10 locales.
- Updated CLI.md, ENGINEERING.md, MASTERMAP.md, README.md, CHANGELOG.md and wiki (6 locales). Version 1.16.0.

---

## 4. Execution Decisions

| ID | Decision | Rationale |
| --- | --- | --- |
| AD-1 | **Assign models by risk, not by volume.** S gets tasks that define a contract or a pattern, where a mistake spills into other PRs (Engine, parity, types, envelope, persistence, translator). B/N get "follow the pattern" tasks once the pattern is merged. H gets changes up to ~80 LOC with no design decisions. | The cheapest model that is likely to pass review on the first try. A review fix costs more than the price difference between models. |
| AD-2 | **Pattern first, then fan-out.** In each group S (or MAIN, in a brief with a ready skeleton) does the first PR; similar follow-up PRs go to B/N with a reference to the merged pattern. | Example: S does XLSX, then N does ODS on that pattern; S defines the envelope on the flow commands, then B/N move the remaining commands. |
| AD-3 | **MAIN writes briefs and reviews but does not implement.** Exception: review fixes up to ~20 LOC (T3 rules: the orchestrator does small fixes itself, without a new delegate). | Opus is the most expensive fixed cost; its time goes to briefs, review and integration. |
| AD-4 | **Fable at most 3 times:** F1, review of the `ReportDocument` contract and the `engine::reports` API before the R2 fan-out (PR-14); F2, consistency audit of the integrated contract (envelopes, schemas, CSV columns, exit codes) before the version bump; F3 (reserve), escalation when a task fails review twice with S. Each call gets a closed question, a file list and an answer limit. | The two places where a mistake costs most: the contract that ~25 PRs build on, and the consistency of breaking changes before a release. |
| AD-5 | **Effort:** S `medium` (Engine, parity, persistence: `high`), H `low`, B/N `thinking_level: medium` (XSD, translations: `high`), F `high`. MAIN review: `medium`. | Higher effort only where subtle mistakes are likely (DST, totals, parity). |
| AD-6 | **Isolation:** every worker works in its own worktree (`delegate_task` with `isolation: "worktree"`), on a branch from `main` or chained from its predecessor's branch (section 3.4 of the multi-agent rules). | Required by the rules; parallel writes in one tree are forbidden. |
| AD-7 | **One shared `CARGO_TARGET_DIR` per slot** (`target-S`, `target-B`, `target-N`, `target-H` outside the repository). | Otherwise every new worktree compiles Tauri from scratch. One directory per slot keeps incremental builds without locks between parallel slots. Large savings in time and waiting tokens. |
| AD-8 | **Conflict-sensitive resources have one owner per wave:** `src-tauri/Cargo.toml`/`Cargo.lock` (new dependencies), `parser/*.rs`, `shared/output.rs`, `handlers/constants.rs`, `tests/shared/fixtures/cli-parity-cases.json`, `src/bindings/`, i18n dictionaries, `docs/manifesto/CLI.md`. Two PRs of the same wave never touch the same resource (section 6, "Resources" column). | Rule 2.5.2: one active writer per file. |
| AD-9 | **Documentation:** every PR updates its own part of CLI.md (AGENTS.md: documentation in the same change). MAIN collects the CHANGELOG in PR-48 from the "Changelog:" lines of the PR descriptions. | 40 PRs editing one CHANGELOG block means guaranteed conflicts. The exception covers only the CHANGELOG and is explicit. |
| AD-10 | **Gates:** MAIN review after every PR; owner approval after every wave (a batch of PRs with descriptions and evidence), then sequential squash merges. Phase R gates as in the remediation plan. | Approving each of ~48 PRs separately would stall the work (decision I1). |
| AD-11 | **Graphify before every wave:** `bun run graphify:update`, then a blast-radius check for the wave's files, with the result written into the briefs. | Rule 8.2. The Graphify MCP server is not connected to this session, so the `graphify-out/` CLI is used. |

---

## 5. Execution Waves

Parallel slots: S, B, N, H (at most 4 workers at once). `→` means a PR chain (branch from the predecessor).

| Wave | Phase | S (Sonnet 5.5) | B (Gemini) | N (Gemini) | H (Haiku 5.5) | Gate |
| --- | --- | --- | --- | --- | --- | --- |
| **W0** | preparation | — | — | — | — | MAIN: freeze plans, graphify, explain the `Cargo.lock` change, decisions I1–I5 |
| **W1** | R1 + R7 (early) | PR-01 → PR-02 | PR-05 | PR-06 | PR-07 | — |
| **W2** | R1 + R7 | PR-03 → PR-04 | PR-15 (renderer, new files), then PR-08 (chained from PR-03) | PR-10 | PR-09 | **R1 gate** |
| **W3** | R2 (contract) | PR-11 (+ **F1**) | PR-16 (after PR-11) | — | — | — |
| **W4** | R2 | PR-12 → PR-13 | — | PR-17 (after PR-12) | — | — |
| **W5** | R2 + R3 | PR-14 (TS parity) | — | — | PR-18 | **R2 gate** |
| **W6** | R3 | PR-19 (envelope, pattern) | — | — | — | — |
| **W7** | R3 | PR-22 (JSON Schema) | PR-20 | PR-21 | PR-23 | **R3 gate** |
| **W8** | R4 | PR-24 (registry) | — | — | — | — |
| **W9** | R4 | PR-27 (XLSX) | PR-25 | PR-26 | PR-29 (TOML) | — |
| **W10** | R4 + R7 | PR-28 (XML/XSD) | PR-30 (ODS) | PR-31 | PR-32 | — |
| **W11** | R4 + R7 + R6 | PR-33 (`contentHash`) | PR-34 (consistency) | PR-35 | PR-36 (chained from PR-35) | **R4, R6, R7 gates** (TASK-706 documentation in PR-48) |
| **W12** | R5 | PR-37 (translator) | — | — | — | — |
| **W13** | R5 | PR-38 (layout + SVG) → PR-41 (DOCX) | PR-40 (MD) | PR-39 (translations) | — | — |
| **W14** | R5 + R9 | PR-44 (i18n errors) | PR-42 (HTML) | PR-43 (terminal i18n) | PR-45 | **R5 gate** |
| **W15** | R5 + R8.1 + R9 | PR-46 (TS exporters) | PR-47 (ODT) | — | — | **R8.1, R9 gates** |
| **W16** | release | **F2** | — | PR-49 (wiki) | PR-50 (version) | MAIN: PR-48 (docs + CHANGELOG), full verification, **release gate** |

Critical path: PR-01 → PR-11 → PR-12 → PR-19 → PR-24 → PR-27 → PR-37 → PR-38 → PR-46 → release. Slots B/N/H fill the waves with tasks off the critical path.

---

## 6. PR Register

Legend: **LOC** is a net estimate (without bindings and golden files). **Resources** are conflict-sensitive files (AD-8). Acceptance criteria are in the `TASK-xxx` cards of the remediation plan.

### Phase R1: correctness (+ early R7)

| PR | Branch | TASK | Slot | LOC | Depends on | Resources | Worker verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-01 | `feat/engine-timezone-range-resolution` | 101 (Engine, Rust) | S high | 250 | — | Cargo.toml (chrono-tz, iana-time-zone) | `cargo test` (filter: range), `lint:rust`, `fmt:rust:check` |
| PR-02 | `feat/engine-timezone-range-browser-parity` | 101 (TS + parity) | S high | 200 | PR-01 | — | `bun x vitest run` on parity, `typecheck`, `lint` |
| PR-03 | `feat/cli-zoned-periods-and-presets` | 101 (CLI), 102 | S | 250 | PR-02 | parser/tier2+tier3, cli-parity-cases.json | `cargo test` cli, CLI parity test, `test:arch:rust` |
| PR-04 | `fix/engine-idempotent-timer-start` | 104 | S high | 200 | PR-01 (slot queue) | cli-parity-cases.json | Engine parity TS↔Rust, `cargo test` timer |
| PR-05 | `fix/cli-untruncated-machine-log-list` | 103 | B | 80 | — | — | `cargo test` log, subprocess |
| PR-06 | `fix/cli-parser-errors-machine-envelope` | 106 | N | 120 | — | `bin/oxy.rs` | subprocess `--json` |
| PR-07 | `feat/cli-stop-if-running` | 105 | H | 60 | — | parser/tier1 | `cargo test` flow |
| PR-08 | `feat/cli-confirm-log-removal` | 108 | B | 120 | PR-03 (parser) | parser/tier2 | unit with a fake Prompter |
| PR-09 | `fix/cli-quiet-mode-identifiers` | 107 | H | 100 | PR-06 | shared/output.rs | subprocess `-q` |
| PR-10 | `fix/persistence-no-implicit-db-creation` | 701 | N high | 200 | — | `repositories/shared`, `bin/oxy.rs` (after PR-06) | subprocess (missing file → exit 3), concurrent write test |

`TASK-702` (strict filters) moves to R3 (PR-21) because it touches the resolver and the errors at the same time as `TASK-302`. `TASK-109` (`-o -`) goes into PR-24, because `report export` disappears anyway.

### Phase R2: report model

| PR | Branch | TASK | Slot | LOC | Depends on | Resources | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-11 | `feat/types-report-document-contract` | 201 | S + **F1** | 200 | PR-03 | `src/bindings/` | regenerate bindings, `cargo test` serialization, `typecheck` |
| PR-12 | `feat/engine-report-document-builder` | 202 (tree, totals, entries) | S high | 350 | PR-11 | — | Engine unit tests with builders |
| PR-13 | `feat/engine-report-billing-and-days` | 203 | S high | 250 | PR-12 | — | unit (currencies, banker's rounding) |
| PR-14 | `feat/engine-report-document-browser-parity` | 204 | S high | 350 | PR-13 | cli-parity-cases.json | `CrossRuntimeParity.test.ts`, Stryker mutation for new code |
| PR-15 | `feat/cli-table-renderer-and-duration-format` | 601 (new files in `formatters/`; wiring into handlers in PR-35) | B | 200 | — | — | renderer unit tests (Unicode width, `ja`) |
| PR-16 | `test/architecture-exporter-isolation` | 205 | B | 150 | PR-11 | — | `test:arch:rust`, `bun run test` arch |
| PR-17 | `refactor/cli-report-handler-delegates-to-engine` | 202 (handler) | N | 200 (mostly deletions) | PR-12 | — | `cargo test` report, golden JSON |
| PR-18 | `feat/cli-strict-machine-entity-resolution` | 702 | H→S* | 150 | PR-03 | resolver | resolver unit tests |

\* PR-18 starts with H. If MAIN decides in the brief that it needs design decisions, it moves to S.

### Phase R3: machine contract

| PR | Branch | TASK | Slot | LOC | Depends on | Resources | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-19 | `feat/cli-machine-envelope-flow-commands` | 301 (envelope type + start/stop/switch/status) | S | 300 | PR-09, PR-14 | shared/output.rs, cli-parity-cases.json | contract test, subprocess |
| PR-20 | `feat/cli-machine-envelope-entity-commands` | 301 (project/task/log) | B | 250 | PR-19 | entity handlers | contract test |
| PR-21 | `feat/cli-structured-error-details` | 302 | N high | 200 | PR-19, PR-18 | `types/cli.rs`, `src/bindings/` | subprocess (candidates in `details`) |
| PR-22 | `feat/cli-json-schema-publication` | 408 | S | 200 | PR-19 | Cargo.toml (schema generator) | `report schema --format json`, example validation |
| PR-23 | `feat/cli-machine-envelope-subsystems` | 301 (config/sink/mask/doctor/db) | H | 200 | PR-19 | subsystem handlers | contract test |
| — | (in PR-20) | 303 status/today/dashboard | B | — | — | — | — |

### Phase R4: data exporters (+ R7)

| PR | Branch | TASK | Slot | LOC | Depends on | Resources | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-24 | `feat/cli-report-format-registry` | 401, 109 | S | 300 | PR-17, PR-19 | parser/tier3, exporters/mod.rs | parser unit tests, subprocess `-o -` |
| PR-25 | `feat/report-json-and-jsonl-v2` | 402 | B | 200 | PR-24 | — | golden, round-trip |
| PR-26 | `feat/report-csv-v2` | 403 | N | 200 | PR-24 | — | golden, BOM, formulas |
| PR-27 | `feat/report-xlsx-sheets-and-chart` | 405 | S | 300 | PR-24 | — | ZIP structure read |
| PR-28 | `feat/report-xml-v2-schema` | 404 | S | 300 | PR-24 | `schemas/xml/report/v2/` | XSD validation of both variants |
| ~~PR-29~~ (cut, D2) | `feat/report-toml` | 407 | H | 150 | PR-24 | Cargo.toml (`toml`) | golden (conditional on D2) |
| PR-30 | `feat/report-ods-v2` | 406 | B | 200 | PR-27 | — | ZIP structure read |
| PR-31 | `feat/report-empty-period-outputs` | 703 | N | 150 (mostly tests) | PR-25, PR-26 | golden files | empty-period golden |
| PR-32 | `feat/cli-report-output-dir` | 705 | H | 100 | PR-24 | — | file-name unit tests |
| PR-33 | `feat/report-content-hash-and-export-metadata` | 704 | S | 200 | PR-25 | Cargo.toml (`sha2`) | determinism across two runs |
| PR-34 | `test/report-cross-format-consistency` | 409 | B | 200 | PR-25..30 | — | consistency test |

### Phase R6: terminal (after R3, because it shares `output.rs`)

| PR | Branch | TASK | Slot | LOC | Depends on | Resources | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-35 | `feat/cli-readable-timer-flow-messages` | 602 | N | 200 | PR-15, PR-23 | shared/output.rs, handlers/constants.rs | terminal golden |
| PR-36 | `docs/cli-help-examples-and-billing-columns` | 603 | H | 150 | PR-35 | parser/* | `oxy --help` snapshot |

### Phase R5: human reports (+ i18n)

| PR | Branch | TASK | Slot | LOC | Depends on | Resources | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-37 | `feat/native-translator-shared-dictionaries` | 510, 511 | S | 250 | PR-24 | dictionaries (read) | translator unit tests, completeness test |
| PR-38 | `feat/report-human-layout-and-svg-charts` | 501 (+ `en` keys) | S | 300 | PR-37 | `report.json` (`en` only), `keys/report.ts` | `en` golden |
| PR-39 | `i18n/report-human-layout-translations` | 501 (remaining 9 locales) | N high | — (JSON) | PR-38 | `report.json` | completeness test, `pl` golden |
| PR-40 | `feat/report-markdown` | 502 | B | 200 | PR-38 | — | golden |
| PR-41 | `feat/report-docx` | 504 | S | 300 | PR-38 | Cargo.toml (`docx-rs`) | `document.xml` structure |
| PR-42 | `feat/report-html-print-layout` | 503 | B | 250 | PR-38 | — | golden |
| PR-45 | `feat/report-entries-and-no-notes` | 506 | H | 100 | PR-40..42 | — | golden with `--entries` |
| PR-47 | `feat/report-odt` | 505 | B | 300 | PR-41 | Cargo.toml (`zip`, if needed) | `content.xml` structure |

### Phase R9: terminal and error i18n

| PR | Branch | TASK | Slot | LOC | Depends on | Resources | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-43 | `i18n/cli-terminal-messages` | 901 | N high | 300 (+ JSON) | PR-35, PR-37 | `cli.json`, `keys/cli.ts`, handlers/constants.rs | `--json` identical for `pl`/`en`, `pl` golden |
| PR-44 | `feat/cli-localized-error-user-layer` | 902 | S | 200 | PR-21, PR-37 | error/*, config_handler | subprocess `--lang pl` |
| — | — | 903 | — | — | — | — | no PR: help in English (D12), described in CLI.md (PR-48) |

### Phase R8.1: browser

| PR | Branch | TASK | Slot | LOC | Depends on | Resources | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PR-46 | `refactor/browser-exporters-report-document` | 801 | S | 350 | PR-14, PR-28 | `src/plugins/exporters/*`, `IExporterPlugin.ts` | `bun run test`, `typecheck`, `lint`, export E2E |

### Release

| PR | Branch | Scope | Slot | Depends on | Verification |
| --- | --- | --- | --- | --- | --- |
| — | — | **F2:** consistency audit of the integrated contract on `main` | F high | everything above | report listing inconsistencies → fixes by the owners |
| PR-48 | `docs/cli-reports-contract-and-pipelines` | CLI.md (consolidation, pipelines section, column glossary, browser differences), ENGINEERING.md, MASTERMAP.md (19F covered, R8.2 as planned), README.md, USER_GUIDE.md, CHANGELOG.md (`Added/Changed/Removed/Fixed in 1.16.0`, breaking-changes section) | MAIN | F2 | `bun run docs:validate` |
| PR-49 | `docs/wiki-reports-and-cli-update` | wiki, 6 locales | N | PR-48 | `bun run docs:validate` |
| PR-50 | `chore/release-version-1-16` | `metadata.json` → 1.16.0, `bun run metadata:sync`, `metadata:check` | H | PR-48, PR-49 | `metadata:check`, full suite (section 7) |

---

## 7. Testing and Verification Strategy

**Worker (before the completion report):** only the commands in the "Verification" column plus `lint`/`typecheck` for its language. It does not run the full suite; that costs without adding value at this stage.

**MAIN (after review, before the wave batch):** in the integration worktree, in parallel in the background, per the "Unified Verification Gate":

- `bun run test`, `bun run typecheck`, `bun run lint`
- `bun run test:rust`, `bun run lint:rust`, `bun run fmt:rust:check`, `bun run test:arch:rust`
- `bun run test:e2e` when the wave touches UI or browser export (W15)
- `bun run test:mutation` for TS Engine changes (W2, W5)
- the manual session from the UX analysis on a built `oxy` binary (temporary `--db` database) at the R1, R4 and R7 gates

`bun run check` and `test:quality` chain steps with `;`, so their exit code covers only the last step. MAIN runs the steps separately.

**Owner (phase gates):** how XLSX/ODS/DOCX/ODT/HTML look in Excel, Word and LibreOffice (R4, R5), and the quality of the Polish translations (R5, R9).

**Documentation (PR-48, PR-49):** only `bun run docs:validate` (testing_standards §11).

---

## 8. Risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Gemini Flash misses project conventions (comments, AAA/BDT, max 2 nested ifs, constants in `constants.rs`) | more review rounds | brief with a link to the merged pattern and the rule list from section 4 of the multi-agent rules; after 2 failed rounds the task moves to S |
| The `ReportDocument` contract turns out awkward in R4/R5 | type change after 10+ PRs | F1 before the fan-out; the first exporters (PR-25, PR-27) right after R2 as a contract test; a type change stays cheap until W9 |
| Conflicts in shared files | lost worker hours | AD-8, "Resources" column, chains instead of parallel work on the same files |
| Long Tauri builds in worktrees | time cost and agents waiting | AD-7 (`CARGO_TARGET_DIR` per slot), targeted `cargo test` in workers |
| CI bumps `release` on every merge to main (`[skip ci]` commits) | conflict with manually setting 1.16.0 | PR-50 last; after the merge check that the automatic bump did not change the minor (decision I3) |
| Local, uncommitted change to `src-tauri/Cargo.lock` in the main tree | confusing diffs during integration | W0: inspect, then discard or commit before starting; worktrees are created from `origin/main` |
| Scope (≈48 PRs) | a drawn-out release | phase gates allow stopping after R4 or R7 with a working, consistent CLI; R5/R9/R8.1 can move to 1.18 without breaking earlier phases |
| Fable used beyond the plan | cost | hard limit of 3 calls; each one is announced before it runs |

Rollback: every PR is one squash commit on `main`. Waves end with a gate, so a revert affects at most one wave.

---

## 9. Decision Points (before W1)

| ID | Question | Recommendation |
| --- | --- | --- |
| I1 | Does the owner approve each PR separately or a batch at the end of a wave? | A batch per wave (AD-10); sequential merges after the owner's "ok" |
| I2 | What goes into 1.16: everything except R8.2 and images in DOCX/ODT? | Yes |
| I3 | Release number: `1.16.0` (reset `release`), and what about the 1.15 line (odd minor = release)? | `1.16.0`; the 1.15 line is skipped, unless the owner wants to ship 1.15 from the current `main` before starting |
| I4 | Do we accept the open decisions of the remediation plan as recommended (D2 TOML stays, D4 tables in DOCX/ODT, D5 camelCase, D7, D8 `--entries`, D9 chrono-tz, D10 patches yes / audit behind a flag, D12 help in English)? | Yes; D9 is needed already in W1 |
| I5 | Do we use only Antigravity instances B and N (no further instances)? | Yes, as the owner indicated; further instances only as a reserve with the owner's consent |

---

## 10. Definition of Done

- Every PR in section 6 (except those reverted by a decision) merged as a single squash commit.
- Gates R1–R7, R8.1 and R9 passed. The definition of done in `remediation-plan.md`, section 10, met.
- F2 reports no open inconsistencies, or each has a merged fix.
- The full verification from section 7 passes on `main` after PR-50, with actual results in the final report.
- `metadata.json` = `1.16.0`, `bun run metadata:check` returns `[OK]`, CHANGELOG has `in 1.16.0` sections with a list of breaking changes.
- Final report: list of PRs with links, models used and the number of Fable calls, anything skipped or moved to 1.18.
