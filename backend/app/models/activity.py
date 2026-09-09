"""
Activity and hydration models.

Tables:
  water_log     — individual hydration events (many per day)
  activity_log  — daily step count / active minutes (one per day)
"""
import datetime

from sqlalchemy import CheckConstraint, DateTime, Index, Integer, SmallInteger, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class WaterLog(Base):
    """
    Each log event is one row — a glass, a bottle, etc.
    Daily total is derived: SUM(amount_ml) WHERE date = $date.
    """

    __tablename__ = "water_log"

    __table_args__ = (
        CheckConstraint("amount_ml > 0", name="ck_water_log_positive"),
        Index("ix_water_log_date", "date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    date: Mapped[datetime.date] = mapped_column(DateTime(timezone=False), nullable=False)
    amount_ml: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    logged_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    def __repr__(self) -> str:
        return f"<WaterLog date={self.date} amount={self.amount_ml}ml>"


class ActivityLog(Base):
    """
    Daily step count and active minutes — one row per day.
    UNIQUE on date enforces this.  Use upsert pattern in API.
    """

    __tablename__ = "activity_log"

    __table_args__ = (
        UniqueConstraint("date", name="uq_activity_log_date"),
        Index("ix_activity_log_date", "date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    date: Mapped[datetime.date] = mapped_column(DateTime(timezone=False), nullable=False)
    steps: Mapped[int | None] = mapped_column(Integer, nullable=True)
    active_minutes: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    # Data source for future integrations (e.g. healthkit, garmin).
    source: Mapped[str | None] = mapped_column(String(50), nullable=True)
    logged_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    def __repr__(self) -> str:
        return f"<ActivityLog date={self.date} steps={self.steps}>"
