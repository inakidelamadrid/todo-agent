from datetime import UTC, date, datetime, timedelta
from uuid import UUID

import pytest

from app.now.domain import TaskSnapshot
from app.now.schemas import NowRequest
from app.now.scoring import Factors, Scored, pick, rank, score
from app.tasks.schemas import Energy, TaskContext, TaskSize, TaskStatus

TODAY = date(2026, 12, 26)
LOW_15 = NowRequest(energy=Energy.LOW, available_minutes=15)


def make_task(number: int = 1, **changes) -> TaskSnapshot:
    values = {
        "id": UUID(int=number),
        "title": f"Task {number}",
        "first_step": "Start",
        "size": TaskSize.S,
        "energy": Energy.LOW,
        "context": TaskContext.ANYWHERE,
        "status": TaskStatus.ACTIVE,
        "snoozed_until": None,
        "do_date": None,
        "due_date": None,
        "parent_id": None,
        "created_at": datetime(2026, 12, 12, tzinfo=UTC),
        "has_open_children": False,
    }
    return TaskSnapshot(**(values | changes))


def scored(
    task: TaskSnapshot,
    req: NowRequest = LOW_15,
    recent_skips: frozenset[UUID] = frozenset(),
    started_parents: frozenset[UUID] = frozenset(),
) -> Scored:
    return score(
        task, req, TODAY, recent_skips=recent_skips, started_parents=started_parents
    )


def tied(task: TaskSnapshot) -> Scored:
    return Scored(task, Factors(0, 0, 0, 0, 0), 0)


def test_due_tomorrow_beats_no_due_date():
    tomorrow = scored(make_task(1, due_date=TODAY + timedelta(days=1)))
    no_date = scored(make_task(2))
    assert rank([no_date, tomorrow])[0] == tomorrow


def test_low_energy_request_prefers_low_energy_task():
    low = scored(make_task(1, energy=Energy.LOW))
    high = scored(make_task(2, energy=Energy.HIGH))
    assert rank([high, low])[0] == low


def test_recent_skip_drops_rank():
    skipped = scored(make_task(1), recent_skips=frozenset({UUID(int=1)}))
    other = scored(make_task(2), recent_skips=frozenset({UUID(int=1)}))
    assert skipped.total < other.total
    assert rank([skipped, other])[0] == other


def test_momentum_lifts_sibling_steps():
    parent_id = UUID(int=99)
    sibling = scored(
        make_task(1, parent_id=parent_id), started_parents=frozenset({parent_id})
    )
    other = scored(make_task(2), started_parents=frozenset({parent_id}))
    assert sibling.factors.momentum == 1
    assert rank([other, sibling])[0] == sibling


def test_rank_is_deterministic_on_ties():
    due = TODAY + timedelta(days=1)
    older = datetime(2026, 1, 1, tzinfo=UTC)
    newer = datetime(2026, 2, 1, tzinfo=UTC)
    tasks = [
        make_task(3),
        make_task(4, due_date=due, created_at=newer),
        make_task(1, due_date=due, created_at=newer),
        make_task(2, due_date=due, created_at=older),
    ]
    expected = [2, 1, 4, 3]
    assert [item.task.id.int for item in rank(map(tied, tasks))] == expected
    assert [item.task.id.int for item in rank(map(tied, reversed(tasks)))] == expected


def test_pick_returns_at_most_two_alternates():
    ranked = rank(tied(make_task(number)) for number in (4, 1, 3, 2))
    choice, alternates = pick(ranked)
    assert choice.task.id == UUID(int=1)
    assert [item.task.id.int for item in alternates] == [2, 3]


def test_pick_empty_returns_none():
    assert pick([]) is None


@pytest.mark.parametrize(
    ("days", "expected"),
    [(-1, 1), (0, 0.9), (1, 0.8), (2, 0.7), (7, 0.3), (8, 0)],
)
def test_urgency_boundaries(days, expected):
    task = make_task(due_date=TODAY + timedelta(days=days))
    assert scored(task).factors.urgency == pytest.approx(expected)
