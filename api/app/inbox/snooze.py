"""Pure snooze-time rules for inbox items."""

from datetime import UTC, date, datetime, timedelta
from enum import StrEnum
from zoneinfo import ZoneInfo


class SnoozeOption(StrEnum):
    LATER_TODAY = "later-today"
    TOMORROW = "tomorrow"
    NEXT_WEEK = "next-week"
    DATE = "date"


def _next_monday_8am(local_now: datetime) -> datetime:
    """Next Monday at 08:00 local time (strictly after ``local_now``)."""
    days_until_monday = (7 - local_now.weekday()) % 7
    target_day = local_now.date() + timedelta(days=days_until_monday)
    candidate = datetime.combine(target_day, datetime.min.time()) + timedelta(hours=8)
    candidate = candidate.replace(tzinfo=local_now.tzinfo)
    if candidate <= local_now:
        candidate += timedelta(days=7)
    return candidate


def _at_8am_utc(target_date: date, tz: ZoneInfo) -> datetime:
    """Return 08:00 on ``target_date`` in ``tz`` as a UTC-aware datetime."""
    local = datetime.combine(target_date, datetime.min.time()) + timedelta(hours=8)
    local = local.replace(tzinfo=tz)
    return local.astimezone(UTC)


def snooze_until(
    option: SnoozeOption,
    now: datetime,
    tz: ZoneInfo,
    on: date | None = None,
) -> datetime:
    """Return the UTC-aware snooze deadline for an item.

    - ``later-today``: now + 3 hours.
    - ``tomorrow``: tomorrow at 08:00 in ``tz``.
    - ``next-week``: next Monday at 08:00 in ``tz``.
    - ``date``: ``on`` at 08:00 in ``tz``; must be after today.
    """
    local_now = now.astimezone(tz)

    match option:
        case SnoozeOption.LATER_TODAY:
            return now + timedelta(hours=3)
        case SnoozeOption.TOMORROW:
            target = local_now.date() + timedelta(days=1)
            return _at_8am_utc(target, tz)
        case SnoozeOption.NEXT_WEEK:
            return _at_8am_utc(_next_monday_8am(local_now).date(), tz)
        case SnoozeOption.DATE:
            if on is None:
                raise ValueError("date option requires an `on` date")
            if on <= local_now.date():
                raise ValueError("date must be after today")
            return _at_8am_utc(on, tz)
