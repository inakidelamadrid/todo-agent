"""Tests for the pure expense rules (no database)."""

from datetime import date

from app.expenses.domain import bill_edit_refused, month_range, range_problem


def test_month_range_handles_february() -> None:
    assert month_range(date(2026, 2, 14)) == (date(2026, 2, 1), date(2026, 2, 28))
    assert month_range(date(2028, 2, 29)) == (date(2028, 2, 1), date(2028, 2, 29))


def test_month_range_keeps_the_month() -> None:
    assert month_range(date(2026, 12, 5)) == (date(2026, 12, 1), date(2026, 12, 31))


def test_range_in_reverse_is_refused() -> None:
    assert range_problem(date(2026, 6, 10), date(2026, 6, 1)) is not None


def test_range_over_a_year_is_refused() -> None:
    assert range_problem(date(2026, 1, 1), date(2027, 1, 3)) is not None
    # Jan 1 2026 through Jan 1 2027 is exactly 366 distinct days.
    assert range_problem(date(2026, 1, 1), date(2027, 1, 1)) is None


def test_bill_edit_rules() -> None:
    # An ordinary expense changes freely; a bill's only through its note.
    assert bill_edit_refused(False, frozenset({"amount_cents"})) is False
    assert bill_edit_refused(True, frozenset({"note"})) is False
    assert bill_edit_refused(True, frozenset()) is False  # nothing changed
    assert bill_edit_refused(True, frozenset({"note", "amount_cents"})) is True
    assert bill_edit_refused(True, frozenset({"spent_on"})) is True
