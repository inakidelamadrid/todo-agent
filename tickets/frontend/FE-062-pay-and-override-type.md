# FE-062: Pay and override the payment type

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-145-record-expense-when-bill-paid](../backend/BE-145-record-expense-when-bill-paid.md), [FE-061-set-bill-payment-type](FE-061-set-bill-payment-type.md)
- **Can run in parallel with:** FE-058, FE-059, FE-060, FE-064
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~90 lines, 4 files plus tests, ~12 min

## Goal

A bill can be paid with a different payment type this time, without changing the bill.

## Why this ticket exists

The usual type is right most months. The exception should take two taps and no editing.

## Read first

- `MarkPaidPopover.tsx`, `BillsMonthView.tsx` (`pay`) and `useBillsStore.ts` (`markPaid`).
- `DESIGN.md`: The One Scarlet Rule.

## Design

- **Pattern:** optimistic update, then the server's answer replaces it, because the API decides the final type.

## Packages

None new.

## Details

**The popover**

- Under the date: "Paid with Credit", or "Payment type not set".
- **Mark paid** (primary): pays without sending a type.
- **Pay and override type** (outline, below): shows the five types as buttons in the same popover. Choosing one pays at once. **Back** returns.
- Both are disabled while the amount or date is invalid.
- Focus moves to the first type when the choices open, and `Esc` closes the popover.

**Code**

- `onConfirm(actualCents, paidAt, override?: PaymentType)`.
- `putPayment` sends `paymentType` only when there is an override.
- `markPaid` in the store shows the bill's type at once, then keeps the payment the API returns.
- **Redo** after an undo sends the type the payment had.
- Toast: "Internet paid · $499.00 · Cash". Leave the type out when it isn't set.

## Steps

1. Client and store, with tests.
2. The popover.

## Tests

- `paying without an override sends no payment type`
- `an override sends it and leaves the bill unchanged`
- `the server's payment type replaces the optimistic one`
- `redo keeps the overridden type`

## Acceptance criteria

- [ ] Overriding never changes the bill's own setting
- [ ] The usual path is still one button
- [ ] The whole popover works with the keyboard
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Set a bill to Credit. Pay it with **Pay and override type** → Cash. The bill still says Credit, and `#expenses` shows Cash.

## Review guide

1. `putPayment`: is the field left out, not sent as `null`?
2. Only one scarlet button.

## Out of scope

- Changing the type of a past payment, other than undoing and paying again.

## Notes / log
