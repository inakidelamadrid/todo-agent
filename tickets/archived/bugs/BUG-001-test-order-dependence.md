# BUG-001: `make api-test` fails now and then

- **Status:** done
- **Priority:** 4 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../../Epics/EPIC-003-brain-dump-inbox-what-now.md)
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Found by:** [sweep up to 939e4ae](../../../reviews/2026-12-27-939e4ae.md), finding 1
- **Public endpoint?** no
- **Review size:** ~15 lines, 1 file, ~5 min

## Goal

The suite passes in any order.

## Details

`api/tests/test_now_repository.py` shares a worker database with `test_now_actions_api.py` and sees its committed rerolls. Recommended: truncate `tasks CASCADE` before each test, as `test_focus_api.py` does. Alternative: assert only on the tasks the test created.

## Acceptance criteria

- [ ] `cd api && uv run pytest tests/test_now_actions_api.py tests/test_now_repository.py` passes (2 tests fail today)
- [ ] `make api-test` passes

## How to verify by hand

Run the two-file command above three times.

## Notes / log

- 2026-12-27: [PR #109](https://github.com/inakidelamadrid/todo-agent/pull/109) fixes it with an autouse `_clean_suggestions` fixture that empties `suggestions` before each test in `test_now_repository.py` (same shape as `_clean_telegram_updates` in `test_telegram_models.py`). The exact-set assertions keep their full-table contract, which truncating `tasks` before the other file's tests would not restore. Acceptance command above passes 3/3. Close this when #109 merges.
- 2026-12-27: Reviewed in the sweep up to 3c810e7 (PRs #104, #105, #108, #109).
