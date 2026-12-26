"""Request schemas for the "What now?" engine."""

from enum import StrEnum
from typing import Literal

from app.tasks.schemas import Energy, TaskContext, _CamelModel


class SuggestionAction(StrEnum):
    STARTED = "started"
    REROLLED = "rerolled"
    NOT_TODAY = "not-today"


class NowRequest(_CamelModel):
    energy: Energy | None = None
    available_minutes: Literal[5, 15, 30, 60] | None = None
    context: TaskContext | None = None


class ActionIn(_CamelModel):
    action: SuggestionAction
