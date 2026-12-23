# Tickets

Work is split by side. Each side has its own folder, numbering and agent workspace.

| Folder | Prefix | Agent works in | Covers |
|---|---|---|---|
| [`frontend/`](frontend/) | `FE-` | `todo-agent-frontend` (`web/`) | React UI, shadcn/ui + Tailwind, Zustand, Vite, Vitest, design (impeccable, DESIGN.md) |
| [`backend/`](backend/) | `BE-` | `todo-agent-backend` (`api/`, Docker, `Makefile`) | FastAPI, Python, API keys, Postgres/Redis, pytest |

- If a feature needs both sides, write one ticket in each folder and link them with `Depends on`.
- Each folder has its own `README.md` (rules) and `_template.md`.
- An agent reads and updates tickets only in its own folder.
- Shared rules and the domain model live in the root `CLAUDE.md`.

## Make gate

BE-036, BE-037, BE-038, BE-041, BE-091, BE-112 and BE-117 are blocked until Nacho completes the [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit). Don't start them, whatever their dependencies say. The full rule is in the root `CLAUDE.md`, "Make gate".

## Priority

Every ticket carries a `Priority` field, 5 (highest) to 1 (lowest):

| Priority | Meaning |
|---|---|
| **5** | Very important — next in line |
| **4** | Important — schedule soon |
| **3** | Normal — the default |
| **2** | Low — pick up when idle |
| **1** | Can hold until further decision |

Priority is set or changed only by the user, never by the agent.
