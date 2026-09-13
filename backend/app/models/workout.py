"""
Workout models.

Tables:
  exercise_category
  exercise
  workout_plan
  workout_plan_exercise
  workout_session
  workout_set
  personal_record
"""
import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ExerciseCategory(Base):
    __tablename__ = "exercise_category"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(50), nullable=False, unique=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    exercises: Mapped[list["Exercise"]] = relationship(
        "Exercise", back_populates="category"
    )

    def __repr__(self) -> str:
        return f"<ExerciseCategory name={self.name!r}>"


class Exercise(Base):
    __tablename__ = "exercise"

    __table_args__ = (
        CheckConstraint(
            "exercise_type IN ('weighted', 'bodyweight', 'bodyweight_weighted', 'timed', 'cardio')",
            name="ck_exercise_type",
        ),
        Index("ix_exercise_name", "name"),
        Index("ix_exercise_category_id", "category_id"),
        Index("ix_exercise_is_archived", "is_archived"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    # RESTRICT: don't silently lose exercises if a category is deleted.
    category_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("exercise_category.id", ondelete="RESTRICT"),
        nullable=True,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    # Discriminator: drives PR logic and set column semantics.
    exercise_type: Mapped[str] = mapped_column(String(20), nullable=False)
    # Informational only - PRs are tracked per exercise_id regardless.
    is_unilateral: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    default_rest_seconds: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    category: Mapped["ExerciseCategory | None"] = relationship(
        "ExerciseCategory", back_populates="exercises"
    )
    plan_exercises: Mapped[list["WorkoutPlanExercise"]] = relationship(
        "WorkoutPlanExercise", back_populates="exercise"
    )
    sets: Mapped[list["WorkoutSet"]] = relationship(
        "WorkoutSet", back_populates="exercise"
    )
    personal_records: Mapped[list["PersonalRecord"]] = relationship(
        "PersonalRecord", back_populates="exercise", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Exercise name={self.name!r} type={self.exercise_type!r}>"



class WorkoutTemplate(Base):
    __tablename__ = "workout_template"

    __table_args__ = (
        CheckConstraint(
            "template_type IN ('warmup', 'cooldown')",
            name="ck_template_type",
        ),
        Index("ix_workout_template_type", "template_type"),
        Index("ix_workout_template_is_active", "is_active"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    template_type: Mapped[str] = mapped_column(String(20), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    items: Mapped[list["WorkoutTemplateItem"]] = relationship(
        "WorkoutTemplateItem", back_populates="template", cascade="all, delete-orphan", order_by="WorkoutTemplateItem.position"
    )

    def __repr__(self) -> str:
        return f"<WorkoutTemplate name={self.name!r} type={self.template_type!r}>"


class WorkoutTemplateItem(Base):
    __tablename__ = "workout_template_item"

    __table_args__ = (
        UniqueConstraint("template_id", "position", name="uq_template_item_position"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    template_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("workout_template.id", ondelete="CASCADE"), nullable=False
    )
    exercise_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("exercise.id", ondelete="RESTRICT"), nullable=False
    )
    position: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    sets: Mapped[int | None] = mapped_column(SmallInteger, nullable=True, default=1)
    reps: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    instruction: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    template: Mapped["WorkoutTemplate"] = relationship("WorkoutTemplate", back_populates="items")
    exercise: Mapped["Exercise"] = relationship("Exercise")

    def __repr__(self) -> str:
        return f"<WorkoutTemplateItem template={self.template_id} pos={self.position}>"


class WorkoutPlan(Base):
    __tablename__ = "workout_plan"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    warmup_template_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("workout_template.id", ondelete="SET NULL"), nullable=True
    )
    cooldown_template_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("workout_template.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    plan_exercises: Mapped[list["WorkoutPlanExercise"]] = relationship(
        "WorkoutPlanExercise", back_populates="plan", cascade="all, delete-orphan"
    )
    sessions: Mapped[list["WorkoutSession"]] = relationship(
        "WorkoutSession", back_populates="plan"
    )
    warmup_template: Mapped["WorkoutTemplate | None"] = relationship(
        "WorkoutTemplate", foreign_keys=[warmup_template_id]
    )
    cooldown_template: Mapped["WorkoutTemplate | None"] = relationship(
        "WorkoutTemplate", foreign_keys=[cooldown_template_id]
    )

    def __repr__(self) -> str:
        return f"<WorkoutPlan name={self.name!r}>"


class WorkoutPlanExercise(Base):
    __tablename__ = "workout_plan_exercise"

    __table_args__ = (
        # UNIQUE(plan_id, position) — not UNIQUE(plan_id, exercise_id).
        # The same exercise can appear more than once in a plan (e.g. warm-up + working block).
        # position increments in multiples of 10 to allow future insertions.
        UniqueConstraint("plan_id", "position", name="uq_plan_exercise_position"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    plan_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("workout_plan.id", ondelete="CASCADE"), nullable=False
    )
    exercise_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("exercise.id", ondelete="RESTRICT"), nullable=False
    )
    position: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    target_sets: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    target_reps: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    target_weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    target_rest_seconds: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    plan: Mapped["WorkoutPlan"] = relationship("WorkoutPlan", back_populates="plan_exercises")
    exercise: Mapped["Exercise"] = relationship("Exercise", back_populates="plan_exercises")

    def __repr__(self) -> str:
        return f"<WorkoutPlanExercise plan={self.plan_id} pos={self.position}>"


class WorkoutSession(Base):
    __tablename__ = "workout_session"

    __table_args__ = (
        Index("ix_workout_session_date", "date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    # SET NULL on plan delete — historical sessions survive when a plan is retired.
    plan_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("workout_plan.id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    # Client-supplied local calendar date (DATE semantics, no timezone).
    date: Mapped[datetime.date] = mapped_column(Date, nullable=False)
    started_at: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # NULL while session is in-progress.
    ended_at: Mapped[datetime.datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    plan: Mapped["WorkoutPlan | None"] = relationship("WorkoutPlan", back_populates="sessions")
    sets: Mapped[list["WorkoutSet"]] = relationship(
        "WorkoutSet", back_populates="session", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<WorkoutSession id={self.id} date={self.date}>"


class WorkoutSet(Base):
    """
    Individual set log — append-only.
    Every set logged is one row.

    weight_kg semantics:
      NULL  = no added load (pure bodyweight or timed)
      > 0   = added weight in kg
      0.0   = FORBIDDEN — use NULL for bodyweight; enforce at API layer.

    bodyweight_kg:
      Snapshot of the user's bodyweight at log time.
      Required for bodyweight / bodyweight_weighted exercises.
      API auto-populates from latest weight_entry.
    """

    __tablename__ = "workout_set"

    __table_args__ = (
        CheckConstraint(
            "rpe IS NULL OR (rpe >= 1.0 AND rpe <= 10.0)",
            name="ck_workout_set_rpe",
        ),
        CheckConstraint(
            "weight_kg IS NULL OR weight_kg > 0",
            name="ck_workout_set_weight_positive",
        ),
        # Primary access: all sets for a session, grouped by exercise.
        Index("ix_workout_set_session_exercise", "session_id", "exercise_id", "set_number"),
        # Progress graphs + PR rebuild: all sets for an exercise ordered by time.
        Index("ix_workout_set_exercise_logged", "exercise_id", "logged_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    # CASCADE: deleting a session removes all its sets.
    session_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("workout_session.id", ondelete="CASCADE"), nullable=False
    )
    # RESTRICT: do not allow deleting an exercise with historical set data.
    exercise_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("exercise.id", ondelete="RESTRICT"), nullable=False
    )
    set_number: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    bodyweight_kg: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), nullable=True)
    reps: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rpe: Mapped[Decimal | None] = mapped_column(Numeric(3, 1), nullable=True)
    # Warmup sets are excluded from ALL PR calculations.
    is_warmup: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    logged_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    session: Mapped["WorkoutSession"] = relationship("WorkoutSession", back_populates="sets")
    exercise: Mapped["Exercise"] = relationship("Exercise", back_populates="sets")

    def __repr__(self) -> str:
        return (
            f"<WorkoutSet session={self.session_id} ex={self.exercise_id} "
            f"#{self.set_number} w={self.weight_kg} r={self.reps}>"
        )


class PersonalRecord(Base):
    """
    Denormalized PR cache — one row per (exercise_id, pr_type).

    Rebuild command: scan workout_set WHERE NOT is_warmup, apply the
    PR applicability matrix from the schema docs.

    set_id is SET NULL when the source set is deleted — the PR value
    and achieved_on date are preserved as historical fact.
    """

    __tablename__ = "personal_record"

    __table_args__ = (
        CheckConstraint(
            "pr_type IN ('max_weight_kg', 'max_reps', 'max_volume_kg', 'max_duration_seconds')",
            name="ck_pr_type",
        ),
        UniqueConstraint("exercise_id", "pr_type", name="uq_personal_record"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    # CASCADE: exercise deleted → PR records go too.
    exercise_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("exercise.id", ondelete="CASCADE"), nullable=False
    )
    pr_type: Mapped[str] = mapped_column(String(25), nullable=False)
    # Canonical unit per pr_type:
    #   max_weight_kg        -> kg (NUMERIC)
    #   max_reps             -> count stored as NUMERIC for consistency
    #   max_volume_kg        -> kg (NUMERIC)
    #   max_duration_seconds -> seconds stored as NUMERIC for consistency
    value: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    # SET NULL: PR fact survives even if source set is later deleted.
    set_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("workout_set.id", ondelete="SET NULL"), nullable=True
    )
    achieved_on: Mapped[datetime.date] = mapped_column(DateTime(timezone=False), nullable=False)
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    exercise: Mapped["Exercise"] = relationship("Exercise", back_populates="personal_records")
    source_set: Mapped["WorkoutSet | None"] = relationship("WorkoutSet")

    def __repr__(self) -> str:
        return f"<PersonalRecord ex={self.exercise_id} type={self.pr_type!r} val={self.value}>"
