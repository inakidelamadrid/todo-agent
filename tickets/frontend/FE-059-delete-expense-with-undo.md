# FE-059: Delete an expense, with Undo

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [FE-058-add-and-edit-expense](../archived/frontend/FE-058-add-and-edit-expense.md), [FE-071-undo-bill-delete-without-copies](FE-071-undo-bill-delete-without-copies.md)
- **Can run in parallel with:** FE-060, FE-064
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~50 lines, 3 files plus tests, ~8 min

## Goal

Deleting an expense is instant, and Undo brings back the very same expense.

## Why this ticket exists

If Undo created a new expense, it would lose its link to the inbox item. [FE-071-undo-bill-delete-without-copies](FE-071-undo-bill-delete-without-copies.md) built a delete that waits for the toast, and this ticket reuses it.

## Read first

- `web/src/lib/deferredDelete.ts` ([FE-071-undo-bill-delete-without-copies](FE-071-undo-bill-delete-without-copies.md)) and how bills use it.
- The design: [edit](../../Epics/assets/EPIC-002-design/drawer-edit.png).

## Design

- **Pattern:** deferred command. The row hides at once, and the API call happens when the toast closes.

## Packages

None new.

## Details

- `useExpensesStore.ts`: `hide(id)`, `show(id)` and `remove(id)`. Hidden expenses leave the list and the total, also after a reload.
- `ExpenseFormSheet.tsx`: a quiet **Delete expense** button when editing: ghost, `text-destructive`, full width, under Cancel and Save changes. One press deletes, with no second confirmation as bills have, because Undo covers a mistake. It isn't shown for a bill's expense.
- Toast: "Coffee deleted" with **Undo**.
- If the API refuses, the row returns with "Couldn't delete Coffee."

## Steps

1. Store functions and tests.
2. The button and the toast.

## Tests

- `a hidden expense leaves the total`
- `undo makes no API call`
- `a reload while the toast is open keeps it hidden`
- `a failed delete brings it back`

## Acceptance criteria

- [ ] Undo restores the same `id`
- [ ] Exactly one `DELETE` is sent when the toast closes without Undo
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Delete an expense and press Undo. Delete it again, wait for the toast to close, then reload the page.

## Review guide

1. Is `deferredDelete` reused, not copied?
2. The total while the toast is open.

## Out of scope

- Deleting several at once.

## Notes / log
