# BE-135: Expense schemas, categories and payment types

- **Status:** done
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../../Epics/EPIC-002-expense-tracking-telegram.md) §5.1
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** BE-147, BE-153, BE-155, FE-063, FE-070, FE-071
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~90 lines, 2 files plus tests, ~10 min

## Goal

The API has one strict, frozen definition of an expense, its categories and its payment types. No table or route uses it yet.

## Why this ticket exists

The table, the parser, the inbox and bills all need the same two lists. Defining them first means nobody writes them twice.

## Read first

- `api/app/bills/schemas.py`: the shape to imitate (`Currency`, `MAX_CENTS`, `_CamelModel`, trimmed text).

## Design

- **Pattern:** parse, don't validate. Pydantic turns JSON into a trusted value once, at the edge.
- **Data flow:** JSON → `ExpenseCreate` → (later) repository.

## Packages

None new.

## Details

**`api/app/bills/schemas.py`** (changed): add `PaymentType` next to `Currency`. It lives here because bills need it too, and `expenses` already imports from `bills`, never the other way round.

```python
class PaymentType(StrEnum):
    CREDIT = "credit"
    DEBIT = "debit"
    CASH = "cash"
    TRANSFER = "transfer"
    OTHER = "other"
```

**`api/app/expenses/__init__.py`**, **`api/app/expenses/schemas.py`** (new):

- `ExpenseCategory(StrEnum)`: `groceries`, `dining`, `transport`, `fuel`, `health`, `kids`, `home`, `personal-care`, `entertainment`, `shopping`, `travel`, `gifts`, `education`, `other`, then the four bill lines `utilities`, `telecom`, `streaming`, `software`.
- `ExpenseCreate`:

| Field | Rule |
|---|---|
| `description` | 1–120 characters, trimmed |
| `amount_cents` | int, 1–`MAX_CENTS` |
| `currency` | `Currency` |
| `category` | `ExpenseCategory`, default `other` |
| `payment_type` | `PaymentType` or `None`, default `None` |
| `spent_on` | date |
| `note` | 0–200 characters, trimmed, default `""` |

- `ExpenseUpdate`: the same fields, all optional. Only `payment_type` accepts an explicit `null`; `null` for any other field answers `422`. Absent fields hold pydantic's `MISSING` sentinel — handlers read `model_dump(exclude_unset=True)` (see BE-138).
- `ExpenseOut`: `ExpenseCreate`'s fields plus `id`, `inbox_item_id`, `bill_id`, `bill_period` (all three may be null), `created_at`, `updated_at`; `from_attributes=True`.
- All use `extra="forbid"` except `ExpenseOut`, camelCase on the wire, and are frozen.
- "Not in the future" is not checked here, because it needs a clock. [BE-138-expense-crud-routes](../../backend/BE-138-expense-crud-routes.md) does it.

## Steps

1. `PaymentType`.
2. `ExpenseCategory` and the three models, with tests.

## Tests

`api/tests/test_expense_schemas.py`

- `test_every_bill_line_is_a_category`: fails if someone adds a `Line` without a category.
- `test_amount_must_be_at_least_one_cent`
- `test_description_is_trimmed_and_limited`
- `test_payment_type_defaults_to_none`
- `test_update_accepts_null_payment_type_only`
- `test_unknown_field_is_rejected`
- `test_wire_format_is_camel_case`
- `test_out_reads_snake_case_attributes` (from review): `ExpenseOut` from a plain namespace, `inboxItemId`/`billId`/`billPeriod` null and set.
- `test_out_wire_format_is_camel_case` (from review): the Out dump names those three fields camelCase.
- `test_update_json_schema_builds_without_warnings` (from review): `model_json_schema()` on all three models, both modes, no pydantic warning; the `MISSING` sentinel leaks no default into the schema.

## Acceptance criteria

- [ ] The two lists match EPIC-002 §5.1 exactly
- [ ] An amount of 0 is refused
- [ ] A missing payment type is `null`, never a guess
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-test`.

## Review guide

1. `ExpenseCategory`: the same words as the epic?
2. `ExpenseUpdate`: can `null` slip into a required field?

Should *not* be in the diff: a table, a route, a payment type on bills.

## Out of scope

- The table → [BE-136-create-expenses-table](BE-136-create-expenses-table.md).
- Payment type on bills → [BE-144-add-payment-type-to-bills](../../backend/BE-144-add-payment-type-to-bills.md).

## Notes / log
- 2027-01-01: Reviewed in the sweep up to e0c5a9d (PR #143, in `main` through PR #146).
