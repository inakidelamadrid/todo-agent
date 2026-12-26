"""SQLAlchemy ORM table for recorded "What now?" suggestions."""

import uuid
from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.now.schemas import SuggestionAction
from app.tasks.schemas import Energy, TaskContext


class Suggestion(Base):
    __tablename__ = "suggestions"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    task_id: Mapped[UUID] = mapped_column(
        ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False
    )
    requested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    energy: Mapped[str | None] = mapped_column(String(10))
    context: Mapped[str | None] = mapped_column(String(10))
    available_minutes: Mapped[int | None]
    score_factors: Mapped[dict[str, float]] = mapped_column(JSONB)
    action: Mapped[str | None] = mapped_column(String(10))
    acted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        CheckConstraint(
            "energy IS NULL OR energy IN " + str(tuple(e.value for e in Energy)),
            name="ck_suggestions_energy",
        ),
        CheckConstraint(
            "context IS NULL OR context IN " + str(tuple(c.value for c in TaskContext)),
            name="ck_suggestions_context",
        ),
        CheckConstraint(
            "available_minutes IS NULL OR available_minutes IN (5, 15, 30, 60)",
            name="ck_suggestions_available_minutes",
        ),
        CheckConstraint(
            "action IS NULL OR action IN "
            + str(tuple(a.value for a in SuggestionAction)),
            name="ck_suggestions_action",
        ),
        Index("ix_suggestions_requested_at", "requested_at"),
    )
