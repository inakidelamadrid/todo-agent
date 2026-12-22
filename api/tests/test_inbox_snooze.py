"""Tests for BE-099: snooze an inbox item."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from app.inbox.snooze import SnoozeOption, snooze_until

APP_TZ = ZoneInfo("America/Mexico_City")


def test_tomorrow_is_8am_mexico_city():
    now = datetime(2026, 11, 22, 20, 0, tzinfo=UTC)
    until = snooze_until(SnoozeOption.TOMORROW, now, APP_TZ)
    assert until.astimezone(APP_TZ).hour == 8
    assert until.astimezone(APP_TZ).date() == date(2026, 11, 23)


def test_next_week_from_monday_is_next_monday():
    monday = datetime(2026, 11, 23, 10, 0, tzinfo=UTC)
    until = snooze_until(SnoozeOption.NEXT_WEEK, monday, APP_TZ)
    assert until.astimezone(APP_TZ).weekday() == 0  # Monday
    assert until.astimezone(APP_TZ).hour == 8


def test_later_today_adds_three_hours():
    now = datetime(2026, 11, 22, 20, 0, tzinfo=UTC)
    until = snooze_until(SnoozeOption.LATER_TODAY, now, APP_TZ)
    assert until == now + timedelta(hours=3)


def test_date_option_requires_future_date():
    now = datetime(2026, 11, 22, 20, 0, tzinfo=UTC)
    with pytest.raises(ValueError):
        snooze_until(SnoozeOption.DATE, now, APP_TZ, on=date(2026, 11, 22))


def test_date_option_returns_8am_on_chosen_date():
    now = datetime(2026, 11, 22, 20, 0, tzinfo=UTC)
    until = snooze_until(SnoozeOption.DATE, now, APP_TZ, on=date(2026, 12, 1))
    assert until.astimezone(APP_TZ).date() == date(2026, 12, 1)
    assert until.astimezone(APP_TZ).hour == 8
