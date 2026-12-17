# oXyFlow TimeLog task list

Started 2026-12-17 with Phase 23, the phase in progress. Earlier phases are summarized in
[`MASTERMAP.md`](../manifesto/MASTERMAP.md) and [`CHANGELOG.md`](../../CHANGELOG.md); they get no cards.
Statuses synced with `main` on 2026-12-17.

`MASTERMAP.md` keeps the why: vision, programs, the goal and the gate of each phase. This folder keeps the what: one card
per pull request, its files, its scope, its acceptance and its status. When the two disagree on a status, this folder wins
and `MASTERMAP.md` is corrected.

## Phases

Phase cards live in `docs/task_list/phase-N.md`. A phase gets a card file when it is the next one to start; until then
its items stay in `MASTERMAP.md`. DONE and TODO count the cards of each file (TODO includes `DRAFT` and `BLOCKED`).

| Phase | Name | Program | Status | DONE | TODO |
| --- | --- | --- | --- | --- | --- |
| 19–22 | CLI correctness, report model, machine contract, exporters v2 | v1.16 | done or closed | — | — |
| 23 | Correct Data & Safety | Stabilization & Flow | in progress (now) | 6 | 30 |
| 24 | Reports Flow & Exporter Correctness | Stabilization & Flow | planned, no cards yet | — | — |
| 25 | Time Tracking Flow: Timer, Tasks & Logs | Stabilization & Flow | planned, no cards yet | — | — |
| 26 | CLI Machine Contract Hardening | Stabilization & Flow | planned, no cards yet | — | — |
| 27 | In-App CLI & Sandbox Parity | Stabilization & Flow | planned, no cards yet | — | — |
| 28 | Shell & Subsystem Truthfulness | Stabilization & Flow | planned, no cards yet | — | — |
| 29–33 | Human reports, terminal output, pipelines, browser export, localization | v1.16 | planned, no cards yet | — | — |
| 34–43 | Engine parity, reactive desktop, MCP, logging, event journal, sinks, backup, sync, recovery | after v1.16 | planned, no cards yet | — | — |

## Roles

Roles name a model tier, never a model. The orchestrator picks a concrete model of the tier at dispatch.

| Role | Tier | Used for |
| --- | --- | --- |
| Orchestrator / reviewer | Large | writes and finalizes cards, dispatches, reviews every PR, runs the gate card of each phase |
| Implementer | Medium | M-sized cards, cards that change both engines and the parity fixtures |
| Implementer | Small | S-sized cards with an exact file list: one CLI handler, one hook, one dialog |
| User | — | owner decisions (`OD-x`, `Dx`), merges, sign-off of the phase gate |

A Small card that fails its review twice goes to Medium; a Medium card that fails twice goes back to the user.

## How a task flows

1. Branch from current `main`: `<type>/<ID>-<slug>`, for example `fix/CLIX-01-log-add-validation`.
2. Do the card. Change only the files on its **Files** line; anything else needs the orchestrator's approval first, and
   the card is updated.
3. Run the checks of the Definition of Done in `AGENTS.md` for the layers the card touches.
4. Open a PR to `main` titled `<type>(<scope>): <summary> (<ID>)`, with the evidence the card's **Acceptance** asks for.
5. The orchestrator reviews the diff; the user approves and the PR is squash-merged.
6. The same PR sets the card's row in the Index to `DONE` and adds a **Done:** line with the PR number to the card.

Two cards run in parallel only when their **Files** and **Shared files** lines do not overlap. The dependency schema
at the end of each phase file shows the order.

## Card format

```md
### <ID> — <title>

- **Group:** <letter> — <group name>
- **Owner:** Medium | Small | Orchestrator
- **Size:** S | M | L — S and M limits in [Task card size](../manifesto/LIMITS.md#task-card-size); L is above M and must be split before dispatch
- **Depends on:** card IDs that must be merged first, or —
- **Needs decision:** OD-x / Dx, or —
- **Files:** the files the card may change (expected; the orchestrator confirms them at dispatch)
- **Shared files:** hotspot files other cards of the phase also change; cards that share one are serialized
- **Scope:** what changes, in a few lines
- **Acceptance:** what must be true and which test proves it
- **Closes:** the findings the card closes
- **Done:** #PR (added when merged)
```

Card IDs: work packages from a review keep their ID (`FLOW-xx` from the UI/UX flow audit, `CLIX-xx` from the CLI
review); the backlog and evidence stay in `docs/reviews/`. Other cards are numbered `P<phase>-<nn>`. A card moved to
another phase keeps its ID.

Statuses: `DRAFT` (the orchestrator finalizes it before dispatch), `TODO`, `IN PROGRESS`, `BLOCKED (reason)`, `DONE`.

