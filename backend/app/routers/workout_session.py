"""
Workout Session router.
"""
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.workout import WorkoutPlan, WorkoutSession
from app.schemas.workout import WorkoutSessionCreate, WorkoutSessionResponse, WorkoutSessionUpdate

router = APIRouter()

@router.post("", response_model=WorkoutSessionResponse, status_code=status.HTTP_201_CREATED)
def create_workout_session(payload: WorkoutSessionCreate, db: Session = Depends(get_db)):
    if payload.plan_id is not None:
        plan = db.get(WorkoutPlan, payload.plan_id)
        if not plan:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout plan not found")
            
    session = WorkoutSession(**payload.model_dump())
    db.add(session)
    db.commit()
    db.refresh(session)
    
    # Calculate duration
    dur = None
    if session.ended_at:
        dur = int((session.ended_at - session.started_at).total_seconds())
        
    resp = WorkoutSessionResponse.model_validate(session)
    resp.duration_seconds = dur
    return resp

@router.get("", response_model=List[WorkoutSessionResponse])
def get_workout_sessions(
    date_filter: Optional[date] = Query(None, description="Filter by local date"),
    db: Session = Depends(get_db)
):
    stmt = select(WorkoutSession).order_by(WorkoutSession.date.desc(), WorkoutSession.started_at.desc())
    if date_filter:
        stmt = stmt.where(WorkoutSession.date == date_filter)
        
    sessions = db.execute(stmt).scalars().all()
    results = []
    for s in sessions:
        r = WorkoutSessionResponse.model_validate(s)
        if s.ended_at:
            r.duration_seconds = int((s.ended_at - s.started_at).total_seconds())
        results.append(r)
    return results

@router.get("/{session_id}", response_model=WorkoutSessionResponse)
def get_workout_session(session_id: int, db: Session = Depends(get_db)):
    session = db.get(WorkoutSession, session_id)
    if not session:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout session not found")
        
    resp = WorkoutSessionResponse.model_validate(session)
    if session.ended_at:
        resp.duration_seconds = int((session.ended_at - session.started_at).total_seconds())
    return resp

@router.put("/{session_id}", response_model=WorkoutSessionResponse)
def update_workout_session(session_id: int, payload: WorkoutSessionUpdate, db: Session = Depends(get_db)):
    session = db.get(WorkoutSession, session_id)
    if not session:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout session not found")
        
    if payload.plan_id is not None:
        plan = db.get(WorkoutPlan, payload.plan_id)
        if not plan:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout plan not found")

    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(session, key, value)
        
    db.commit()
    db.refresh(session)
    
    resp = WorkoutSessionResponse.model_validate(session)
    if session.ended_at:
        resp.duration_seconds = int((session.ended_at - session.started_at).total_seconds())
    return resp

@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout_session(session_id: int, db: Session = Depends(get_db)):
    session = db.get(WorkoutSession, session_id)
    if not session:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout session not found")

    try:
        # Collect affected exercise IDs BEFORE cascaded deletion
        affected_exercise_ids = {s.exercise_id for s in session.sets}

        db.delete(session)
        db.flush()  # cascade deletes sets, but don't commit yet

        # Rebuild PRs for all affected exercises in the same transaction
        from app.services.pr_service import rebuild_prs_for_exercise
        for ex_id in affected_exercise_ids:
            rebuild_prs_for_exercise(db, ex_id)

        db.commit()  # single atomic commit: session gone + PRs updated
    except Exception:
        db.rollback()
        raise
