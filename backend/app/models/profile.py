"""
Profile model.

Single-row table. CHECK (id = 1) enforces exactly one row.
current_weight is NOT stored here - derive it from the latest weight_entry.
"""
import datetime

from sqlalchemy import CheckConstraint, DateTime, Integer, Numeric, SmallInteger, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Profile(Base):
    __tablename__ = "profile"

    __table_args__ = (
        CheckConstraint("id = 1", name="ck_profile_single_row"),
        CheckConstraint("sex IN ('male', 'female', 'other')", name="ck_profile_sex"),
        CheckConstraint(
            "activity_level IN ('sedentary', 'lightly_active', 'moderately_active', 'very_active', 'extra_active')",
            name="ck_profile_activity_level",
        ),
        CheckConstraint(
            "primary_goal IN ('fat_loss', 'muscle_gain', 'body_recomposition', 'maintenance')",
            name="ck_profile_primary_goal",
        ),
        CheckConstraint("training_days_per_week BETWEEN 1 AND 7", name="ck_profile_training_days"),
        CheckConstraint(
            "workout_preference IN ('bodyweight', 'weights', 'mixed')",
            name="ck_profile_workout_preference",
        ),
        CheckConstraint("display_unit IN ('metric', 'imperial')", name="ck_profile_display_unit"),
    )

    # id is always 1 - enforced by CHECK constraint above.
    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    # Store as DATE only - time portion is irrelevant for date of birth.
    date_of_birth: Mapped[datetime.date] = mapped_column(DateTime(timezone=False), nullable=False)
    sex: Mapped[str] = mapped_column(String(10), nullable=False)
    height_cm: Mapped[float] = mapped_column(Numeric(5, 1), nullable=False)

    # Goal configuration - NOT current state. Current weight comes from weight_entry.
    target_weight_kg: Mapped[float] = mapped_column(Numeric(5, 2), nullable=False)
    activity_level: Mapped[str] = mapped_column(String(20), nullable=False)
    primary_goal: Mapped[str] = mapped_column(String(30), nullable=False)
    training_days_per_week: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    workout_preference: Mapped[str] = mapped_column(String(20), nullable=False)

    # Daily targets.
    daily_calorie_target: Mapped[int] = mapped_column(Integer, nullable=False)
    daily_protein_target_g: Mapped[int] = mapped_column(Integer, nullable=False)
    daily_water_target_ml: Mapped[int] = mapped_column(Integer, nullable=False)

    # Display preference - UI-only, does not affect stored units.
    display_unit: Mapped[str] = mapped_column(
        String(10), nullable=False, server_default=text("'metric'")
    )

    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    def __repr__(self) -> str:
        return f"<Profile name={self.name!r}>"
