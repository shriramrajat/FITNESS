"""
Workout Plan router.
Endpoints for Workout Plans and their Exercises.
"""
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError

from app.database import get_db
from app.models.workout import Exercise, WorkoutPlan, WorkoutPlanExercise, WorkoutTemplate
from app.schemas.exercise import ExerciseResponse
from app.schemas.workout import (
    WorkoutPlanCreate,
    WorkoutPlanResponse,
    WorkoutPlanUpdate,
    WorkoutPlanExerciseCreate,
    WorkoutPlanExerciseResponse,
    WorkoutPlanExerciseUpdate,
)

router = APIRouter()

def validate_plan_templates(db: Session, warmup_id: int | None, cooldown_id: int | None):
    if warmup_id is not None:
        tpl = db.get(WorkoutTemplate, warmup_id)
        if not tpl or tpl.template_type != "warmup":
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid warmup template ID")
    if cooldown_id is not None:
        tpl = db.get(WorkoutTemplate, cooldown_id)
        if not tpl or tpl.template_type != "cooldown":
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid cooldown template ID")

def to_plan_response(plan: WorkoutPlan) -> WorkoutPlanResponse:
    resp = WorkoutPlanResponse.model_validate(plan)
    if plan.warmup_template:
        resp.warmup_template_name = plan.warmup_template.name
    if plan.cooldown_template:
        resp.cooldown_template_name = plan.cooldown_template.name
    return resp

# ── Workout Plan ──────────────────────────────────────────────────────────────

@router.post("", response_model=WorkoutPlanResponse, status_code=status.HTTP_201_CREATED)
def create_workout_plan(payload: WorkoutPlanCreate, db: Session = Depends(get_db)):
    validate_plan_templates(db, payload.warmup_template_id, payload.cooldown_template_id)
    plan = WorkoutPlan(**payload.model_dump())
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return to_plan_response(plan)

@router.get("", response_model=List[WorkoutPlanResponse])
def get_workout_plans(db: Session = Depends(get_db)):
    plans = db.execute(
        select(WorkoutPlan)
        .options(joinedload(WorkoutPlan.warmup_template), joinedload(WorkoutPlan.cooldown_template))
        .order_by(WorkoutPlan.name)
    ).scalars().all()
    return [to_plan_response(p) for p in plans]

@router.get("/{plan_id}", response_model=WorkoutPlanResponse)
def get_workout_plan(plan_id: int, db: Session = Depends(get_db)):
    plan = db.execute(
        select(WorkoutPlan)
        .where(WorkoutPlan.id == plan_id)
        .options(joinedload(WorkoutPlan.warmup_template), joinedload(WorkoutPlan.cooldown_template))
    ).scalar_one_or_none()
    if not plan:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout plan not found")
    return to_plan_response(plan)

@router.put("/{plan_id}", response_model=WorkoutPlanResponse)
def update_workout_plan(plan_id: int, payload: WorkoutPlanUpdate, db: Session = Depends(get_db)):
    plan = db.get(WorkoutPlan, plan_id)
    if not plan:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout plan not found")
    
    data = payload.model_dump(exclude_unset=True)
    warmup_id = data.get("warmup_template_id", plan.warmup_template_id)
    cooldown_id = data.get("cooldown_template_id", plan.cooldown_template_id)
    validate_plan_templates(db, warmup_id, cooldown_id)

    for key, value in data.items():
        setattr(plan, key, value)
        
    db.commit()
    db.refresh(plan)
    return to_plan_response(plan)

@router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout_plan(plan_id: int, db: Session = Depends(get_db)):
    plan = db.get(WorkoutPlan, plan_id)
    if not plan:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout plan not found")
    db.delete(plan)
    db.commit()


# ── Workout Plan Exercise ─────────────────────────────────────────────────────

@router.post("/{plan_id}/exercises", response_model=WorkoutPlanExerciseResponse, status_code=status.HTTP_201_CREATED)
def add_exercise_to_plan(plan_id: int, payload: WorkoutPlanExerciseCreate, db: Session = Depends(get_db)):
    plan = db.get(WorkoutPlan, plan_id)
    if not plan:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout plan not found")
        
    ex = db.get(Exercise, payload.exercise_id)
    if not ex or ex.is_archived:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercise not found or archived")

    plan_ex = WorkoutPlanExercise(plan_id=plan_id, **payload.model_dump())
    db.add(plan_ex)
    try:
        db.commit()
        db.refresh(plan_ex)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Position must be unique within the plan")
        
    # Load exercise for response
    return db.execute(
        select(WorkoutPlanExercise).where(WorkoutPlanExercise.id == plan_ex.id).options(joinedload(WorkoutPlanExercise.exercise))
    ).scalar_one()


@router.get("/{plan_id}/exercises", response_model=List[WorkoutPlanExerciseResponse])
def get_plan_exercises(plan_id: int, db: Session = Depends(get_db)):
    plan = db.get(WorkoutPlan, plan_id)
    if not plan:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout plan not found")

    stmt = (
        select(WorkoutPlanExercise)
        .where(WorkoutPlanExercise.plan_id == plan_id)
        .options(joinedload(WorkoutPlanExercise.exercise).joinedload(Exercise.category))
        .order_by(WorkoutPlanExercise.position)
    )
    results = db.execute(stmt).scalars().all()

    # Build clean DTOs — do NOT mutate ORM objects with response-only attributes
    responses = []
    for pe in results:
        ex_resp = ExerciseResponse.from_orm_with_category(pe.exercise) if pe.exercise else None
        responses.append(
            WorkoutPlanExerciseResponse(
                id=pe.id,
                plan_id=pe.plan_id,
                exercise_id=pe.exercise_id,
                position=pe.position,
                target_sets=pe.target_sets,
                target_reps=pe.target_reps,
                target_weight_kg=pe.target_weight_kg,
                target_rest_seconds=pe.target_rest_seconds,
                notes=pe.notes,
                exercise=ex_resp,
            )
        )
    return responses


@router.put("/{plan_id}/exercises/{plan_exercise_id}", response_model=WorkoutPlanExerciseResponse)
def update_plan_exercise(plan_id: int, plan_exercise_id: int, payload: WorkoutPlanExerciseUpdate, db: Session = Depends(get_db)):
    plan_ex = db.execute(
        select(WorkoutPlanExercise).where(WorkoutPlanExercise.id == plan_exercise_id, WorkoutPlanExercise.plan_id == plan_id)
    ).scalar_one_or_none()
    
    if not plan_ex:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Plan exercise not found")
        
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(plan_ex, key, value)
        
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Position must be unique within the plan")
        
    return db.execute(
        select(WorkoutPlanExercise).where(WorkoutPlanExercise.id == plan_ex.id).options(joinedload(WorkoutPlanExercise.exercise))
    ).scalar_one()


@router.delete("/{plan_id}/exercises/{plan_exercise_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_plan_exercise(plan_id: int, plan_exercise_id: int, db: Session = Depends(get_db)):
    plan_ex = db.execute(
        select(WorkoutPlanExercise).where(WorkoutPlanExercise.id == plan_exercise_id, WorkoutPlanExercise.plan_id == plan_id)
    ).scalar_one_or_none()
    
    if not plan_ex:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Plan exercise not found")
        
    db.delete(plan_ex)
    db.commit()
