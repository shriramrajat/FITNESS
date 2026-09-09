"""
Recovery model.

Table:
  recovery_log  — one row per day (UNIQUE on date)

Also serves as the daily notes anchor (absorbs the removed daily_log.notes use case).
"""
import datetime

from sqlalchemy import CheckConstraint, DateTime, Index, Integer, SmallInteger, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class RecoveryLog(Base):
    """
    Daily subjective recovery check-in.

    One row per calendar date (enforced by UNIQUE constraint).
    Upsert pattern: INSERT ... ON CONFLICT (date) DO UPDATE.

    Also stores daily free-text notes — this absorbed the role of the
    removed daily_log table.
    """

    __tablename__ = "recovery_log"

    __table_args__ = (
        UniqueConstraint("date", name="uq_recovery_log_date"),
        CheckConstraint("sleep_quality IS NULL OR sleep_quality BETWEEN 1 AND 5", name="ck_sleep_quality"),
        CheckConstraint("energy_score IS NULL OR energy_score BETWEEN 1 AND 10", name="ck_energy_score"),
        CheckConstraint("soreness_score IS NULL OR soreness_score BETWEEN 1 AND 10", name="ck_soreness_score"),
        CheckConstraint("stress_score IS NULL OR stress_score BETWEEN 1 AND 10", name="ck_stress_score"),
        CheckConstraint("mood_score IS NULL OR mood_score BETWEEN 1 AND 10", name="ck_mood_score"),
        Index("ix_recovery_log_date", "date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    date: Mapped[datetime.date] = mapped_column(DateTime(timezone=False), nullable=False)
    sleep_duration_minutes: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    sleep_quality: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    energy_score: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    soreness_score: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    stress_score: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    mood_score: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    logged_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    def __repr__(self) -> str:
        return f"<RecoveryLog date={self.date} energy={self.energy_score}>"
