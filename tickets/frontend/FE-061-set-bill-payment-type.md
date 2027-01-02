# FE-061: Choose a bill's payment type

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-144-add-payment-type-to-bills](../backend/BE-144-add-payment-type-to-bills.md), [FE-056-expense-types-and-client](../archived/frontend/FE-056-expense-types-and-client.md)
- **Can run in parallel with:** FE-057, FE-063, FE-071
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~50 lines, 4 files plus tests, ~8 min

## Goal

The bill form has a **Payment type** field, and the web app keeps it on bills and payments.

## Why this ticket exists

It sets the default that every payment of that bill will use.

## Read first

- `BillFormSheet.tsx`, `api/client.ts` and `model/types.ts` in `web/src/features/bills/`.

## Packages

None new.

## Details

- `Bill` and `Payment` gain `paymentType: PaymentType | null`, from `web/src/lib/paymentType.ts`.
- `toBill` copies the field. It lists fields one by one, so forgetting it would silently drop the value.
- The form gets a select after "Usual amount": Not set, Credit, Debit, Cash, Transfer, Other. New bills start at Not set.
- "Not set" is sent as `null`.
- Bills imported from old browser data get `null`.

## Steps

1. Types and client, with tests.
2. The field.

## Tests

- `toBill keeps the payment type`
- `"Not set" is sent as null`
- `an imported bill has no payment type`

## Acceptance criteria

- [ ] The value survives a save and a page reload
- [ ] It can be set back to "Not set"
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

Edit a bill, choose Credit, save, reload and open it again.

## Review guide

1. `toBill`.
2. No second list of payment types.

## Out of scope

- Using it when paying → [FE-062-pay-and-override-type](FE-062-pay-and-override-type.md).

## Notes / log
