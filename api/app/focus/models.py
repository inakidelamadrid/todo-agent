"""SQLAlchemy ORM table for focus sessions.

CHECK constraints mirror the API validation rules so the database enforces
the same contract even outside the app.
"""

import uuid
from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.focus.schemas import (
    PLANNED_MINUTES_MAX,
    PLANNED_MINUTES_MIN,
    FocusOutcome,
)


class FocusSession(Base):
    __tablename__ = "focus_sessions"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    task_id: Mapped[UUID] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"))
    planned_minutes: Mapped[int]
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    outcome: Mapped[str | None] = mapped_column(String(10))

    __table_args__ = (
        CheckConstraint(
            f"planned_minutes BETWEEN {PLANNED_MINUTES_MIN} AND {PLANNED_MINUTES_MAX}",
            name="ck_focus_sessions_planned_minutes",
        ),
        CheckConstraint(
            f"outcome IS NULL OR outcome IN {tuple(e.value for e in FocusOutcome)}",
            name="ck_focus_sessions_outcome",
        ),
        CheckConstraint(
            "(outcome IS NULL) = (ended_at IS NULL)",
            name="ck_focus_sessions_outcome_ended_pair",
        ),
    )
