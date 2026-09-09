"""
Workout History router.
"""
from datetime import date
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.workout import Exercise, WorkoutSession, WorkoutSet
from app.schemas.workout import WorkoutHistoryResponse, WorkoutHistorySessionItem

router = APIRouter()

@router.get("/workout-history", response_model=WorkoutHistoryResponse)
def get_workout_history(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    plan_id: Optional[int] = Query(None),
    exercise_id: Optional[int] = Query(None),
    db: Session = Depends(get_db)
):
    stmt = (
        select(WorkoutSession)
        .options(
            joinedload(WorkoutSession.plan),
            joinedload(WorkoutSession.sets).joinedload(WorkoutSet.exercise)
        )
        .order_by(WorkoutSession.date.desc(), WorkoutSession.started_at.desc())
    )
    
    if date_from:
        stmt = stmt.where(WorkoutSession.date >= date_from)
    if date_to:
        stmt = stmt.where(WorkoutSession.date <= date_to)
    if plan_id is not None:
        stmt = stmt.where(WorkoutSession.plan_id == plan_id)
        
    sessions = db.execute(stmt).unique().scalars().all()
    
    items = []
    for s in sessions:
        # Check if it has the filtered exercise
        if exercise_id is not None:
            if not any(ws.exercise_id == exercise_id for ws in s.sets):
                continue
                
        # Calculate derived metrics
        dur = None
        if s.ended_at:
            dur = int((s.ended_at - s.started_at).total_seconds())
            
        total_vol = Decimal("0.0")
        ex_names = []
        seen_ex = set()
        
        for ws in s.sets:
            # Accumulate volume (ignoring warmup or timed volume logic as it's just a general metric)
            if ws.weight_kg and ws.reps:
                total_vol += Decimal(str(ws.weight_kg)) * Decimal(str(ws.reps))
            elif ws.bodyweight_kg and ws.reps:
                # Approximate volume for bodyweight exercises
                total_vol += Decimal(str(ws.bodyweight_kg)) * Decimal(str(ws.reps))
                
            if ws.exercise and ws.exercise_id not in seen_ex:
                seen_ex.add(ws.exercise_id)
                ex_names.append(ws.exercise.name)
                
        items.append(WorkoutHistorySessionItem(
            id=s.id,
            date=s.date,
            name=s.name,
            plan_name=s.plan.name if s.plan else None,
            started_at=s.started_at,
            ended_at=s.ended_at,
            duration_seconds=dur,
            total_volume_kg=total_vol,
            exercises_performed=ex_names
        ))
        
    return WorkoutHistoryResponse(sessions=items)
