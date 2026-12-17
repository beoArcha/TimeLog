# Limits

One document for every number the project holds itself to. Tests and configuration read their values from the tables
below, and every other document links to the matching section instead of repeating the number. Dated records
(`docs/reviews/`, `CHANGELOG.md`) keep the numbers they recorded and are exempt.

Each row in a table is a `key -> value` pair: `Key | Value | Unit | Applies to | Why | Enforced by`.

## File length

| Key | Value | Unit | Applies to | Why | Enforced by |
| --- | --- | --- | --- | --- | --- |
| `loc.source.warning` | 400 | physical lines | Source files (`.ts`, `.tsx`, `.js`, `.rs` outside test paths) | Review for cohesion and decomposition opportunities | `file-length` TS arch rule |
| `loc.source.error` | 600 | physical lines | Source files (`.ts`, `.tsx`, `.js`, `.rs` outside test paths) | Architecture-test violation unless an explicitly reviewed exception is accepted | `file-length` TS arch rule |
| `loc.test.warning` | 600 | physical lines | Test files (`tests/**`, `src-tauri/tests/**`, `*.test.ts(x)`, `*.spec.ts`) | Review for cohesion and decomposition opportunities | `file-length` TS arch rule |
| `loc.test.error` | 900 | physical lines | Test files (`tests/**`, `src-tauri/tests/**`, `*.test.ts(x)`, `*.spec.ts`) | Architecture-test violation unless an explicitly reviewed exception is accepted | `file-length` TS arch rule |

## Nested if depth

| Key | Value | Unit | Applies to | Why | Enforced by |
| --- | --- | --- | --- | --- | --- |
| `ifs.max-depth` | 2 | levels | TypeScript and Rust source | Rule of 3 Ifs: deeper nesting becomes an arrow anti-pattern | `max-nested-ifs` TS arch rule and Rust `max_nested_ifs_test` |

## Pull request size

| Key | Value | Unit | Applies to | Why | Enforced by |
| --- | --- | --- | --- | --- | --- |
| `pr.target.min` | 100 | net diff LOC | Pull requests | Smaller changes lose context and are harder to review meaningfully | review |
| `pr.target.max` | 300 | net diff LOC | Pull requests | Keep each PR cohesive and auditable by humans and automated reviewers | review |
| `pr.ceiling` | 400 | net diff LOC | Pull requests (excluding lockfiles, generated bindings, large fixtures) | Above the ceiling the work is split before dispatch | review |

## Test timeouts

| Key | Value | Unit | Applies to | Why | Enforced by |
| --- | --- | --- | --- | --- | --- |
| `test.vitest.timeout` | 5 | seconds | Vitest per-test timeout | Slow tests are made cheaper instead of raising the timeout | `vite.config.ts` reads the row |
| `test.max-duration` | 60 | seconds | Any single test | A test that needs longer is a defect to fix | review |
| `test.local.max-workers` | 50 | percent | Local Vitest run next to Cargo | Prevents CPU starvation under parallel Cargo load | review |

## Coverage

| Key | Value | Unit | Applies to | Why | Enforced by |
| --- | --- | --- | --- | --- | --- |
| `coverage.global.lines` | 40 | percent | Global coverage thresholds | Minimum covered lines across the project | `vite.config.ts` reads the row |
| `coverage.global.functions` | 60 | percent | Global coverage thresholds | Minimum covered functions across the project | `vite.config.ts` reads the row |
| `coverage.global.branches` | 50 | percent | Global coverage thresholds | Minimum covered branches across the project | `vite.config.ts` reads the row |
| `coverage.global.statements` | 60 | percent | Global coverage thresholds | Minimum covered statements across the project | `vite.config.ts` reads the row |
| `coverage.features.lines` | 60 | percent | `src/features/**` | Feature views carry primary user flows | `vite.config.ts` reads the row |
| `coverage.features.functions` | 60 | percent | `src/features/**` | Feature views carry primary user flows | `vite.config.ts` reads the row |
| `coverage.features.branches` | 50 | percent | `src/features/**` | Feature views carry primary user flows | `vite.config.ts` reads the row |
| `coverage.features.statements` | 60 | percent | `src/features/**` | Feature views carry primary user flows | `vite.config.ts` reads the row |
| `coverage.plugins.lines` | 40 | percent | `src/plugins/**` | Browser runtime plugins mirror the native engine | `vite.config.ts` reads the row |
| `coverage.plugins.functions` | 40 | percent | `src/plugins/**` | Browser runtime plugins mirror the native engine | `vite.config.ts` reads the row |
| `coverage.plugins.branches` | 40 | percent | `src/plugins/**` | Browser runtime plugins mirror the native engine | `vite.config.ts` reads the row |
| `coverage.plugins.statements` | 40 | percent | `src/plugins/**` | Browser runtime plugins mirror the native engine | `vite.config.ts` reads the row |
| `coverage.common.lines` | 40 | percent | `src/common/**` | Shared hooks, contexts and engine routers | `vite.config.ts` reads the row |
| `coverage.common.functions` | 50 | percent | `src/common/**` | Shared hooks, contexts and engine routers | `vite.config.ts` reads the row |
| `coverage.common.branches` | 40 | percent | `src/common/**` | Shared hooks, contexts and engine routers | `vite.config.ts` reads the row |
| `coverage.common.statements` | 50 | percent | `src/common/**` | Shared hooks, contexts and engine routers | `vite.config.ts` reads the row |
| `coverage.layouts.lines` | 50 | percent | `src/layouts/**` | Layout builders and runtime layout orchestration | `vite.config.ts` reads the row |
| `coverage.layouts.functions` | 40 | percent | `src/layouts/**` | Layout builders and runtime layout orchestration | `vite.config.ts` reads the row |
| `coverage.layouts.branches` | 40 | percent | `src/layouts/**` | Layout builders and runtime layout orchestration | `vite.config.ts` reads the row |
| `coverage.layouts.statements` | 50 | percent | `src/layouts/**` | Layout builders and runtime layout orchestration | `vite.config.ts` reads the row |
| `coverage.components.lines` | 60 | percent | `src/components/**` | Composite components combine feature and UI primitives | `vite.config.ts` reads the row |
| `coverage.components.functions` | 45 | percent | `src/components/**` | Composite components combine feature and UI primitives | `vite.config.ts` reads the row |
| `coverage.components.branches` | 40 | percent | `src/components/**` | Composite components combine feature and UI primitives | `vite.config.ts` reads the row |
| `coverage.components.statements` | 65 | percent | `src/components/**` | Composite components combine feature and UI primitives | `vite.config.ts` reads the row |

## Task card size

| Key | Value | Unit | Applies to | Why | Enforced by |
| --- | --- | --- | --- | --- | --- |
| `card.size.s.max` | 50 | LOC | S-sized task cards | Small cards are focused single units of work | review |
| `card.size.m.max` | 200 | LOC | M-sized task cards | Medium cards span one bounded change; L is above M and must be split before dispatch | review |

## Rules core size

| Key | Value | Unit | Applies to | Why | Enforced by |
| --- | --- | --- | --- | --- | --- |
| `rules.core.max-lines` | 300 | lines | Always-loaded rules core (`AGENTS.md`) | A short core keeps the always-on contract readable in context | `docs:validate` rules core line count (`checkCoreLineLimit`) |
