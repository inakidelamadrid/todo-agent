# BE-141: Inbox items can hold a category, payment type and date

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** [BE-135-define-expense-fields](../archived/backend/BE-135-define-expense-fields.md)
- **Can run in parallel with:** BE-136 to BE-140, BE-144
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Adds a migration:** one at a time. Before merging, the previous migration of this epic must be live in production, and `uv run alembic heads` must print one head after updating from `feat/expenses-backend`. Steps: [EPIC-002 §8](../../Epics/EPIC-002-expense-tracking-telegram.md#8-ticket-breakdown)
- **Review size:** ~50 lines, 2 files plus migration and tests, ~8 min

## Goal

An inbox item has room for `category`, `paymentType` and `spentOn`, and the API returns them. They stay null until the parser fills them.

## Why this ticket exists

Storage comes first so the parser change ([BE-142-teach-parser-spent-vs-to-pay](BE-142-teach-parser-spent-vs-to-pay.md)) and acceptance ([BE-143-accept-expense-from-inbox](BE-143-accept-expense-from-inbox.md)) can each be reviewed without a migration.

## Read first

- `api/app/inbox/models.py` and `InboxItemOut` in `api/app/inbox/schemas.py`: one flat row, null where a field doesn't apply.
- `api/migrations/versions/40bb439f8e73_add_inbox_items_task_triage_columns.py`: the same kind of change.

## Packages

None new.

## Details

- `InboxItem` gains `category` (`String(20)`), `payment_type` (`String(10)`) and `spent_on` (date). All may be null, with CHECK constraints against `ExpenseCategory` and `PaymentType`.
- `InboxItemOut` gains `category`, `payment_type` and `spent_on`, all optional.
- Migration message: `add expense details to inbox items`. Existing rows stay null.
- **Don't touch `ExpenseCandidate` here.** `test_make_schemas.py` compares it with the exported make.com blueprint, so it changes together with the scenario in [BE-142-teach-parser-spent-vs-to-pay](BE-142-teach-parser-spent-vs-to-pay.md).

## Steps

1. Columns and migration.
2. The three output fields.

## Tests

- `test_new_columns_are_null_for_existing_kinds` in `api/tests/test_inbox/test_models.py`
- `test_unknown_category_is_refused_by_the_database`
- `test_inbox_list_returns_the_three_fields` in `api/tests/test_inbox/test_api.py`

## Acceptance criteria

- [ ] `GET /inbox` returns the three fields, null today
- [ ] The migration works in both directions
- [ ] The make.com schemas don't change (`make make-schemas check=1`)
- [ ] `uv run alembic heads` prints one head after updating from `feat/expenses-backend`
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-migrate`, then `GET /inbox` in `/docs`.

## Review guide

1. The migration touches `inbox_items` only.
2. `schemas.py`: `ExpenseCandidate` is unchanged.

## Out of scope

- Filling them → [BE-142-teach-parser-spent-vs-to-pay](BE-142-teach-parser-spent-vs-to-pay.md).

## Notes / log
