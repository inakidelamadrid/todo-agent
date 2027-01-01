# FE-058: Add and edit an expense

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [FE-057-expenses-list-screen](FE-057-expenses-list-screen.md)
- **Can run in parallel with:** FE-059, FE-063, FE-064
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~150 lines, 4 files plus tests, ~15 min

## Goal

An expense can be added or corrected from a sheet.

## Why this ticket exists

Hand entry covers cash and everything the parser never saw. The fields are their own component because the inbox reuses them ([FE-060-accept-expense-in-inbox](FE-060-accept-expense-in-inbox.md)).

## Read first

- `web/src/features/bills/components/BillFormSheet.tsx`: draft, validation and server field errors.
- `web/src/features/inbox/components/EditItemSheet.tsx`: 44px targets on phones.
- [The design](https://claude.ai/artifact/TbZ1AKfK3QCDVqW5X277jJ), page "New expense drawer". Nacho chose drawer A on 2027-01-01: the same right-hand sheet as a bill, full width on phones, with Currency beside Amount and Paid with beside Date.

## Design

- **Pattern:** a pure draft model (`toDraft`, `validate`, `fromDraft`) under a presentational form.

## Packages

None new.

## Details

- `model/expenseForm.ts` (new, pure): the draft and its three functions. Amounts go through `toCents` from bills.
- `components/ExpenseFields.tsx` (new): the fields only, with values, errors and `onChange` as props.
- `components/ExpenseFormSheet.tsx` (new): the sheet, saving and errors.
- `ExpensesScreen.tsx` (changed): the **Add expense** button (the page's only scarlet one), and a click on a row opens it for editing.

| Field | Default when adding |
|---|---|
| Description | empty, focused |
| Amount and currency | empty; the screen's currency |
| Category | Other |
| Paid with | Not set |
| Date | today; `max` is today |
| Note (optional) | empty |

- **A bill's expense:** only the note is editable. The rest is read-only, with "This comes from a bill. Change or undo the payment in Bills." and a link to `#bills`.
- After saving, the list reloads. If the date is outside the period shown, the toast says so: "Saved in November."
- Server errors appear on their field; anything else is a toast, and the form keeps its values.

## Steps

1. The form model and tests.
2. The fields and the sheet.
3. Wire it to the screen.

## Tests

- `an empty or zero amount is refused`
- `a future date is refused`
- `"Not set" is sent as null`
- `an edit sends only the changed fields`
- `a bill's expense sends only its note`

## Acceptance criteria

- [ ] Adding needs only a description and an amount
- [ ] A failed save never loses what was typed
- [ ] A bill's expense can't be changed here, except its note
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Add "Coffee", 65, Cash. Edit it to 70. Stop the API and save again: the form stays open with your values.

## Review guide

1. `expenseForm.ts`: money as integer cents only.
2. `ExpenseFields.tsx`: no store or API import.

Should *not* be in the diff: delete, inbox changes.

## Out of scope

- Delete → [FE-059-delete-expense-with-undo](FE-059-delete-expense-with-undo.md).

## Notes / log
