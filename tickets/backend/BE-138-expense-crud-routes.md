# BE-138: `/expenses` CRUD routes

- **Status:** review
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** backend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.2, §5.5
- **Assigned agent / harness / model:**
- **Depends on:** [BE-137-save-and-find-expenses](BE-137-save-and-find-expenses.md)
- **Can run in parallel with:** BE-139, BE-141, BE-144
- **Public endpoint?** no
- **PR target:** `feat/expenses-backend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~130 lines, 3 files plus tests, ~15 min

## Goal

Expenses can be listed, created, read, changed and deleted over HTTP, behind the shared auth dependency.

## Why this ticket exists

It is the first usable piece of the epic: the web screens need nothing else to start. The five routes are one ticket because each is a few lines over one repository function.

## Read first

- `api/app/bills/router.py`: thin routes and `_bill_or_404`.
- `api/app/main.py`: routers are mounted with `require_principal` once, never inside the router.
- `today_in` in `api/app/inbox/domain.py`: today's date in Mexico City.

## Design

- **Pattern:** thin controller, with two pure rules in `domain.py`.
- **Data flow:** request → schema → pure rule → repository → `ExpenseOut`.

## Packages

None new.

## Details

**`api/app/expenses/domain.py`** (new), all pure:

- `month_range(day: date) -> tuple[date, date]`: first and last day of that month.
- `range_problem(start, end) -> str | None`: a message when `end < start` or the range is longer than 366 days.
- `is_bill_expense(expense) -> bool`: `bill_id` is set.
- `bill_edit_refused(is_bill: bool, changed: frozenset[str]) -> bool`: true when a bill's expense would change anything except `note`.

**`api/app/expenses/router.py`** (new), mounted in `main.py`:

| Route | Success | Errors |
|---|---|---|
| `GET /expenses?from=&to=&category=&paymentType=&currency=` | `200`, a list | `422` bad date, range or filter |
| `POST /expenses` | `201` with `Location` | `422` |
| `GET /expenses/{id}` | `200` | `404` |
| `PATCH /expenses/{id}` | `200` | `404`, `422`, `409` for a bill's expense |
| `DELETE /expenses/{id}` | `204` | `404`, `409` for a bill's expense |

- `from` and `to` go together: one without the other answers `422`. With neither, the current month in Mexico City.
- `spentOn` after today in Mexico City answers `422`, with `spentOn` in the error's `loc` so the form can show it. An unchanged date is never re-checked.
- `409` body: `{"detail": "This expense comes from a bill. Change or undo the payment in Bills."}`
- Get the current time through one small function in the router, so tests can pin it.
- **`ExpenseUpdate` uses pydantic's `MISSING` sentinel** (BE-135): fields the caller did not send hold `MISSING`, never `None`; only `paymentType: null` is a real change to null. Read changes with `model_dump(exclude_unset=True)` — today a plain dump happens to match it (MISSING fields never serialize), but `exclude_unset` is the explicit contract the repository relies on.

## Steps

1. The pure rules and tests.
2. `GET` and `POST`.
3. `GET` by id, `PATCH`, `DELETE`.
4. Mount the router.

## Tests

`api/tests/test_expenses_domain.py`, `api/tests/test_expenses_api.py`

- `test_month_range_handles_february`
- `test_range_over_a_year_is_refused`
- `test_list_defaults_to_the_current_month`
- `test_from_without_to_is_422`
- `test_future_spent_on_is_422_on_that_field`
- `test_today_in_mexico_city_is_allowed_when_utc_is_already_tomorrow`
- `test_bill_expense_note_can_be_edited`
- `test_bill_expense_amount_and_delete_are_409`
- `test_missing_and_wrong_key_are_401`: on every route this ticket adds.

## Acceptance criteria

- [ ] All five routes work and match the table above
- [ ] A bill's expense can't be changed or deleted here, except its note
- [ ] Every route answers `401` without valid credentials
- [ ] Tests pass (`make api-test`)
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

`make api-dev`, open `/docs`, authorise with your key, create an expense and list it.

## Review guide

1. `domain.py`: any clock or database? There should be none.
2. `main.py`: mounted once with `require_principal`.
3. The `409` cases.

Should *not* be in the diff: totals, inbox or bill changes.

## Out of scope

- `GET /expenses/summary` → [BE-140-expense-summary-route](BE-140-expense-summary-route.md).

## Notes / log

- Branch `idelamadrid/BE-138` from `feat/expenses-backend`, after BE-137 merged (PR #148).
- The clock is pinned through `router._now_utc` (the one small function); `_now_utc` → `today_in` keeps the Mexico City math real, so DST changes in the zoneinfo data stay correct.
- Bill-link expenses are seeded straight into the database in tests: creating them over the API is BE-145's job.
- Mexico City has no DST since 2022 (fixed UTC-6); the "UTC is already tomorrow" test pins 05:00Z → 23:00 the previous day.
- Range check: "at most 366 days" counts distinct days, so Jan 1 → Jan 1 next year passes, Jan 2 next year fails.
- Review round 1: `_bill_conflict()` is now the same kind of factory as `_not_found`/`_future_error` (no shared exception instance); the PATCH guard passes `is_bill_expense(expense)` into `bill_edit_refused` instead of a literal `True`; `_future_error`'s detail item now carries `"type": "value_error"` like Pydantic's body; added the mixed `note + amountCents` PATCH case and an empty `{}` PATCH on a plain expense. The `= MISSING` defaults stay unannotated for type checkers: this repo runs ruff only.
- 2027-01-01: Read in the sweep up to 501f4a3 with no fault in the code. Not archived: the API tests could not run in the reviewer's clone (see `reviews/2027-01-01-501f4a3.md`, finding 2).
