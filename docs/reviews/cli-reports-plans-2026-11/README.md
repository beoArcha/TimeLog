# CLI UX and Reports Plans 2026-11 (v1.16 program, archived)

Status: historical record. Both plans were written in Polish, kept untracked in the repository root, and are committed here as English translations. The content matches the last saved version; only the language, links and a few account labels changed (see Translation notes). Neither plan is the current source of truth: the roadmap and status live in [`MASTERMAP.md`](../../manifesto/MASTERMAP.md) and [`docs/task_list/`](../../task_list/README.md).

| Document | Created | Last modified | Content |
| --- | --- | --- | --- |
| [remediation-plan.md](remediation-plan.md) | 2026-11-11 22:38 CET | 2026-11-14 13:23 CET | What to build: findings F-01..F-23, target `ReportDocument` model, phases R1-R9, task cards `TASK-xxx`, decisions D1-D12 |
| [implementation-plan.md](implementation-plan.md) | 2026-11-11 22:56 CET | 2026-11-14 13:23 CET | Who builds it and in which order: model slots, waves W0-W16, PR register PR-01..PR-50, execution decisions AD-1..AD-11 |

Timestamps are the file system creation and modification times of the original Polish files.

## What happened to the plans

- Baseline: the hands-on CLI UX analysis of 2026-11-11 on `oxy` 1.14.3.
- 2026-11-11: decisions D1, D3, D6 and D11 settled, I1-I5 accepted, wave W1 started.
- 2026-11-13: the R phases were moved into the roadmap as Phases 19-27 (R1 = 19 Correctness, R2 = 20 Report Model, R3 = 21 Machine Contract, R4 = 22 Data Exporters, R5 = 23 Human Reports, R6 = 24 Terminal, R7 = 25 Pipeline, R8 = 26 Browser Parity, R9 = 27 Localization).
- 2026-11-14: D2 decided, TOML cut. Work was limited to finishing started tasks.
- 2026-11-14/15: the [CLI review 2026-11](../cli-review-2026-11/README.md) closed Phases 20 and 22, inserted the Stabilization and Flow Program as Phases 23-28 and renumbered the remaining v1.16 feature phases to 29-33. The plans' R-phase and phase numbers therefore no longer match the roadmap.
- Some plan details were superseded during execution, for example the `ReportDocument` contract after the first principal review (integer `shareBasisPoints`, flattened subtasks with `parentTaskId`, per-local-day `days[]`). The merged code and `docs/manifesto/CLI.md` describe the delivered state.

## Translation notes

- Antigravity account names are replaced by slot letters (B, N) and "further Antigravity instances".
- Links between the two plans point to the sibling files; repository paths were left as written in November 2026 and may have moved since.
- Strikethrough entries (PR-29, R4.7, TASK-407) were already cut in the originals.
