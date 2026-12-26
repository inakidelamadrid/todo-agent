# BE-118: Check the parse_dump scenario through the app

- **Status:** todo
- **Priority:** (for Nacho to set; see [../README.md](../README.md#priority))
- **Workspace:** backend (human steps, no code)
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../Epics/EPIC-003-brain-dump-inbox-what-now.md) §5.2 · Milestone M8 ([outline](../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:** Nacho
- **Depends on:** BE-112 (its 20 test dumps pass first)
- **Public endpoint?** no

## Goal

The M8 demo works in the web app against the real `parse_dump_dev` scenario, and every failure still saves the dump as one item.

## Why this ticket exists

PR #69 merged the scenario before these checks ran. The API side is tested only against a fake make.com server.

## Details

Setup: put `MAKE_PARSE_DUMP_URL`, `MAKE_WEBHOOK_KEY` and `DUMP_PARSER=make` in `api/.env`, switch `parse_dump_dev` on, and restart the API. Use made-up dumps only. Never paste the key or the address anywhere else.

| # | Do this | Expect |
|---|---|---|
| 1 | Press `/` and send `call dentist next week, also buy cat food and pay gym 600` | Two tasks and one expense of $600.00 MXN; the dentist is dated next Monday |
| 2 | Time the request for dump 1 in the browser's network tab | Under 10 s |
| 3 | Put a wrong `MAKE_WEBHOOK_KEY` (32 characters or more) in `api/.env`, restart, send a dump | One fallback item, and no new run in make.com |
| 4 | Restore the key. Use a wrong Claude key in the make.com connection, send a dump | One fallback item, and the scenario is still on |
| 5 | Restore the Claude key. Switch the scenario off, send a dump | One fallback item |

Afterwards, restore every setting.

## Acceptance criteria

- [ ] Check 1: the demo dump gives two tasks and one expense
- [ ] Check 2: round trip under 10 s (note the time below)
- [ ] Check 3: a wrong webhook key gives one fallback item and never starts the scenario
- [ ] Check 4: a wrong Claude key gives one fallback item and the scenario stays on
- [ ] Check 5: with the scenario off, a dump gives one fallback item

## Out of scope

- The 20 test dumps and `wrong_key.sh` → BE-112.
- Fixes for anything that fails: open a new ticket.

## Notes / log

- 2026-12-25: written by Signal in review `47302e2`, as BE-112 asked.
