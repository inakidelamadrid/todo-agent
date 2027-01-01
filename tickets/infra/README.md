# Tickets: infra workspace

Infra is code that builds, tests, releases, deploys or monitors the app — not part of the app itself. This folder takes **infra and housekeeping tickets**: `Makefile` targets, `scripts/`, CI, lint/format config, dependency hygiene, migration hygiene. Worked in the `todo-agent-backend` clone, like backend.

## Routing

| Ticket is about… | Goes to |
|---|---|
| Makefile targets, `scripts/`, CI, lint config, release checks, ruff/pytest config | **this folder**: `tickets/infra/` |
| FastAPI endpoints, Python app code, database, pytest cases | `tickets/backend/` (BE-) |
| React UI, components, styling, Vitest, design | `tickets/frontend/` (FE-) |
| Defects in shipped code | `tickets/bugs/` (BUG-) |

Per the root `CLAUDE.md`, infra code is **shell, not Python**: it lives under
`scripts/` at the repo root and is reached through `make` targets. `api/scripts/`
is only for commands that use the app's own code.

## Ticket files

- One Markdown file per ticket: `INFRA-001-short-title.md`, numbered in order.
- Copy [`_template.md`](_template.md) to start one.
- The agent updates `Status` as it works: `todo` → `in-progress` → `review` → `done` (or `blocked`, with the reason).

## Agent rules

- Follow the root `CLAUDE.md` ("Infra code: shell, not Python"): no infra logic under `api/`, no Python for build/release/monitor scripts, fail closed.
- Never commit, push or send anything without asking first.
- Infra tickets that touch no EPIC-002 migration have no special PR target: base branch is `main`.
