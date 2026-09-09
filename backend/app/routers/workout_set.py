"""
Workout Set router.
"""
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.workout import Exercise, WorkoutSession, WorkoutSet
from app.schemas.workout import WorkoutSetCreate, WorkoutSetResponse, WorkoutSetUpdate
from app.services.pr_service import rebuild_prs_for_exercise, validate_and_snapshot_set

router = APIRouter()

# ── Workout Set (Nested under Session) ────────────────────────────────────────

@router.post("/workout-sessions/{session_id}/sets", response_model=WorkoutSetResponse, status_code=status.HTTP_201_CREATED)
def create_workout_set(session_id: int, payload: WorkoutSetCreate, db: Session = Depends(get_db)):
    session = db.get(WorkoutSession, session_id)
    if not session:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout session not found")
        
    ex = db.get(Exercise, payload.exercise_id)
    if not ex or ex.is_archived:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercise not found or archived")

    set_data = payload.model_dump()
    validate_and_snapshot_set(db, ex, set_data)
    
    ws = WorkoutSet(session_id=session_id, **set_data)
    db.add(ws)
    db.commit()
    db.refresh(ws)
    
    rebuild_prs_for_exercise(db, ws.exercise_id)
    db.commit()
    
    return db.execute(
        select(WorkoutSet).where(WorkoutSet.id == ws.id).options(joinedload(WorkoutSet.exercise))
    ).scalar_one()

@router.get("/workout-sessions/{session_id}/sets", response_model=List[WorkoutSetResponse])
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
    
    for s in sets:
        if s.exercise:
            s.exercise.category_name = s.exercise.category.name if s.exercise.category else None
            
    return sets


# ── Workout Set (Direct Access) ───────────────────────────────────────────────

@router.get("/workout-sets/{set_id}", response_model=WorkoutSetResponse)
def get_workout_set(set_id: int, db: Session = Depends(get_db)):
    ws = db.execute(
        select(WorkoutSet).where(WorkoutSet.id == set_id).options(joinedload(WorkoutSet.exercise))
    ).scalar_one_or_none()
    if not ws:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout set not found")
        
    if ws.exercise:
        ws.exercise.category_name = ws.exercise.category.name if ws.exercise.category else None
        
    return ws

@router.put("/workout-sets/{set_id}", response_model=WorkoutSetResponse)
def update_workout_set(set_id: int, payload: WorkoutSetUpdate, db: Session = Depends(get_db)):
    ws = db.get(WorkoutSet, set_id)
    if not ws:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout set not found")
        
    ex = db.get(Exercise, ws.exercise_id)
    
    set_data = payload.model_dump(exclude_unset=True)
    
    # Temporarily reconstruct full state to validate
    full_state = {
        "weight_kg": ws.weight_kg,
        "reps": ws.reps,
        "duration_seconds": ws.duration_seconds,
    }
    full_state.update(set_data)
    
    # We do NOT want to overwrite the historical bodyweight snapshot.
    # The prompt explicitly forbids historical bodyweight mutation on update.
    # But we still need to validate weight_kg, reps, duration_seconds.
    ex_type = ex.exercise_type
    if "weight_kg" in full_state and full_state["weight_kg"] is not None and full_state["weight_kg"] <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "weight_kg must be > 0")
    if ex_type == "weighted" and ("weight_kg" not in full_state or full_state["weight_kg"] is None):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "weight_kg required for weighted exercises")
    if ex_type in ["weighted", "bodyweight", "bodyweight_weighted"] and (full_state.get("reps") is None or full_state["reps"] <= 0):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "reps must be provided and > 0")
    if ex_type in ["timed", "cardio"] and (full_state.get("duration_seconds") is None or full_state["duration_seconds"] <= 0):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "duration_seconds must be provided and > 0")

    # Apply updates
    for key, value in set_data.items():
        setattr(ws, key, value)
        
    db.commit()
    db.refresh(ws)
    
    rebuild_prs_for_exercise(db, ws.exercise_id)
    db.commit()
    
    return db.execute(
        select(WorkoutSet).where(WorkoutSet.id == ws.id).options(joinedload(WorkoutSet.exercise).joinedload(Exercise.category))
    ).scalar_one()

@router.delete("/workout-sets/{set_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout_set(set_id: int, db: Session = Depends(get_db)):
    ws = db.get(WorkoutSet, set_id)
    if not ws:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout set not found")
        
    ex_id = ws.exercise_id
    db.delete(ws)
    db.commit()
    
    rebuild_prs_for_exercise(db, ex_id)
    db.commit()
