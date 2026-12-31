# BE-145: Paying a bill records its expense

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-138-expense-crud-routes](BE-138-expense-crud-routes.md), [BE-144-add-payment-type-to-bills](BE-144-add-payment-type-to-bills.md), [FE-071-undo-bill-delete-without-copies](../frontend/FE-071-undo-bill-delete-without-copies.md)
- **Can run in parallel with:** BE-140, BE-142, BE-143
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~90 lines, 3 files plus tests, ~15 min

## Goal

Marking a bill paid creates its expense, paying again updates it, and undo removes it, always in the same transaction.

## Why this ticket exists

Bill payments are real spending, and nobody should have to log them twice.

**Why it waits for [FE-071-undo-bill-delete-without-copies](../frontend/FE-071-undo-bill-delete-without-copies.md):** today, "Undo" after deleting a bill creates a *copy* of the bill and pays it again. Expenses outlive their bill, so with this ticket each undo would count the money twice.

## Read first

- `pay_bill` and `unpay_bill` in `api/app/bills/router.py`.
- `api/app/expenses/models.py`: the link to `payments`.

## Design

- **Pattern:** functional core, imperative shell. A pure function says what should happen; the repository does it.
- **Data flow:** `PUT` → `upsert_payment` → `expense_change(...)` → create, update, delete or nothing.

## Packages

None new.

## Details

**`api/app/expenses/from_bill.py`** (new, pure):

```python
def expense_change(bill: BillFacts, payment: PaymentFacts, exists: bool) -> Create | Update | Remove | Nothing
```

| Payment | Expense exists? | Result |
|---|---|---|
| amount > 0 | no | `Create`: description = bill's name, category = bill's `line`, note `""`, plus the fields below |
| amount > 0 | yes | `Update`: `amount_cents`, `currency`, `spent_on`, `payment_type` only |
| amount 0 | yes | `Remove` |
| amount 0 | no | `Nothing` |

- An update never touches the description, category or note, so renaming a bill doesn't rewrite old expenses.
- `spent_on` is the payment's `paidAt`. A future `paidAt` is allowed, as today.

**`api/app/expenses/repository.py`** (changed): `expense_for_payment(session, bill_id, period)` and `apply_bill_change(session, …)`.

**`api/app/bills/router.py`** (changed)

- `pay_bill` applies the change after `upsert_payment`.
- `unpay_bill` deletes the expense **before** the payment. In the other order, `ON DELETE SET NULL` would leave it behind as an ordinary expense.
- Response bodies don't change.

## Steps

1. The pure function and its table of tests.
2. Repository functions.
3. The two routes.

## Tests

- One test per row of the table
- `test_paying_creates_one_expense_with_the_bills_details`
- `test_paying_again_updates_the_same_expense`
- `test_note_and_category_survive_a_second_payment`
- `test_undo_removes_the_expense_and_is_idempotent`
- `test_paying_again_after_undo_creates_one_expense`
- `test_deleting_the_bill_keeps_the_expense`
- `test_a_failed_expense_rolls_back_the_payment`

## Acceptance criteria

- [ ] A paid bill with an amount above 0 always has exactly one expense
- [ ] Undo leaves nothing behind
- [ ] The payment and the expense are saved together or not at all
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Pay a bill in the web app, check `GET /expenses`, press Undo, and check again.

## Review guide

1. `expense_change` against the table.
2. `unpay_bill`: the order of the two deletes.

Should *not* be in the diff: past payments, web changes.

## Out of scope

- Payments made before this ticket → [BE-146-add-expenses-for-paid-bills](BE-146-add-expenses-for-paid-bills.md).

## Notes / log
