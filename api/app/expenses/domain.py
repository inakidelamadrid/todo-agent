"""Pure rules for expenses.

No clock, no database, no HTTP: callers pass in what matters.
"""

import calendar
from datetime import date
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.expenses.models import Expense

# The longest range a list or summary may cover: 366 distinct days.
_MAX_RANGE_DAYS = 366


def month_range(day: date) -> tuple[date, date]:
    """First and last day of the month containing `day`."""
    last_day = calendar.monthrange(day.year, day.month)[1]
    return date(day.year, day.month, 1), date(day.year, day.month, last_day)


def range_problem(start: date, end: date) -> str | None:
    """A message when the range is invalid or too long; None when fine."""
    if end < start:
        return "\"to\" must not be before \"from\""
    if (end - start).days + 1 > _MAX_RANGE_DAYS:
        return "The range must be at most 366 days"
    return None


def is_bill_expense(expense: "Expense") -> bool:
    """Both link columns are set (the CHECK keeps them together)."""
    return expense.bill_id is not None


def bill_edit_refused(is_bill: bool, changed: frozenset[str]) -> bool:
    """A bill's expense may only change its note here."""
    return is_bill and bool(changed - {"note"})
