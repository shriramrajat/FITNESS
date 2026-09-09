"""
Service for Personal Record (PR) and Bodyweight Snapshot logic.
"""
import datetime
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.body import WeightEntry
from app.models.workout import Exercise, PersonalRecord, WorkoutSet


def get_bodyweight_for_date(db: Session, session_date: datetime.date) -> Optional[Decimal]:
    """
    Return the user's bodyweight as of the given workout date.

    Convention (matches WeightEntry docstring):
      - Latest date ON OR BEFORE session_date
      - Within that date, the EARLIEST logged_at (morning reading)

    This ensures historical workouts snapshot the weight that was
    current at the time of the workout, not the weight today.
    """
    weight_entry = db.execute(
        select(WeightEntry)
        .where(WeightEntry.date <= session_date)
        .order_by(WeightEntry.date.desc(), WeightEntry.logged_at.asc())
    ).scalars().first()
    return weight_entry.weight_kg if weight_entry else None


def validate_and_snapshot_set(
    db: Session, ex: Exercise, session_date: datetime.date, set_data: dict
) -> None:
    """
    Validate set_data based on exercise_type and apply bodyweight snapshot if needed.
    Mutates set_data in place.

    session_date is required so historical bodyweight lookup is scoped
    to the date of the workout, not today's date.
    """
    ex_type = ex.exercise_type

    # 1. Validate weight_kg
    # weight_kg=None  → no added load (valid for bodyweight/timed/cardio)
    # weight_kg=0     → always invalid
    # weight_kg>0     → valid added load
    if set_data.get("weight_kg") is not None:
        if set_data["weight_kg"] <= 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="weight_kg must be greater than 0. Use null to indicate no added load.",
            )

    # Weighted exercises require weight_kg
    if ex_type == "weighted":
        if set_data.get("weight_kg") is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="weight_kg is required for weighted exercises.",
            )

    # 2. Validate reps
    if ex_type in ["weighted", "bodyweight", "bodyweight_weighted"]:
        if not set_data.get("reps") or set_data["reps"] <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="reps must be provided and > 0 for this exercise type.",
            )

    # 3. Validate duration
    if ex_type in ["timed", "cardio"]:
        if not set_data.get("duration_seconds") or set_data["duration_seconds"] <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="duration_seconds must be provided and > 0 for timed/cardio exercises.",
            )

    # 4. Bodyweight snapshotting — scoped to session_date
    if ex_type in ["bodyweight", "bodyweight_weighted"]:
        bw = get_bodyweight_for_date(db, session_date)
        if bw is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"No bodyweight entry found on or before {session_date}. "
                    "Log a weight entry before recording bodyweight exercises for this date."
                ),
            )
        set_data["bodyweight_kg"] = bw
    else:
        # Do not store bodyweight snapshot for weighted, timed, cardio
        set_data["bodyweight_kg"] = None


def _compute_set_pr_values(
    ex_type: str,
    weight_kg: Optional[Decimal],
    bodyweight_kg: Optional[Decimal],
    reps: Optional[int],
    duration_seconds: Optional[int],
) -> dict[str, Decimal]:
    """
    Compute PR-relevant values for a single set.
    Returns a dict keyed by PR type with Decimal values (-1 means N/A).
    """
    NEG = Decimal("-1")
    vals = {
        "max_weight_kg": NEG,
        "max_reps": NEG,
        "max_volume_kg": NEG,
        "max_duration_seconds": NEG,
    }

    if ex_type == "weighted":
        w = weight_kg if weight_kg is not None else NEG
        vals["max_weight_kg"] = w
        if reps:
            vals["max_reps"] = Decimal(reps)
        if weight_kg and reps:
            vals["max_volume_kg"] = weight_kg * Decimal(reps)

    elif ex_type == "bodyweight":
        if reps:
            vals["max_reps"] = Decimal(reps)
        if bodyweight_kg and reps:
            vals["max_volume_kg"] = bodyweight_kg * Decimal(reps)

    elif ex_type == "bodyweight_weighted":
        bw = bodyweight_kg or Decimal("0")
        added = weight_kg or Decimal("0")
        eff = bw + added
        vals["max_weight_kg"] = eff
        if reps:
            vals["max_reps"] = Decimal(reps)
            vals["max_volume_kg"] = eff * Decimal(reps)

    elif ex_type in ["timed", "cardio"]:
        if duration_seconds:
            vals["max_duration_seconds"] = Decimal(duration_seconds)

    return vals


def rebuild_prs_for_exercise(db: Session, exercise_id: int) -> None:
    """
    Rebuild all personal records for a specific exercise from workout_set data.

    This is called inside the same db session/transaction as the set
    mutation — the caller is responsible for a single db.commit() after
    this returns, giving atomic set+PR updates.
    """
    ex = db.get(Exercise, exercise_id)
    if not ex:
        return

    # Delete existing PRs for this exercise (within the same transaction)
    db.execute(
        PersonalRecord.__table__.delete().where(PersonalRecord.exercise_id == exercise_id)
    )

    # Fetch all valid (non-warmup) sets for this exercise.
    # Deterministic tie-breaker: earliest logged_at wins when values are tied.
    sets = db.execute(
        select(WorkoutSet)
        .where(WorkoutSet.exercise_id == exercise_id, WorkoutSet.is_warmup == False)  # noqa: E712
        .order_by(WorkoutSet.logged_at.asc(), WorkoutSet.id.asc())
    ).scalars().all()

    if not sets:
        return

    pr_types = ["max_weight_kg", "max_reps", "max_volume_kg", "max_duration_seconds"]
    best_values: dict[str, Decimal] = {pt: Decimal("-1") for pt in pr_types}
    best_sets: dict[str, Optional[WorkoutSet]] = {pt: None for pt in pr_types}

    for ws in sets:
        vals = _compute_set_pr_values(
            ex.exercise_type, ws.weight_kg, ws.bodyweight_kg, ws.reps, ws.duration_seconds
        )
        for pt in pr_types:
            # Strict greater-than: earliest set wins on ties (order_by guarantees this)
            if vals[pt] > best_values[pt]:
                best_values[pt] = vals[pt]
                best_sets[pt] = ws

    # Insert new PR rows (same transaction, no intermediate commit)
    for pt in pr_types:
        ws = best_sets[pt]
        if ws is not None and best_values[pt] > Decimal("-1"):
            session_date = (
                ws.session.date
                if ws.session
                else ws.logged_at.date()
            )
            pr = PersonalRecord(
                exercise_id=exercise_id,
                pr_type=pt,
                value=best_values[pt],
                set_id=ws.id,
                achieved_on=session_date,
            )
            db.add(pr)
