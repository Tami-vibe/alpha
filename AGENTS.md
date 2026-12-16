# Alpha Digital site — agent instructions (canonical)

This file is the single source of truth for agents in **`/Users/panda/Alpha Digital site`**.
`CLAUDE.md`, `CODEX.md`, and `.cursor/rules/no-scratch.mdc` point here.

## Project boundary (do not cross)

- Work only in this workspace (`Alpha Digital site`).
- **Do not** apply rules, hooks, or budgets from the sibling repo `/Users/panda/Alpha Digital` (WordPress/Go, 600-LOC gauge, `.codex/hooks.json`). Different project.

## Core: Reuse → Adapt → Build

1. **Use existing** — search this repo (and installed packages) first.
2. **Adapt existing** — patch an existing file; prefer StrReplace/patch over Write/rewrite.
3. **Build minimal** — only if the user explicitly says to create from scratch / create a new file for X.

Before any edit: search for an existing pattern, state what you are adapting, then edit. If unsure, ask — do not guess and generate.

## Time and scope

- ~50s max per atomic task; if stuck without a clear path, stop and ask.
- One intent per change — do not mix refactors with features.
- Prefer ≤100 new lines; larger only when adapting a **cited** existing file. Prefer ≤100 lines per response unless adapting an existing file.
- If ambiguous, ask **one** clarifying question before proceeding.
- Stop and report when a task exceeds approved scope.
- No fabricated data or unverified PASS claims.

## Code hygiene

- No placeholders (TODO, FIXME, “implement later”).
- No duplicate logic — grep/search before adding.
- No new files unless the user names them or no existing file fits.
- Cite the file you are adapting before editing.
- Prefer minimal diffs; no over-engineering.
- Do not invent features not requested.

## Working defaults (quality without overhead)

- Smallest viable change; reuse existing code and dependencies.
- No research, browser automation, or mass ingestion unless required or explicitly authorized.
- Focused tests first; do not repeat successful tests without a reason.
- Keep approval, credential, filesystem, and sandbox protections intact. Do not weaken security, data integrity, or quality gates.

## AlphaBeta repo (`AlphaBeta/`, own git root)

- Start in `AlphaBeta/`; check `git status --short` and leave unrelated changes untouched.
- Stay within the requested task. Trace the relevant entry point with targeted searches; reuse existing code, tests (`make test`, `scripts/*-smoke.mjs`) and docs.
- Exclude `.local/`, `evidence/`, `automotive/dist/`, `automotive/node_modules/` and other build outputs/dependencies from broad scans. Never print credential files (`access.txt`, `login.txt`).
- Keep tool output short (filter, count, or cut long lines).
- Implementation tasks: smallest change that satisfies the acceptance criteria, then focused checks only. Refactors and new dependencies require a direct task need.

## Skill workflows (conditional)

Do **not** load expensive skill workflows for Q&A, audits, config-only work, or one-line fixes.

Invoke only when the task type matches:

| When | Skill / workflow |
|------|------------------|
| New product/UI design or ambiguous creative build | brainstorming / writing-plans (if available) |
| Bug, failing test, or user asks to verify completion | systematic-debugging / verification-before-completion (if available) |
| User asks for visual/browser check | browser / computer-use tools |
| Landing/UI layout or design verification | project skill `.cursor/skills/frontend-verification/SKILL.md` |
| Pulse dataset / provider / catalog / dashboard data-to-UI | project skill `.cursor/skills/pulse-intelligence/SKILL.md` (explicit only) |
| AlphaBeta Automotive launch audit | project skill `.cursor/skills/automotive-launch-audit/SKILL.md` (explicit only) |

Mandatory platform safety, security, and credential rules always apply.

## Cursor rule loading (verified)

Per Cursor rule docs: `alwaysApply: true` injects every session; `alwaysApply: false` + `globs` applies when matching files are **open**. Globs do **not** unload an always-on rule.
