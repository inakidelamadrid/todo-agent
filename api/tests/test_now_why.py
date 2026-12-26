from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from app.now.domain import TaskSnapshot
from app.now.schemas import NowRequest
from app.now.scoring import Factors, Scored
from app.now.why import why_line
from app.tasks.schemas import Energy, TaskContext, TaskSize, TaskStatus

TODAY = date(2026, 12, 26)  # Saturday
NO_FACTORS = Factors(urgency=0, fit=0, age=0, momentum=0, skip_penalty=0)


def make_scored(factors: Factors = NO_FACTORS, **changes) -> Scored:
    values = {
        "id": UUID(int=1),
        "title": "Write spec",
        "first_step": "Start",
        "size": TaskSize.S,
        "energy": Energy.MEDIUM,
        "context": TaskContext.ANYWHERE,
        "status": TaskStatus.ACTIVE,
        "snoozed_until": None,
        "do_date": None,
        "due_date": None,
        "parent_id": None,
        "created_at": datetime(2026, 12, 1, tzinfo=UTC),
        "has_open_children": False,
    }
    return Scored(TaskSnapshot(**(values | changes)), factors, 0)


def test_due_tomorrow_and_fits_time():
    scored = make_scored(due_date=TODAY + timedelta(days=1), energy=Energy.LOW)
    req = NowRequest(energy=Energy.LOW, available_minutes=15)
    assert why_line(scored, req, TODAY) == (
        "Due tomorrow, fits your 15 min, low energy is OK."
    )


def test_past_date_wording_is_calm():
    scored = make_scored(due_date=TODAY - timedelta(days=1))
    assert why_line(scored, NowRequest(), TODAY) == "Past its date, a small step helps."


def test_at_most_three_phrases():
    factors = Factors(urgency=0.9, fit=1, age=1, momentum=1, skip_penalty=0)
    scored = make_scored(factors, due_date=TODAY, energy=Energy.LOW)
    req = NowRequest(energy=Energy.LOW, available_minutes=60)
    assert (
        why_line(scored, req, TODAY) == "Due today, fits your hour, low energy is OK."
    )


def test_fallback_phrase():
    assert why_line(make_scored(), NowRequest(), TODAY) == "A good next step."


def test_no_forbidden_words():
    active = Factors(urgency=0, fit=0, age=0.5, momentum=1, skip_penalty=0)
    cases = [
        (make_scored(due_date=TODAY - timedelta(days=1)), NowRequest()),
        (make_scored(due_date=TODAY), NowRequest()),
        (make_scored(due_date=TODAY + timedelta(days=1)), NowRequest()),
        (make_scored(due_date=TODAY + timedelta(days=3)), NowRequest()),
        (make_scored(), NowRequest(available_minutes=60)),
        (make_scored(energy=Energy.LOW), NowRequest(energy=Energy.LOW)),
        (make_scored(active), NowRequest()),
        (make_scored(), NowRequest()),
    ]
    for scored, req in cases:
        output = why_line(scored, req, TODAY).lower()
        assert not any(word in output for word in ("overdue", "late", "should", "!"))
