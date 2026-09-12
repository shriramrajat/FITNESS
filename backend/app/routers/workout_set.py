"""
Workout Set router.
"""
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.workout import Exercise, WorkoutSession, WorkoutSet
from app.schemas.exercise import ExerciseResponse
from app.schemas.workout import WorkoutSetCreate, WorkoutSetResponse, WorkoutSetUpdate
from app.services.pr_service import rebuild_prs_for_exercise, validate_and_snapshot_set

router = APIRouter()


def _build_set_response(ws: WorkoutSet) -> WorkoutSetResponse:
    """
    Construct a WorkoutSetResponse DTO explicitly — no ORM attribute mutation.
    """
    ex_resp = None
    if ws.exercise:
        ex_resp = ExerciseResponse.from_orm_with_category(ws.exercise)

    return WorkoutSetResponse(
        id=ws.id,
        session_id=ws.session_id,
        exercise_id=ws.exercise_id,
        set_number=ws.set_number,
        weight_kg=ws.weight_kg,
        bodyweight_kg=ws.bodyweight_kg,
        reps=ws.reps,
        duration_seconds=ws.duration_seconds,
        rpe=ws.rpe,
        is_warmup=ws.is_warmup,
        notes=ws.notes,
        logged_at=ws.logged_at,
        exercise=ex_resp,
    )


# ── Workout Set (Nested under Session) ────────────────────────────────────────

@router.post(
    "/workout-sessions/{session_id}/sets",
    response_model=WorkoutSetResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_workout_set(
    session_id: int, payload: WorkoutSetCreate, db: Session = Depends(get_db)
):
    session = db.get(WorkoutSession, session_id)
    if not session:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout session not found")

    ex = db.get(Exercise, payload.exercise_id)
    if not ex or ex.is_archived:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercise not found or archived")

    set_data = payload.model_dump()
    # Pass session.date so bodyweight snapshot is historically scoped
    validate_and_snapshot_set(db, ex, session.date, set_data)

    ws = WorkoutSet(session_id=session_id, **set_data)
    db.add(ws)
    db.flush()  # assign ws.id without committing — keeps set + PR in one transaction

    rebuild_prs_for_exercise(db, ws.exercise_id)
    db.commit()  # single commit: set + PRs together

    # Re-fetch with joined exercise+category for response
    ws = db.execute(
        select(WorkoutSet)
        .where(WorkoutSet.id == ws.id)
        .options(joinedload(WorkoutSet.exercise).joinedload(Exercise.category))
    ).scalar_one()
    return _build_set_response(ws)


@router.get(
    "/workout-sessions/{session_id}/sets",
    response_model=List[WorkoutSetResponse],
)
def get_session_sets(session_id: int, db: Session = Depends(get_db)):
    session = db.get(WorkoutSession, session_id)
    if not session:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout session not found")

    stmt = (
        select(WorkoutSet)
        .where(WorkoutSet.session_id == session_id)
        .options(joinedload(WorkoutSet.exercise).joinedload(Exercise.category))
        .order_by(WorkoutSet.exercise_id, WorkoutSet.set_number)
    )
    sets = db.execute(stmt).scalars().all()
    return [_build_set_response(ws) for ws in sets]


# ── Workout Set (Direct Access) ───────────────────────────────────────────────

@router.get("/workout-sets/{set_id}", response_model=WorkoutSetResponse)
def get_workout_set(set_id: int, db: Session = Depends(get_db)):
    ws = db.execute(
        select(WorkoutSet)
        .where(WorkoutSet.id == set_id)
        .options(joinedload(WorkoutSet.exercise).joinedload(Exercise.category))
    ).scalar_one_or_none()
    if not ws:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout set not found")
    return _build_set_response(ws)


@router.put("/workout-sets/{set_id}", response_model=WorkoutSetResponse)
def update_workout_set(set_id: int, payload: WorkoutSetUpdate, db: Session = Depends(get_db)):
    ws = db.execute(
        select(WorkoutSet)
        .where(WorkoutSet.id == set_id)
        .options(joinedload(WorkoutSet.exercise).joinedload(Exercise.category))
    ).scalar_one_or_none()
    if not ws:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout set not found")

    ex = ws.exercise

    set_data = payload.model_dump(exclude_unset=True)

    # Reconstruct full post-update state for validation
    full_state = {
        "weight_kg": ws.weight_kg,
        "reps": ws.reps,
        "duration_seconds": ws.duration_seconds,
    }
    full_state.update(set_data)

    # Validate — weight_kg=0 already rejected by Pydantic (gt=0), but
    # also guard against explicit None on weighted (which Pydantic allows via Optional)
    ex_type = ex.exercise_type
    if full_state.get("weight_kg") is not None and full_state["weight_kg"] <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "weight_kg must be > 0")
    if ex_type == "weighted" and full_state.get("weight_kg") is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "weight_kg required for weighted exercises")
    if ex_type in ["weighted", "bodyweight", "bodyweight_weighted"]:
        if not full_state.get("reps") or full_state["reps"] <= 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "reps must be > 0")
    if ex_type in ["timed", "cardio"]:
        if not full_state.get("duration_seconds") or full_state["duration_seconds"] <= 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "duration_seconds must be > 0")

    # Historical bodyweight snapshot is NEVER overwritten on update
    set_data.pop("bodyweight_kg", None)

    for key, value in set_data.items():
        setattr(ws, key, value)

    # Rebuild PRs in the same transaction before committing
    rebuild_prs_for_exercise(db, ws.exercise_id)
    db.commit()  # single commit: mutation + PRs

    ws = db.execute(
        select(WorkoutSet)
        .where(WorkoutSet.id == ws.id)
        .options(joinedload(WorkoutSet.exercise).joinedload(Exercise.category))
    ).scalar_one()
    return _build_set_response(ws)


@router.delete("/workout-sets/{set_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout_set(set_id: int, db: Session = Depends(get_db)):
    ws = db.get(WorkoutSet, set_id)
    if not ws:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout set not found")

    ex_id = ws.exercise_id
    session_id = ws.session_id
    db.delete(ws)
    db.flush()  # delete first

    # Renumber remaining sets for this exercise in this session to remain sequential (1, 2, ..., N)
    remaining_sets = db.execute(
        select(WorkoutSet)
        .where(WorkoutSet.session_id == session_id, WorkoutSet.exercise_id == ex_id)
        .order_by(WorkoutSet.set_number.asc(), WorkoutSet.id.asc())
    ).scalars().all()

    for idx, s in enumerate(remaining_sets, start=1):
        s.set_number = idx

    rebuild_prs_for_exercise(db, ex_id)
    db.commit()  # single commit: deletion + renumbering + PR rebuild

