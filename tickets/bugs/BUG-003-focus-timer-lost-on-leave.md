# BUG-003: Leaving `#now` during a focus session loses the timer

- **Status:** todo
- **Priority:** 2 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../Epics/EPIC-003-brain-dump-inbox-what-now.md)
- **Assigned agent / harness / model:**
- **Depends on:** FE-050
- **Found by:** [sweep up to 939e4ae](../../reviews/2026-12-27-939e4ae.md), finding 3
- **Public endpoint?** no
- **Review size:** ~60 lines, 3 files, ~8 min

## Goal

Returning to `#now` during a session shows the same timer.

## Details

The flow state lives in `NowScreen`, so opening another screen and coming back shows the questions, and the session stays without an outcome. Recommended: move the flow state to a small store. Alternative: end the session as `abandoned` on leave (Nacho picks before this starts). Resume after a reload stays out of scope.

## Acceptance criteria

- [ ] A test that leaving and returning keeps the session (fails today)
- [ ] Tests pass (`npm --prefix web test`) and the build passes (`npm --prefix web run build`)

## How to verify by hand

`n` → Show me → Start → Start timer, open Tasks, come back: the timer is still running.

## Notes / log
