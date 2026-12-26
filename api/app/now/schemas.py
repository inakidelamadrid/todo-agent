"""Request schemas for the "What now?" engine."""

from typing import Literal

from app.tasks.schemas import Energy, TaskContext, _CamelModel


class NowRequest(_CamelModel):
    energy: Energy | None = None
    available_minutes: Literal[5, 15, 30, 60] | None = None
    context: TaskContext | None = None
