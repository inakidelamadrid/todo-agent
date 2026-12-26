"""Kind, deterministic explanation lines for "What now?" suggestions."""

from datetime import date

from app.now.domain import fits_time
from app.now.schemas import NowRequest
from app.now.scoring import Scored
from app.tasks.schemas import Energy

_WEEKDAYS = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)


def why_line(scored: Scored, req: NowRequest, today: date) -> str:
    task = scored.task
    phrases: list[str] = []
    due = task.due_date
    days = (due - today).days if due is not None else None
    if days is not None and days < 0:
        phrases.append("Past its date, a small step helps")
    elif days == 0:
        phrases.append("due today")
    elif days == 1:
        phrases.append("due tomorrow")
    elif days is not None and 2 <= days <= 7 and due is not None:
        phrases.append(f"due {_WEEKDAYS[due.weekday()]}")

    minutes = req.available_minutes
    if minutes is not None and fits_time(task.size, minutes):
        phrases.append(
            "fits your hour" if minutes == 60 else f"fits your {minutes} min"
        )
    if task.energy == Energy.LOW and req.energy == Energy.LOW:
        phrases.append("low energy is OK")
    if scored.factors.momentum:
        phrases.append("keeps a started task moving")
    if scored.factors.age >= 0.5:
        phrases.append("it's been waiting a while")
    if not phrases:
        return "A good next step."

    text = ", ".join(phrases[:3])
    return f"{text[:1].upper()}{text[1:]}."
