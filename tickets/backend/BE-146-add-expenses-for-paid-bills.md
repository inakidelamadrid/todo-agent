# BE-146: One-time migration: expenses for bills already paid

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-145-record-expense-when-bill-paid](BE-145-record-expense-when-bill-paid.md)
- **Can run in parallel with:** BE-140, BE-143
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Adds a migration:** one at a time. Before merging, the previous migration of this epic must be live in production, and `uv run alembic heads` must print one head after updating from `feat/expenses-backend`. Steps: [EPIC-002 §8](../../Epics/EPIC-002-expense-tracking-telegram.md#8-ticket-breakdown)
- **Review size:** ~40 lines, 1 migration plus tests, ~8 min

## Goal

Every payment made before [BE-145-record-expense-when-bill-paid](BE-145-record-expense-when-bill-paid.md) has its expense, so the graphs have history.

## Why this ticket exists

Without it the trend graph would start empty. It is separate because a data migration deserves its own careful read.

## Read first

- `api/migrations/versions/a2d4c6e8f0b1_restore_inbox_snoozed_until_timestamp.py` and `api/tests/test_inbox/test_snooze_migration.py`: a tested data migration.

## Design

- **Pattern:** idempotent insert. Running it twice changes nothing.

## Packages

None new.

## Details

One `INSERT … SELECT` from `payments` joined to `bills`:

- Only payments with `actual_cents > 0`.
- `description` = the bill's name, `category` = `line`, `currency` = the bill's, `spent_on` = `paid_at`, `payment_type` = the payment's, `note` = `''`, and the link to the payment.
- Don't fill a missing payment type from the bill: we don't know how those were paid.
- `ON CONFLICT (bill_id, bill_period) DO NOTHING`.
- Write it in plain SQL. A migration must not import app models, which change later.
- **Downgrade does nothing**, with a comment saying why: by then, these rows can't be told apart from normal ones.

## Steps

1. The migration.
2. Tests that upgrade a database with payments in it.

## Tests

`api/tests/test_expense_backfill_migration.py`

- `test_each_past_payment_gets_one_expense`
- `test_zero_payments_get_none`
- `test_existing_expenses_are_not_duplicated`
- `test_unknown_payment_type_stays_null`

## Acceptance criteria

- [ ] The number of new expenses equals the number of payments above 0 that had none
- [ ] An empty database migrates without error
- [ ] `uv run alembic heads` prints one head after updating from `feat/expenses-backend`
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

1. Back up first: `make db-backup`.
2. `make api-migrate`.
3. Compare the bills' paid total for one month with `GET /expenses` for the same month.

## Review guide

1. The `SELECT`: any payment counted twice or skipped?
2. No app imports.

## Out of scope

- Guessing payment types for old payments.

## Notes / log
