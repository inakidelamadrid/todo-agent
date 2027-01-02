# BE-136: `expenses` table and migration

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../../Epics/EPIC-002-expense-tracking-telegram.md) §5.1
- **Assigned agent / harness / model:**
- **Depends on:** [BE-135-define-expense-fields](BE-135-define-expense-fields.md)
- **Can run in parallel with:** BE-139, BE-141, BE-144
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Adds a migration:** one at a time. Before merging, the previous migration of this epic must be live in production, and `uv run alembic heads` must print one head after updating from `feat/expenses-backend`. Steps: [EPIC-002 §8](../../../Epics/EPIC-002-expense-tracking-telegram.md#8-ticket-breakdown)
- **Review size:** ~80 lines, 2 files plus migration and tests, ~10 min

## Goal

Expenses can be stored, and the database itself guarantees at most one expense per inbox item and per bill payment.

## Why this ticket exists

The two links are what stop double counting. Unique constraints hold even when two requests arrive together; a check in Python doesn't.

## Read first

- `api/app/bills/models.py`: CHECK constraints that mirror the schemas.
- `api/migrations/env.py`: every models module must be imported there.
- **`ON DELETE SET NULL` with a two-column key:** when the referenced payment goes away, Postgres sets both columns to null.

## Design

- **Pattern:** the database enforces the contract; the schemas give friendly errors.

## Packages

None new.

## Details

**`api/app/expenses/models.py`** (new): `Expense`, table `expenses`.

| Column | Type | Rules |
|---|---|---|
| `id` | UUID | primary key |
| `description` | `String(120)` | CHECK 1–120 |
| `amount_cents` | int | CHECK 1–`MAX_CENTS` |
| `currency` | `String(3)` | CHECK in `Currency` |
| `category` | `String(20)` | CHECK in `ExpenseCategory` |
| `payment_type` | `String(10)`, null | CHECK null or in `PaymentType` |
| `spent_on` | date | not null |
| `note` | `String(200)` | default `""` |
| `inbox_item_id` | UUID, null | → `inbox_items.id`, `ON DELETE SET NULL`, unique |
| `bill_id`, `bill_period` | UUID, `String(7)`, null | together → `payments(bill_id, period)`, `ON DELETE SET NULL`, unique together |
| `created_at`, `updated_at` | timestamptz | server-managed |

- CHECK `ck_expenses_bill_link`: `bill_id` and `bill_period` are both null or both set.
- Indexes: `spent_on`, and `(category, spent_on)`.
- Migration: `make api-revision` with the message `create expenses`. Import the module in `api/migrations/env.py`.

Deleting a bill deletes its payments, which clears the link and **keeps** the expense (EPIC-002 §5.5).

## Steps

1. The model and the `env.py` import.
2. The migration, read line by line.
3. Tests against the real test database.

## Tests

`api/tests/test_expense_models.py`

- `test_two_expenses_for_one_inbox_item_are_refused`
- `test_two_expenses_for_one_bill_payment_are_refused`
- `test_many_expenses_without_links_are_allowed`
- `test_half_a_bill_link_is_refused`
- `test_deleting_a_bill_keeps_its_expense_and_clears_both_columns`
- `test_unknown_category_is_refused`
- `test_amount_out_of_range_is_refused` (0 and `MAX_CENTS + 1`)
- `test_unknown_currency_is_refused`

## Acceptance criteria

- [ ] `make api-migrate` applies the migration, and its downgrade removes the table
- [ ] Both unique rules hold in the database
- [ ] Deleting a bill never deletes an expense
- [ ] `uv run alembic heads` prints one head after updating from `feat/expenses-backend`
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-migrate db=test`, then `make db-psql db=test` and `\d expenses`.

## Review guide

1. The two foreign keys and what each does on delete.
2. The migration: does it create only this table?

Should *not* be in the diff: queries, routes, changes to `payments`.

## Out of scope

- Reading and writing → [BE-137-save-and-find-expenses](../../backend/BE-137-save-and-find-expenses.md).
- Creating expenses from payments → [BE-145-record-expense-when-bill-paid](../../backend/BE-145-record-expense-when-bill-paid.md).

## Notes / log

- Branch `idelamadrid/BE-136` from `feat/expenses-backend` (PR target per CLAUDE.md), after BE-135 merged there (PR #143).
- Migration `7b28f757d301` chains after `382265fa31d7`; `uv run alembic heads` still reports one head.
- Verified: `make db-test-reset` applied the migration; `downgrade -1` removed the table and `upgrade head` restored it; `\d expenses` matches the spec; `make api-test` 662 passed (schema 10, models 7).
- Review round 1: inbox FK named `fk_expenses_inbox_item` (matches `fk_expenses_bill_payment`); added refusal tests for amount 0 / over `MAX_CENTS` and unknown currency. Timestamps confirm: `DateTime without timezone` + `server_default now()` + ORM `onupdate` — exactly like `bills` (container TZ is UTC); no code change, both tables would drift together if that ever changes.
- 2027-01-01: Reviewed in the sweep up to e0c5a9d (PR #145, in `main` through PR #146). `api-migrate`, the downgrade and the single head were checked in a throwaway database.
