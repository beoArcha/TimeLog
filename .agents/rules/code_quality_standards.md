---
trigger: always_on
---

# Code Quality Standards

These rules define measurable code quality constraints shared across frontend, backend and repository scripts.

## 1. Lines of Code (LOC)

LOC thresholds are architectural quality gates, not automatic instructions to split every file. The warning and error
limits for source files and test files live in [File length](../../docs/manifesto/LIMITS.md#file-length); this file
defines their meaning and does not repeat the values.

| Classification | Required action |
| --- | --- |
| Normal | No action required |
| Warning | Review file cohesion, responsibilities and decomposition opportunities |
| Error | Requires explicit Code Review assessment and justification, unless downgraded by an accepted exception |

### 1.1. Scope

LOC enforcement applies to project-owned source and test files with the following extensions:

- `.rs`
- `.ts`
- `.tsx`
- `.js`

The architecture rule [`file-length`](../../tests/architecture/rules/file-length.rule.ts) scans the source and test
roots (including Rust files under `src-tauri/src/` and `src-tauri/tests/`) in one place and counts physical lines. Rust
is covered by the same TypeScript architecture rule because this check enforces file length, not Rust syntax; there is
no separate Cargo LOC architecture test.

Exempt patterns live in [`tests/architecture/loc-policy.json`](../../tests/architecture/loc-policy.json): data and
asset files (`json`, `toml`, `yaml`, `svg`, `md`, `css`, lockfiles), generated bindings under `src/bindings/`,
fixtures under `tests/shared/fixtures/`, dependencies, build output and temporary tool directories. The policy file
lists only exclusions and downgrades, never limit values.

Do not apply these thresholds indiscriminately to documentation, JSON, generated files, configuration files, dependencies, build output or other non-source artifacts.

The LOC counting convention must be defined once by the architecture-test implementation, documented alongside that test and applied consistently across the supported file types. Do not mix physical-line and logical-code-line measurements.

### 1.2. Review and Exceptions

- A file exceeding the warning limit must be reviewed for responsibility cohesion and possible decomposition.
- A file exceeding the error limit is an architecture-test violation unless a downgrade is accepted during Code Review.
- A downgrade is one entry in [`tests/architecture/loc-policy.json`](../../tests/architecture/loc-policy.json) naming
  exactly one file (no globs, no directories), the measured physical line count when it was added (`ceiling`), a
  `reason` and the `card` that will decompose the file — or `TBD (<phase> planning)` until that card exists. The
  numeric limits stay in [File length](../../docs/manifesto/LIMITS.md#file-length).
- A downgrade turns that file's error into a warning for that path only. The file still appears in the warning output.
- A downgrade is a ratchet: the file may not grow above its recorded `ceiling`; exceeding the ceiling fails the
  architecture test again.
- A downgrade is stale when the file no longer exists or has shrunk back under the error limit; stale entries fail the
  architecture test so the list shrinks as files are split.
- An exception must not hide unrelated responsibilities or avoid necessary architectural decomposition.
- A file must not be split solely to satisfy a LOC threshold when doing so would reduce cohesion, introduce artificial abstractions or make the code harder to understand.

### 1.3. Architecture Test Enforcement

The [`file-length` rule](../../tests/architecture/rules/file-length.rule.ts), registered in the architecture suite
entry `tests/architecture/specs/architecture.arch.test.ts`, must:

- Measure physical LOC consistently across supported source and test file types, including Rust.
- Report files exceeding the warning limit and downgraded files as warnings in one summarized `console.warn` block
  without failing the test.
- Fail when a file exceeds the error limit without an accepted downgrade, when a downgraded file grows above its
  ceiling, when a downgrade is stale, when the same path is downgraded twice, or when a downgrade names no
  decomposing card.
- Support explicitly reviewed per-file downgrades without weakening enforcement for the rest of the codebase.
- Produce actionable output containing the file path, measured LOC and applicable limit.
- Keep warning and error thresholds centralized in [File length](../../docs/manifesto/LIMITS.md#file-length); do not
  duplicate numeric limits in frontend, backend or delegation rules or the policy file.

The LOC test is a guardrail. Passing it does not replace architectural review of cohesion, responsibility boundaries or maintainability.
