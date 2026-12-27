"""API schemas for focus sessions.

Frozen Pydantic models, snake_case internally, camelCase on the wire.
"""

from datetime import datetime
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import ConfigDict, Field

from app.tasks.schemas import _CamelModel

# The UI offers 10 / 25 / 45 minute sessions (decision 3); the API accepts
# 1-180 so "need more time" can add any amount.
PLANNED_MINUTES_MIN = 1
PLANNED_MINUTES_MAX = 180


class FocusOutcome(StrEnum):
    DONE = "done"
    MORE_TIME = "more-time"
    STUCK = "stuck"
    ABANDONED = "abandoned"


class FocusSessionCreate(_CamelModel):
    task_id: UUID
    planned_minutes: Annotated[
        int, Field(ge=PLANNED_MINUTES_MIN, le=PLANNED_MINUTES_MAX)
    ]


class FocusSessionEnd(_CamelModel):
    outcome: FocusOutcome


class FocusSessionOut(_CamelModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    task_id: UUID
    planned_minutes: int
    started_at: datetime
    ended_at: datetime | None
    outcome: FocusOutcome | None
