"""SQLAlchemy ORM table for expenses.

CHECK constraints mirror the API validation rules (BE-135) so the database
enforces the same contract outside the app. The unique links enforce at
most one expense per inbox item and per bill payment, even when two
requests arrive together.
"""

import uuid
from datetime import date, datetime
from uuid import UUID

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.bills.schemas import MAX_CENTS, Currency, PaymentType
from app.db import Base
from app.expenses.schemas import ExpenseCategory


class Expense(Base):
    """Money spent, linked to at most one inbox item and one bill payment."""

    __tablename__ = "expenses"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    description: Mapped[str] = mapped_column(String(120))
    amount_cents: Mapped[int]
    currency: Mapped[str] = mapped_column(String(3))
    category: Mapped[str] = mapped_column(String(20))
    payment_type: Mapped[str | None] = mapped_column(String(10), nullable=True)
    spent_on: Mapped[date]
    note: Mapped[str] = mapped_column(String(200), default="")
    inbox_item_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("inbox_items.id", name="fk_expenses_inbox_item", ondelete="SET NULL"),
        nullable=True,
    )
    bill_id: Mapped[UUID | None] = mapped_column(nullable=True)
    bill_period: Mapped[str | None] = mapped_column(String(7), nullable=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())

    __table_args__ = (
        CheckConstraint(
            "char_length(description) BETWEEN 1 AND 120", name="ck_expenses_description_len"
        ),
        CheckConstraint("char_length(note) <= 200", name="ck_expenses_note_len"),
        CheckConstraint(
            f"amount_cents BETWEEN 1 AND {MAX_CENTS}", name="ck_expenses_amount_cents"
        ),
        CheckConstraint(f"currency IN {tuple(e.value for e in Currency)}", name="ck_expenses_currency"),
        CheckConstraint(
            f"category IN {tuple(e.value for e in ExpenseCategory)}", name="ck_expenses_category"
        ),
        CheckConstraint(
            f"payment_type IS NULL OR payment_type IN {tuple(e.value for e in PaymentType)}",
            name="ck_expenses_payment_type",
        ),
        CheckConstraint("(bill_id IS NULL) = (bill_period IS NULL)", name="ck_expenses_bill_link"),
        UniqueConstraint("inbox_item_id", name="uq_expenses_inbox_item"),
        UniqueConstraint("bill_id", "bill_period", name="uq_expenses_bill_payment"),
        ForeignKeyConstraint(
            ["bill_id", "bill_period"],
            ["payments.bill_id", "payments.period"],
            ondelete="SET NULL",
            name="fk_expenses_bill_payment",
        ),
        Index("ix_expenses_spent_on", "spent_on"),
        Index("ix_expenses_category_spent_on", "category", "spent_on"),
    )
