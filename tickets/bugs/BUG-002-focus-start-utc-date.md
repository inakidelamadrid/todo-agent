# BUG-002: A snoozed task can start a focus session in the evening

- **Status:** todo
- **Priority:** 2 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../Epics/EPIC-003-brain-dump-inbox-what-now.md)
- **Assigned agent / harness / model:**
- **Depends on:** BE-108
- **Found by:** [sweep up to 939e4ae](../../reviews/2026-12-27-939e4ae.md), finding 2
- **Public endpoint?** no
- **Review size:** ~30 lines, 2 files, ~5 min

## Goal

A task snoozed to a later day in Mexico City cannot start a session.

## Details

`api/app/focus/router.py` compares `snoozed_until` with the UTC date, while snooze and What now? use Mexico City. From 18:00 there, a task snoozed until tomorrow counts as awake and `POST /focus-sessions` returns `201` instead of `409`. Use `today_in("America/Mexico_City", now)`.

## Acceptance criteria

- [ ] A test with the clock at 02:00 UTC gets `409` for a task snoozed to that UTC date (fails today)
- [ ] Tests pass (`make api-test`)

## How to verify by hand

After 18:00 Mexico City, snooze a task until tomorrow, then start a session for it in `/docs`: `409`.

## Notes / log
