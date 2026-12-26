# BE-104: suggestions table and repository

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-003: Brain-dump inbox + "What now?"](../../../Epics/EPIC-003-brain-dump-inbox-what-now.md) §5.5, §7 · Milestone M9 ([outline](../../../outlines/Phase_1_outline_EPIC-003.md))
- **Assigned agent / harness / model:**
- **Depends on:** BE-082, BE-101, BE-102
- **Can run in parallel with:** BE-103
- **Public endpoint?** no
- **Review size:** ~110 lines (plus generated migration), 5 files, ~10 min

## Goal

Every suggestion shown is recorded with its inputs and score factors, and the engine can ask "which tasks were skipped recently?".

## Why this ticket exists

"Rerolls avoid recent skips" (epic §10) needs memory of what was shown and skipped. The recorded factors also make any odd suggestion explainable later.

## Read first

- `api/app/inbox/models.py` (BE-092): JSONB column pattern.
- `api/app/bills/repository.py`.
- `api/app/now/schemas.py` (`NowRequest`, BE-101) and `api/app/now/scoring.py` (`Scored`, BE-102): the repository functions take both.

## Design

- **Pattern:** Repository.

## Packages

None new.

## Details

**Files:** `api/app/now/schemas.py` (changed: `SuggestionAction`), `api/app/now/models.py` (new), `api/migrations/env.py` (changed: import the new models, or Alembic does not see the table), `api/migrations/versions/<rev>_create_suggestions.py` (generated), `api/app/now/repository.py` (new), `api/tests/test_now_repository.py` (new).

| Column | Type | Rules |
|---|---|---|
| `id` | UUID PK | |
| `task_id` | UUID | FK `tasks.id` `ON DELETE CASCADE` |
| `requested_at` | timestamptz | server `now()` |
| `energy`, `context` | varchar(10) nullable | enum values |
| `available_minutes` | int nullable | `IN (5,15,30,60)` |
| `score_factors` | JSONB | the `Factors` + `total` |
| `action` | varchar(10) nullable | `IN ('started','rerolled','not-today')` |
| `acted_at` | timestamptz nullable | |

Index `ix_suggestions_requested_at`.

```python
class SuggestionAction(StrEnum): STARTED = "started"; REROLLED = "rerolled"; NOT_TODAY = "not-today"   # in schemas.py

async def record_suggestion(session, task_id: UUID, req: NowRequest, scored: Scored) -> Suggestion
async def get_suggestion(session, suggestion_id: UUID) -> Suggestion | None
async def set_action(session, suggestion: Suggestion, action: SuggestionAction) -> Suggestion
async def recent_skipped_task_ids(session, since: datetime) -> frozenset[UUID]   # action in (rerolled, not-today) and acted_at >= since
```

## Steps

1. `SuggestionAction`, model, the `env.py` import and the migration.
2. Repository + tests.

## Tests

- `test_record_stores_factors_json`
- `test_recent_skips_only_within_window`
- `test_recent_skips_ignore_started`
- `test_deleting_task_deletes_suggestions`

## Acceptance criteria

- [ ] `make api-migrate` creates the table; downgrade drops it
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

```bash
make api-migrate db=test && make db-psql db=test   # test database first (BE-122)
\d suggestions
```

Then the same without `db=test`.

## Review guide

1. Migration touches only `suggestions`.
2. `recent_skipped_task_ids` window logic.

## Out of scope

- The route → BE-105.

## Notes / log

- 2026-12-26: Corrected before starting. `NowRequest` and `Scored` come from BE-101 and BE-102, so both are dependencies. `SuggestionAction` moved here from BE-106. `env.py` added to the files.
- 2026-12-26: Reviewed in the sweep up to d959129 (PR #86).
