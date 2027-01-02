# FE-058: Add and edit an expense

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../../Epics/EPIC-002-expense-tracking-telegram.md) §5.6
- **Assigned agent / harness / model:**
- **Depends on:** [FE-057-expenses-list-screen](../../frontend/FE-057-expenses-list-screen.md)
- **Can run in parallel with:** FE-059, FE-063, FE-064
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~150 lines, 4 files plus tests, ~15 min

## Goal

An expense can be added or corrected from a sheet.

## Why this ticket exists

Hand entry covers cash and everything the parser never saw. The fields are their own component because the inbox reuses them ([FE-060-accept-expense-in-inbox](../../frontend/FE-060-accept-expense-in-inbox.md)).

## Read first

- `web/src/features/bills/components/BillFormSheet.tsx`: draft, validation and server field errors.
- `web/src/features/inbox/components/EditItemSheet.tsx`: 44px targets on phones.
- The design: [add](../../../Epics/assets/EPIC-002-design/drawer-add.png), [edit](../../../Epics/assets/EPIC-002-design/drawer-edit.png), [from a bill](../../../Epics/assets/EPIC-002-design/drawer-from-bill.png) and [phone](../../../Epics/assets/EPIC-002-design/drawer-phone.png).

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

**Layout**, the same sheet as `BillFormSheet`: on the right, `sm:max-w-md`, full width on phones.

- Fields go in the order of the table, with Currency (7rem) before Amount in one row, and Paid with beside Date in another.
- The footer stays visible: **Cancel** (outline) and the submit button (scarlet), side by side.

| | Title | Line below it | Submit |
|---|---|---|---|
| Add | Add an expense | It counts on the day you spent it. | Add expense |
| Edit | Edit Running shoes | Changes show up in the list and the graphs. | Save changes |
| From a bill | Electricity | A bill you paid | Save note |

| Error | Message under the field |
|---|---|
| No description | Say what it was, like “Coffee”. |
| No amount, or zero | Enter an amount above zero, like 65.00. |
| A future date | Pick today or an earlier day. |

- **A bill's expense:** only the note is editable. The amount, category, payment type and date are a read-only list, under "This comes from a bill. Change or undo the payment in Bills." and a link to `#bills`.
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

- [ ] The three forms match the pictures, without **Delete expense**, which is FE-059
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

- Delete → [FE-059-delete-expense-with-undo](../../frontend/FE-059-delete-expense-with-undo.md).

## Notes / log
- 2027-01-01: Reviewed in the sweep up to 501f4a3 (in `main` through PR #159). Checked by code and tests only; the boxes that need a browser were not checked.
