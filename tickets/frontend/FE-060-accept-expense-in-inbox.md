# FE-060: Edit and accept an expense in the inbox

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.3
- **Assigned agent / harness / model:**
- **Depends on:** [BE-143-accept-expense-from-inbox](../backend/BE-143-accept-expense-from-inbox.md), [FE-058-add-and-edit-expense](../archived/frontend/FE-058-add-and-edit-expense.md)
- **Can run in parallel with:** FE-059, FE-062, FE-064
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~140 lines, 6 files plus tests, ~15 min

## Goal

An expense card in the inbox shows what was understood, and can be accepted or corrected.

## Why this ticket exists

It closes the loop from a dump to a recorded expense. The API side is [BE-143-accept-expense-from-inbox](../backend/BE-143-accept-expense-from-inbox.md).

## Read first

- `web/src/features/inbox/model/types.ts`, `model/itemView.ts`, `api/client.ts`, `InboxScreen.tsx`.
- `web/src/features/expenses/components/ExpenseFields.tsx`.
- The fields in the sheet look like [the Add an expense drawer](../../Epics/assets/EPIC-002-design/drawer-add.png). The card itself has no picture: follow the current inbox cards.

## Design

- **Pattern:** discriminated union. `acceptItem` answers with a task or an expense, and the screen handles both.

## Packages

None new.

## Details

- `InboxItem`, expense variant: add `category`, `paymentType` and `spentOn`, all possibly null.
- `Accepted` becomes `{ item, task } | { item, expense }`.
- `itemView`: chips for the category, the payment type (hidden when not set) and the date. `canAccept` is true for expenses.
- The card's note becomes "Notes can be accepted in a later update."
- **Edit** on an expense opens a sheet with `ExpenseFields` and **Accept with changes**.
- **Accept** on an expense whose currency isn't MXN or USD, or whose amount is 0, opens that sheet with the field marked, instead of failing.
- Toast: "Added to your expenses." with **View**, which opens `#expenses`. Refresh the expenses store if it has already loaded.
- Accept all doesn't change: it still counts only tasks and reminders.

## Steps

1. Types, client and `itemView`, with tests.
2. The card.
3. The sheet and the wiring.

## Tests

- `an expense shows category, payment type and date`
- `an unknown payment type shows no chip`
- `accepting an expense returns the expense`
- `a EUR expense opens the form instead of being accepted`
- `the accept-all count ignores expenses`

## Acceptance criteria

- [ ] An expense with complete details is accepted in one tap
- [ ] Edits are what gets saved
- [ ] Task, reminder and note cards behave as before
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Dump `paid 250 gas`, accept it, and open `#expenses`. Dump another, edit the category first, then accept.

## Review guide

1. The `Accepted` union: is every use handled?
2. `itemView`: one place decides `canAccept`.

Should *not* be in the diff: API changes, a second set of expense fields.

## Out of scope

- Accepting notes.

## Notes / log
