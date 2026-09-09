"""
Body tracking models.

Tables:
  weight_entry      — append-only; source of truth for current + historical weight
  body_measurement  — optional circumference / tape measurements
"""
import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, Index, Integer, Numeric, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class WeightEntry(Base):
    """
    Append-only weight history.

    This is the SINGLE source of truth for both current and historical bodyweight.
    profile.current_weight_kg does NOT exist — always query here.

    Current weight convention:
      SELECT * FROM weight_entry ORDER BY date DESC, logged_at ASC LIMIT 1

    The "morning reading" is the earliest logged_at on a given date.
    Multiple entries per day are allowed (morning / evening / post-workout).
    """

    __tablename__ = "weight_entry"

    __table_args__ = (
        CheckConstraint("weight_kg > 0", name="ck_weight_entry_positive"),
        # Composite index: date DESC for recency, logged_at ASC for morning-first ordering.
        Index("ix_weight_entry_date_logged", "date", "logged_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    date: Mapped[datetime.date] = mapped_column(DateTime(timezone=False), nullable=False)
    weight_kg: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    logged_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<WeightEntry date={self.date} weight={self.weight_kg}kg>"


class BodyMeasurement(Base):
    """
    Circumference measurements — typically weekly or monthly.

    All measurements in cm.
    neck + waist support US Navy body fat % calculation (derived, never stored).
    """

    __tablename__ = "body_measurement"

    __table_args__ = (
        Index("ix_body_measurement_date", "date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    date: Mapped[datetime.date] = mapped_column(DateTime(timezone=False), nullable=False)
    waist_cm: Mapped[Decimal | None] = mapped_column(Numeric(5, 1), nullable=True)
    chest_cm: Mapped[Decimal | None] = mapped_column(Numeric(5, 1), nullable=True)
    hips_cm: Mapped[Decimal | None] = mapped_column(Numeric(5, 1), nullable=True)
    left_arm_cm: Mapped[Decimal | None] = mapped_column(Numeric(5, 1), nullable=True)
    right_arm_cm: Mapped[Decimal | None] = mapped_column(Numeric(5, 1), nullable=True)
    left_thigh_cm: Mapped[Decimal | None] = mapped_column(Numeric(5, 1), nullable=True)
    right_thigh_cm: Mapped[Decimal | None] = mapped_column(Numeric(5, 1), nullable=True)
    neck_cm: Mapped[Decimal | None] = mapped_column(Numeric(5, 1), nullable=True)
    logged_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<BodyMeasurement date={self.date} waist={self.waist_cm}cm>"