## Rules for every phase file

- **Groups, not a hierarchy.** The letters A, B, C… name groups of related cards. A letter says nothing about order or
  priority; Group D may finish before Group C. Order comes only from **Depends on**, **Shared files** and the
  dependency schema.
- **The last card is the manual verification card** (`P<phase>-90`). It depends on every other card of the phase. An
  agent runs it, not the user: MCP browser tools against the browser runtime, the real `oxy` binary in a shell, the
  in-app terminal, screenshots and transcripts. The evidence is committed under
  `docs/reviews/phase-<N>-gate-<yyyy-mm>/` with relative links and no machine-specific paths. The user signs off on
  that evidence; the phase is done when the card is `DONE`.
- **The file ends with a dependency schema**: a Mermaid graph of every card with its dependency edges, followed by a
  table of lanes that says what runs in parallel and what waits for what.

## Index

Every card has exactly one row here and one heading in its phase file. **Depends on** lists only real dependencies;
cards that merely share a file are serialized by the dependency schema of the phase file.

### Phase 23 — Correct Data & Safety

| ID | Group | Task | Owner | Depends on | Status |
| --- | --- | --- | --- | --- | --- |
| FLOW-29 | A | Stale layout spec; browser e2e specs follow the runtime | Small | — | DONE |
| CLIX-50 | A | Local Vitest passes under parallel cargo load | Small | — | DONE |
| P23-01 | A | Architecture suite builds the graph once | Small | — | DONE |
| P23-02 | A | LOC limits enforced by an architecture test, with per-file downgrades | Medium | P23-03 | TODO |
| FLOW-05 | B | Report multi-project scope and sidebar multi-select | Medium | — | DONE |
| FLOW-01 | B | Report periods in the user's timezone | Medium | — | DONE |
| FLOW-31 | B | Empty scope in billing | Small | FLOW-05 | DONE |
| FLOW-30 | B | One project attribution rule in both engines | Medium | — | DONE |
| CLIX-01 | C | `log add` through the Engine with the `log edit` rules | Medium | — | TODO |
| CLIX-02 | C | Unambiguous `log add` arguments | Small | CLIX-01 | TODO |
| CLIX-03 | C | `log edit --duration` arithmetic | Small | — | TODO |
| CLIX-04 | C | Local time inputs for `log add` / `log edit` | Medium | CLIX-02, CLIX-03 | TODO |
| CLIX-05 | C | `--exact` keeps the prompts | Small | — | TODO |
| CLIX-08 | D | Timer rules: archived tasks, `switch` | Medium | — | TODO |
| CLIX-09 | D | Completing or archiving stops the timer | Medium | — | TODO |
| CLIX-10 | E | Billing rounding coverage and default-rate errors | Medium | — | TODO |
| CLIX-11 | E | Rate without currency | Medium | — | TODO |
| CLIX-06 | F | Secrets never printed | Medium | — | TODO |
| CLIX-07 | F | Guarded `db restore` | Medium | — | TODO |
| FLOW-02 | G | No accidental timer toggle; focus returns to the trigger | Small | — | TODO |
| FLOW-04 | G | Alt+digit follows the visible tabs | Small | — | TODO |
| FLOW-03 | G | Keyboard-operable sidebar | Medium | — | TODO |
| P23-04 | H | Codacy configured for this repository | Small | — | TODO |
| P23-05 | H | `main` accepts changes only through a green PR | User | P23-04 | TODO |
| P23-06 | H | Bindings drift check and one local `verify` command | Small | — | TODO |
| P23-07 | H | One verification ladder for PR, `main` and release | Medium | P23-06 | TODO |
| P23-08 | H | Releases tagged from `main` | Medium | P23-07 | TODO |
| P23-09 | H | IPC contract test | Medium | — | TODO |
| P23-10 | H | Desktop smoke on Linux, on demand | Medium | — | TODO |
| P23-03 | I | One document for every number | Medium | — | DONE |
| P23-11 | I | `docs:validate` covers the contract | Small | P23-03, P23-12 | TODO |
| P23-12 | I | Rules: one home per fact, two layers | Medium | — | TODO |
| P23-13 | I | Manifesto for people | Medium | — | DONE |
| P23-14 | I | Slim roadmap | Medium | — | TODO |
| P23-90 | Z | Phase 23 manual verification by an agent | Orchestrator | all cards above | TODO |

Owner decisions for this phase are answered: D3 (Ctrl+Space only) on 2026-11-14; OD-1 (`log rm` outside a TTY needs
`--yes`/`-y`), OD-2 (no timer on an archived task, archiving closes the task) and OD-3 (a default currency always
exists) on 2026-12-17. What they add to later phases is listed at the end of [`phase-23.md`](phase-23.md).
