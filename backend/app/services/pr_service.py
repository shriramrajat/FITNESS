"""
Service for Personal Record (PR) and Bodyweight Snapshot logic.
"""
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.body import WeightEntry
from app.models.workout import Exercise, PersonalRecord, WorkoutSet


def get_latest_bodyweight(db: Session) -> Optional[Decimal]:
    """Retrieve the user's most recent bodyweight snapshot."""
    weight_entry = db.execute(
        select(WeightEntry).order_by(WeightEntry.date.desc(), WeightEntry.logged_at.asc())
    ).scalars().first()
    return weight_entry.weight_kg if weight_entry else None


def validate_and_snapshot_set(db: Session, ex: Exercise, set_data: dict) -> None:
    """
    Validate set_data based on exercise_type and apply bodyweight snapshot if needed.
    Mutates set_data in place.
    """
    ex_type = ex.exercise_type

    # 1. Validate weight_kg
    # Must be > 0 if provided. Cannot be 0.
    if "weight_kg" in set_data and set_data["weight_kg"] is not None:
        if set_data["weight_kg"] <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="weight_kg must be greater than 0. Use bodyweight exercises for zero added weight.",
            )
    else:
        # If no weight provided, it must not be a purely weighted exercise
        if ex_type == "weighted":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="weight_kg is required for weighted exercises.",
            )

    # 2. Validate reps
    if ex_type in ["weighted", "bodyweight", "bodyweight_weighted"]:
        if "reps" not in set_data or set_data["reps"] is None or set_data["reps"] <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="reps must be provided and > 0 for this exercise type.",
            )

    # 3. Validate duration
    if ex_type in ["timed", "cardio"]:
        if "duration_seconds" not in set_data or set_data["duration_seconds"] is None or set_data["duration_seconds"] <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="duration_seconds must be provided and > 0 for timed/cardio exercises.",
            )

    # 4. Bodyweight Snapshotting
    if ex_type in ["bodyweight", "bodyweight_weighted"]:
        bw = get_latest_bodyweight(db)
        if bw is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A bodyweight entry (WeightEntry) is required before logging bodyweight exercises.",
            )
        set_data["bodyweight_kg"] = bw
    else:
        # Do not store bodyweight snapshot for weighted, timed, cardio
        set_data["bodyweight_kg"] = None


def rebuild_prs_for_exercise(db: Session, exercise_id: int) -> None:
    """
    Rebuilds all personal records for a specific exercise from scratch.
    """
    ex = db.get(Exercise, exercise_id)
    if not ex:
        return

    # Delete existing PRs for this exercise
    db.execute(
        PersonalRecord.__table__.delete().where(PersonalRecord.exercise_id == exercise_id)
    )

    # Fetch all valid (non-warmup) sets for this exercise
    # Deterministic tie-breaker: order by logged_at ASC, id ASC
    sets = db.execute(
        select(WorkoutSet)
        .where(WorkoutSet.exercise_id == exercise_id, WorkoutSet.is_warmup == False)
        .order_by(WorkoutSet.logged_at.asc(), WorkoutSet.id.asc())
    ).scalars().all()

    if not sets:
        return

    pr_types = ["max_weight_kg", "max_reps", "max_volume_kg", "max_duration_seconds"]
    best_values = {pt: Decimal("-1") for pt in pr_types}
    best_sets = {pt: None for pt in pr_types}

    for ws in sets:
        # Calculate values
        val_weight = Decimal("-1")
        val_reps = Decimal("-1")
        val_volume = Decimal("-1")
        val_duration = Decimal("-1")

        if ex.exercise_type == "weighted":
            val_weight = Decimal(str(ws.weight_kg)) if ws.weight_kg else Decimal("-1")
            val_reps = Decimal(str(ws.reps)) if ws.reps else Decimal("-1")
            if ws.weight_kg and ws.reps:
                val_volume = Decimal(str(ws.weight_kg)) * Decimal(str(ws.reps))
        
        elif ex.exercise_type == "bodyweight":
            val_reps = Decimal(str(ws.reps)) if ws.reps else Decimal("-1")
            if ws.bodyweight_kg and ws.reps:
                val_volume = Decimal(str(ws.bodyweight_kg)) * Decimal(str(ws.reps))
        
        elif ex.exercise_type == "bodyweight_weighted":
            bw = Decimal(str(ws.bodyweight_kg)) if ws.bodyweight_kg else Decimal("0")
            added = Decimal(str(ws.weight_kg)) if ws.weight_kg else Decimal("0")
            eff = bw + added
            val_weight = eff
            val_reps = Decimal(str(ws.reps)) if ws.reps else Decimal("-1")
            if ws.reps:
                val_volume = eff * Decimal(str(ws.reps))
        
        elif ex.exercise_type in ["timed", "cardio"]:
            val_duration = Decimal(str(ws.duration_seconds)) if ws.duration_seconds else Decimal("-1")

        # Update bests (strict greater-than ensures earliest set wins ties)
        if val_weight > best_values["max_weight_kg"]:
            best_values["max_weight_kg"] = val_weight
            best_sets["max_weight_kg"] = ws
            
        if val_reps > best_values["max_reps"]:
            best_values["max_reps"] = val_reps
            best_sets["max_reps"] = ws
            
        if val_volume > best_values["max_volume_kg"]:
            best_values["max_volume_kg"] = val_volume
            best_sets["max_volume_kg"] = ws
            
        if val_duration > best_values["max_duration_seconds"]:
            best_values["max_duration_seconds"] = val_duration
            best_sets["max_duration_seconds"] = ws

    # Save PRs
    for pt in pr_types:
        if best_values[pt] > Decimal("-1") and best_sets[pt]:
            pr = PersonalRecord(
                exercise_id=exercise_id,
                pr_type=pt,
                value=best_values[pt],
                set_id=best_sets[pt].id,
                achieved_on=best_sets[pt].session.date if best_sets[pt].session else best_sets[pt].logged_at.date()
            )
            db.add(pr)
