from datetime import UTC, date, datetime, timedelta
from uuid import UUID

import pytest

from app.now.domain import TaskSnapshot, fits_context, fits_time, is_candidate
from app.now.schemas import NowRequest
from app.tasks.schemas import Energy, TaskContext, TaskSize, TaskStatus

TODAY = date(2026, 12, 26)


def make_task(**changes) -> TaskSnapshot:
    values = {
        "id": UUID(int=1),
        "title": "Write spec",
        "first_step": "Open editor",
        "size": TaskSize.S,
        "energy": Energy.MEDIUM,
        "context": TaskContext.COMPUTER,
        "status": TaskStatus.ACTIVE,
        "snoozed_until": None,
        "do_date": None,
        "due_date": None,
        "parent_id": None,
        "created_at": datetime(2026, 12, 1, tzinfo=UTC),
        "has_open_children": False,
    }
    return TaskSnapshot(**(values | changes))


def test_l_task_does_not_fit_15_minutes():
    assert not fits_time(TaskSize.L, 15)


def test_l_task_fits_60_plus():
    assert fits_time(TaskSize.L, 60)


@pytest.mark.parametrize("minutes", [None, 5, 15, 30, 60])
def test_xl_never_fits(minutes):
    assert not fits_time(TaskSize.XL, minutes)


def test_skipped_time_means_no_filter():
    assert fits_time(TaskSize.XS, None)


def test_anywhere_matches_any_context():
    assert fits_context(TaskContext.ANYWHERE, TaskContext.HOME)
    assert fits_context(TaskContext.HOME, TaskContext.ANYWHERE)


def test_future_do_date_excluded():
    task = make_task(do_date=TODAY + timedelta(days=1))
    assert not is_candidate(task, NowRequest(), TODAY)


def test_parent_with_open_children_excluded():
    assert not is_candidate(make_task(has_open_children=True), NowRequest(), TODAY)


def test_snoozed_until_tomorrow_excluded():
    task = make_task(status=TaskStatus.SNOOZED, snoozed_until=TODAY + timedelta(days=1))
    assert not is_candidate(task, NowRequest(), TODAY)
