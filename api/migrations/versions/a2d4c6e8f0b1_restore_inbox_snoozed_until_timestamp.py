"""restore inbox snoozed_until timestamp

Revision ID: a2d4c6e8f0b1
Revises: 40bb439f8e73
Create Date: 2026-12-04 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a2d4c6e8f0b1"
down_revision: str | None = "40bb439f8e73"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_LOCAL_DATE_AT_8AM = "(snoozed_until + TIME '08:00') AT TIME ZONE 'America/Mexico_City'"
_LOCAL_DATE = "(snoozed_until AT TIME ZONE 'America/Mexico_City')::date"


def upgrade() -> None:
    op.alter_column(
        "inbox_items",
        "snoozed_until",
        existing_type=sa.Date(),
        type_=sa.DateTime(timezone=True),
        existing_nullable=True,
        postgresql_using=_LOCAL_DATE_AT_8AM,
    )


def downgrade() -> None:
    op.alter_column(
        "inbox_items",
        "snoozed_until",
        existing_type=sa.DateTime(timezone=True),
        type_=sa.Date(),
        existing_nullable=True,
        postgresql_using=_LOCAL_DATE,
    )
