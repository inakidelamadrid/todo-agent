"""Pure scoring and ranking for "What now?". No clock, randomness or I/O."""

import sys
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import asdict, dataclass
from datetime import UTC, date, datetime
from types import MappingProxyType
from uuid import UUID

from app.now.domain import TaskSnapshot
from app.now.schemas import NowRequest
from app.tasks.domain import SIZE_MINUTES
from app.tasks.schemas import Energy, TaskContext, TaskSize, TaskStatus

WEIGHTS: Mapping[str, float] = MappingProxyType(
    {"urgency": 3.0, "fit": 2.0, "age": 1.0, "momentum": 1.5, "skip_penalty": -2.0}
)
_ENERGY_ORDER = (Energy.LOW, Energy.MEDIUM, Energy.HIGH)


@dataclass(frozen=True)
class Factors:
    urgency: float
    fit: float
    age: float
    momentum: float
    skip_penalty: float


@dataclass(frozen=True)
class Scored:
    task: TaskSnapshot
    factors: Factors
    total: float


def _urgency(due_date: date | None, today: date) -> float:
    if due_date is None:
        return 0.0
    days = (due_date - today).days
    if days < 0:
        return 1.0
    if days == 0:
        return 0.9
    if days == 1:
        return 0.8
    if days <= 7:
        return 0.7 - (days - 2) * (0.4 / 5)
    return 0.0


def _energy_fit(task_energy: Energy, requested: Energy | None) -> float:
    if requested is None:
        return 0.7
    above = _ENERGY_ORDER.index(task_energy) - _ENERGY_ORDER.index(requested)
    if above <= 0:
        return 1.0
    return 0.4 if above == 1 else 0.0


def _size_fit(size: TaskSize, available: int | None) -> float:
    if available is None:
        return 0.7
    minutes = SIZE_MINUTES[size]
    if minutes is None:
        return 0.0
    ratio = minutes / available
    return min(ratio, 1 / ratio)  # Symmetric distance from a perfect fit of 1.


def _fit(task: TaskSnapshot, req: NowRequest) -> float:
    energy = _energy_fit(task.energy, req.energy)
    size = _size_fit(task.size, req.available_minutes)
    return (energy + size) / 2


def _age(created_at: datetime, today: date) -> float:
    days = (today - created_at.date()).days
    return min(1.0, max(0.0, days / 14))


def without_recent_skips(
    tasks: Sequence[TaskSnapshot], recent_skips: frozenset[UUID]
) -> tuple[TaskSnapshot, ...]:
    """Leave recently skipped tasks out, unless that would leave nothing."""
    fresh = tuple(task for task in tasks if task.id not in recent_skips)
    return fresh or tuple(tasks)


def score(
    task: TaskSnapshot,
    req: NowRequest,
    today: date,
    *,
    recent_skips: frozenset[UUID],
    started_parents: frozenset[UUID],
) -> Scored:
    factors = Factors(
        urgency=_urgency(task.due_date, today),
        fit=_fit(task, req),
        age=_age(task.created_at, today),
        momentum=float(
            task.parent_id is not None and task.parent_id in started_parents
        ),
        skip_penalty=float(task.id in recent_skips),
    )
    total = sum(WEIGHTS[name] * value for name, value in asdict(factors).items())
    return Scored(task=task, factors=factors, total=total)


def rank(scored: Iterable[Scored]) -> tuple[Scored, ...]:
    return tuple(
        sorted(
            scored,
            key=lambda item: (
                -item.total,
                item.task.due_date is None,
                item.task.due_date or date.min,
                item.task.created_at,
                item.task.id,
            ),
        )
    )


def pick(ranked: Sequence[Scored]) -> tuple[Scored, tuple[Scored, ...]] | None:
    if not ranked:
        return None
    return ranked[0], tuple(ranked[1:3])


def _demo_task(
    number: int, title: str, size: TaskSize, energy: Energy, due_date: date | None
) -> TaskSnapshot:
    return TaskSnapshot(
        id=UUID(int=number),
        title=title,
        first_step="Start small",
        size=size,
        energy=energy,
        context=TaskContext.ANYWHERE,
        status=TaskStatus.ACTIVE,
        snoozed_until=None,
        do_date=None,
        due_date=due_date,
        parent_id=None,
        created_at=datetime(2026, 12, 19, tzinfo=UTC),
        has_open_children=False,
    )


def _demo() -> None:
    from app.now.why import why_line

    today = date(2026, 12, 26)
    req = NowRequest(energy=Energy.LOW, available_minutes=15)
    tasks = (
        _demo_task(1, "Due tomorrow S low", TaskSize.S, Energy.LOW, date(2026, 12, 27)),
        _demo_task(2, "No date M high", TaskSize.M, Energy.HIGH, None),
        _demo_task(3, "Past date XS low", TaskSize.XS, Energy.LOW, date(2026, 12, 25)),
    )
    scored = rank(
        score(task, req, today, recent_skips=frozenset(), started_parents=frozenset())
        for task in tasks
    )
    print("task | urgency | fit | age | momentum | skip | total")
    for item in scored:
        f = item.factors
        print(
            f"{item.task.title} | {f.urgency:.2f} | {f.fit:.2f} | {f.age:.2f} "
            f"| {f.momentum:.2f} | {f.skip_penalty:.2f} | {item.total:.2f}"
        )
        print(why_line(item, req, today))


if __name__ == "__main__" and "--demo" in sys.argv:
    _demo()
