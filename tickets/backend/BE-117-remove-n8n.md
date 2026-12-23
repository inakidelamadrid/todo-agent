# BE-117: Remove the local n8n setup

- **Status:** blocked (Make run book not complete)
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../Epics/EPIC-003-brain-dump-inbox-what-now.md) · Milestone M8 ([outline](../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:**
- **Depends on:** BE-112
- **Can run in parallel with:** M9–M11 tickets
- **Public endpoint?** no
- **Review size:** ~250 lines, almost all deletions, ~8 min

> **⛔ Do not start this ticket until the run book is complete.**
> The [Make run book](https://docs.google.com/document/d/1Cz1HYFp9CR3d-_2G2cZE1G6QpDTNHF5aK0SGBGfb-lU/edit) is the "Run book" section of the plan. Every item must be checked, and its last line must read `Run book status: COMPLETE`.
> Only Nacho checks items off or changes that line. If you can't open the run book, or can't see the boxes, treat it as unchecked: stop and ask Nacho. The full rule is in the root `CLAUDE.md`, "Make gate".

## Goal

Nothing in the repository starts, configures or documents n8n any more, except history.

## Why this ticket exists

Make replaces n8n. The container, its make targets and its runbook (BE-109 to BE-111) would only confuse people and agents. This waits for BE-112, so nothing is removed before its replacement works.

## Read first

- `docker-compose.yml`, `Makefile` (the n8n section), `RUNBOOK-n8n-setup.md`.

## Design

- **Pattern:** Deletion only.

## Packages

None.

## Details

**Files**

- `docker-compose.yml` (changed): remove the `n8n` service, profile and `n8n_data` volume.
- `Makefile` (changed): remove `check-n8n-env` and the `n8n-*` targets, their variables and `.PHONY` entries.
- `RUNBOOK-n8n-setup.md`, `.env.n8n.example` (deleted). Keep `.env.n8n` in `.gitignore`: a local copy can still hold a key.
- `api/.env.example` (changed): remove `N8N_BASE_URL`.

**Kept on purpose:** `DumpSource.N8N` and the migration that created it, archived tickets, past reviews.

**Human step (Nacho):** the local volume is not deleted by this ticket. To delete it, which can't be undone: `docker volume ls`, then `docker volume rm <the n8n_data volume>`.

## Steps

1. Delete, then search for leftovers with the command below.

## Tests

No new tests. The suite and `docker compose config` must still pass.

## Acceptance criteria

- [ ] `make help` lists no n8n target
- [ ] `make db-up` still works
- [ ] The search below shows only the kept items
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
docker compose config --quiet && make help
git grep -il n8n -- ':!tickets/archived' ':!reviews' ':!Epics' ':!outlines'
```

## Review guide

1. Only n8n lines are gone from `docker-compose.yml` and the `Makefile`.

Things that should *not* be in the diff: a migration; changes to the inbox.

## Out of scope

- Rewording the epics beyond what the ticket rewrite already did.

## Notes / log

The agent adds progress notes, decisions and open questions here.

- 2026-12-23: new ticket, written with the switch to Make. Priority 3 is the default, for Nacho to change.
