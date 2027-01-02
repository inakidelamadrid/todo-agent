# BE-144: Payment type on bills and payments

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.1, §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-135-define-expense-fields](../archived/backend/BE-135-define-expense-fields.md)
- **Can run in parallel with:** BE-136 to BE-143
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Adds a migration:** one at a time. Before merging, the previous migration of this epic must be live in production, and `uv run alembic heads` must print one head after updating from `feat/expenses-backend`. Steps: [EPIC-002 §8](../../Epics/EPIC-002-expense-tracking-telegram.md#8-ticket-breakdown)
- **Review size:** ~90 lines, 5 files plus migration and tests, ~12 min

## Goal

A bill can say how it's usually paid, and each payment remembers how it was really paid.

## Why this ticket exists

[BE-145-record-expense-when-bill-paid](BE-145-record-expense-when-bill-paid.md) copies the payment type into the expense. This ticket settles which type a payment gets, without expenses in the way.

## Read first

- `api/app/bills/`: all five files.

## Design

- **Pattern:** a pure rule in `domain.py`. The payment stores the result, so changing the bill later doesn't rewrite the past.

## Packages

None new.

## Details

- `Bill.payment_type` and `Payment.payment_type`: `String(10)`, may be null, CHECK in `PaymentType`. Existing rows stay null. Migration message: `add payment type to bills and payments`.
- `BillCreate`, `BillUpdate`, `BillOut`: optional `payment_type`. `PATCH` with `null` clears it.
- `PaymentIn.payment_type`: optional. `PaymentOut` returns the resolved value.
- Pure, in `domain.py`:

```python
def resolve_payment_type(sent: str | None, existing: str | None, bill_default: str | None) -> str | None:
    """The one sent, else the one already on this payment, else the bill's, else None."""
```

- `upsert_payment` uses it. Sending `null` is the same as sending nothing.

## Steps

1. Columns and migration.
2. Schemas.
3. The rule and `upsert_payment`.

## Tests

- `test_sent_type_wins`, `test_existing_type_beats_the_bill`, `test_bill_type_is_the_default`, `test_nothing_set_is_none`
- `test_correcting_the_amount_keeps_an_overridden_type`
- `test_changing_the_bill_does_not_change_past_payments`
- `test_patch_can_clear_the_bill_type`
- `test_old_clients_without_the_field_still_work`

## Acceptance criteria

- [ ] The order of precedence matches EPIC-002 §5.5
- [ ] The current web app works unchanged against this API
- [ ] Existing bills and payments keep working with no type
- [ ] `uv run alembic heads` prints one head after updating from `feat/expenses-backend`
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

In `/docs`: set a bill to `credit`, pay it without a type, and see `credit` in the answer. Pay again with `cash`, then change only the amount: it stays `cash`.

## Review guide

1. `resolve_payment_type`: four lines, four tests.
2. `upsert_payment`: is the old value read before it is overwritten?

Should *not* be in the diff: expenses.

## Out of scope

- Creating the expense → [BE-145-record-expense-when-bill-paid](BE-145-record-expense-when-bill-paid.md).
- The form and the button → [FE-061-set-bill-payment-type](../frontend/FE-061-set-bill-payment-type.md), [FE-062-pay-and-override-type](../frontend/FE-062-pay-and-override-type.md).

## Notes / log
