# FE-071: Undo a deleted bill without making a copy

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** FE-056, FE-063, FE-070
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~100 lines, 4 files plus tests, ~12 min

## Goal

Undo after deleting a bill brings back the same bill. The API call is made only when the toast closes.

## Why this ticket exists

Today the bill is deleted at once, and Undo creates a **new** bill and pays its months again. That is harmless now. Once paying a bill records an expense ([BE-145-record-expense-when-bill-paid](../backend/BE-145-record-expense-when-bill-paid.md)), and expenses outlive their bill, every such undo would count the money twice. Expenses need the same behaviour ([FE-059-delete-expense-with-undo](FE-059-delete-expense-with-undo.md)), so the timing goes into a small shared function.

## Read first

- `remove` in `web/src/features/bills/components/BillsMonthView.tsx`.
- `removeBill` and `restoreBill` in `web/src/features/bills/store/useBillsStore.ts`.
- Sonner's `onAutoClose` and `onDismiss` options, in its docs.

## Design

- **Pattern:** deferred command. Undo cancels something that hasn't happened yet, instead of rebuilding what was lost.

## Packages

None new.

## Details

**`web/src/lib/deferredDelete.ts`** (new):

```ts
/** Runs exactly one of the two, once, whichever is called first. */
export const createDeferred = (commit: () => void, undo: () => void) =>
  ({ commit: () => void, undo: () => void })
```

- And `deleteWithUndo({ message, commit, undo })`, which shows the toast for 5 seconds. **Undo** calls `undo`; `onAutoClose` and `onDismiss` call `commit`. Pressing Undo can also fire `onDismiss`, which is why only the first call counts.

**Bills store**

- `hideBill(id)`: the bill and its payments leave the screen, and the id goes into `hiddenIds`.
- `showBill(id)`: the reverse.
- `removeBill(id)`: calls the API. On failure it shows the bill again and rejects.
- `loadBills` and `loadMonth` leave hidden bills out while a toast is open.
- Remove `restoreBill` and its test.

**If the page closes while the toast is open,** nothing is deleted and the bill is there next time. Losing a delete is better than losing a bill.

## Steps

1. `createDeferred` and tests.
2. The store.
3. The screen.

## Tests

- `only the first of commit and undo runs`
- `undo makes no API call`
- `a hidden bill stays hidden after a reload`
- `a failed delete shows the bill again`

## Acceptance criteria

- [ ] After Undo, the bill has the same `id` and the same payments
- [ ] Exactly one `DELETE` is sent, and only after the toast closes
- [ ] No code path creates a bill in order to restore one
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

1. Delete a bill and press Undo. The network panel shows no request.
2. Delete it again and wait. One `DELETE` is sent.

## Review guide

1. `createDeferred`: could both run?
2. `restoreBill` is really gone.

Should *not* be in the diff: API changes.

## Out of scope

- Expenses → [FE-059-delete-expense-with-undo](FE-059-delete-expense-with-undo.md).

## Notes / log
