# BE-142: Teach `parse_dump` what was spent, and how

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.4
- **Assigned agent / harness / model:**
- **Depends on:** [BE-141-store-parsed-expense-details](BE-141-store-parsed-expense-details.md)
- **Can run in parallel with:** BE-143, BE-144
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~110 lines, 8 files (three generated), ~15 min

## Goal

"Pay gym 600" becomes a task. "450 uber ayer en efectivo" becomes an expense with a category, a payment type and a date.

## Why this ticket exists

The parser treats money *to be paid* as an expense, which would count money that was never spent. It also knows nothing about categories or payment types. The model, prompt, schemas and blueprint change in one pull request because a test fails if any of them disagree.

## Read first

- `integrations/make/README.md` and the `tasks-inbox` skill.
- The `make-com-security` skill: run its check before the pull request.
- `api/tests/test_make_schemas.py`.

## Design

- **Pattern:** one contract, generated outward: Pydantic → JSON Schema → scenario.

## Packages

None new.

## Details

**`ExpenseCandidate`** (`api/app/inbox/schemas.py`) gains three fields. They are optional, so an answer without them is still valid:

- `category: ExpenseCategory = other`
- `payment_type: PaymentType | None = None`
- `spent_on: date | None = None`

`drafts_from_result` (`domain.py`) and `_item_payload` (`router.py`) carry them.

**Prompt** (`integrations/make/prompts/parse_dump.md`)

- Replace the `expense` line with:
  > `expense`: money already spent, with an amount ("pagué 250 de gasolina", "lunch 189.90"). Money still to be paid ("pay gym 600", "pagar internet 499") is a `task`, and its `summary` keeps the amount. Without an amount it is a `task`.
- Add to **Dates**:
  > `spentOn`: the day the money was spent, never after `today`. A weekday name means its most recent occurrence. Without a date, use `today`.
- Add to **Fields**:
  > `category`: the closest one from the schema, or `other` when unsure.
  >
  > `paymentType`: only when the text says how it was paid ("en efectivo", "con débito", "transferencia"). Otherwise null. "Con tarjeta" alone is null, because it could be credit or debit.

**Test cases** (`integrations/make/e2e/cases.json`)

- Change the three cases with "pay gym 600", "pagar gym 600" and "pagar internet 499": that item is now a `task`.
- Add:

| Dump | Expected |
|---|---|
| `450 uber ayer en efectivo` | 45000 MXN, `transport`, `cash`, `2026-12-24` |
| `gasté 300 en gasolina el lunes con débito` | 30000 MXN, `fuel`, `debit`, `2026-12-21` |
| `súper 1250 con tarjeta` | 125000 MXN, `groceries`, `paymentType` null, `2026-12-25` |

- Check that `run_dumps.py` compares the new keys, and that a key missing from the answer is a failure.

**Development splitter** (`dev_parser.py`): `paid`, `pagué`, `gasté` or `$` with an amount is an expense; `pay` and `pagar` give a task that keeps the amount.

**Human steps** (the agent prepares, you do)

1. Run the API from this branch **before** changing the scenario. The code on `main` rejects unknown fields, so until this reaches `main` through `feat/expenses-backend`, workspaces on `main` get one unsplit item per dump.
2. Paste the new prompt and `parse_dump.model.schema.json` into `parse_dump_dev`.
3. Export the blueprint to `integrations/make/blueprints/parse_dump.json`.

## Steps

1. The model, the mapping and tests.
2. Prompt, cases, then `make make-schemas`.
3. The human steps.
4. The end-to-end run (`integrations/make/e2e/README.md`) and the security check.

## Tests

- `test_expense_without_the_new_fields_is_still_valid`
- `test_drafts_carry_category_payment_type_and_date`
- `test_unknown_category_from_the_parser_is_rejected`
- `test_dev_splitter_makes_a_task_from_pay_and_an_expense_from_paid`
- The existing blueprint tests pass with the new export.

## Acceptance criteria

- [ ] All 23 end-to-end cases pass against `parse_dump_dev`
- [ ] "Pay gym 600" becomes a task that still says 600
- [ ] "Con tarjeta" never becomes credit or debit
- [ ] The `make-com-security` check is clean
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

With `DUMP_PARSER=make`, dump `pay gym 600, also 450 uber ayer en efectivo`. The inbox shows a task and an expense.

## Review guide

1. The prompt: could any rule invite a guess?
2. The blueprint diff: only the prompt and the schema.
3. The three changed cases.

Should *not* be in the diff: a webhook address or key, or a change to the scenario's shape.

## Out of scope

- Accepting the expense → [BE-143-accept-expense-from-inbox](BE-143-accept-expense-from-inbox.md).
- The production scenario: copy the same prompt and schema there **after** the API is deployed.

## Notes / log
