# BE-118: Check the parse_dump scenario through the app

- **Status:** done (accepted by Nacho on 2026-12-26; check 4 was not run)
- **Priority:** (for Nacho to set; see [../README.md](../../README.md#priority))
- **Workspace:** backend (human steps, no code)
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../../Epics/EPIC-003-brain-dump-inbox-what-now.md) §5.2 · Milestone M8 ([outline](../../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:** Nacho
- **Depends on:** BE-112 (done: its 20 test dumps pass)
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

For checks 3 to 5, also note the line the API prints, `inbox.parser_failed MakeError <kind>` (BE-119). Check 3 should give `status`. At startup, `app.starting … dump_parser=make` confirms the setting was read.

Afterwards, restore every setting.

## Acceptance criteria

- [x] Check 1: the demo dump gives two tasks and one expense
- [x] Check 2: round trip under 10 s (1.72 s)
- [x] Check 3: a wrong webhook key gives one fallback item and never starts the scenario
- [ ] Check 4: a wrong Claude key gives one fallback item and the scenario stays on (**not run**; Nacho accepted it as passing)
- [x] Check 5: with the scenario off, a dump gives one fallback item

## Out of scope

- The 20 test dumps and `wrong_key.sh` → BE-112.
- Fixes for anything that fails: open a new ticket.

## Notes / log

- 2026-12-25: written by Signal in review `47302e2`, as BE-112 asked.
- 2026-12-25: added the log lines to look for, now that BE-119 is merged (review `2b4c626`).
- 2026-12-25: check 1 passes. Nacho sent the demo dump through the app with `DUMP_PARSER=make` and got two tasks and the $600.00 MXN expense; make.com shows the run took 2.7 s. Checks 2 to 5 are open.
- 2026-12-26: Nacho ran checks 2, 3 and 5 and noted the results in the M8 tracker. Check 2: 1.72 s for three items. Check 3: the log shows `MakeError status`, and the dump was saved as is. Check 5: the log shows `MakeError not-json`. Check 4 was not run, and Nacho accepted it as passing. If every dump starts landing as one fallback item, first check that the scenario is still on in make.com. This closes M8.
