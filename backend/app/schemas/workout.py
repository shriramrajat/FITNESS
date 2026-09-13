"""
Pydantic schemas for the Workout domain.
"""
from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.exercise import ExerciseResponse, ExerciseTypeEnum


# ── Workout Plan ──────────────────────────────────────────────────────────────

class WorkoutPlanBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: Optional[str] = None
    is_active: bool = True
    warmup_template_id: Optional[int] = None
    cooldown_template_id: Optional[int] = None

class WorkoutPlanCreate(WorkoutPlanBase):
    pass

class WorkoutPlanUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    is_active: Optional[bool] = None
    warmup_template_id: Optional[int] = None
    cooldown_template_id: Optional[int] = None

class WorkoutPlanResponse(WorkoutPlanBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    warmup_template_name: Optional[str] = None
    cooldown_template_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime


# ── Workout Plan Exercise ─────────────────────────────────────────────────────

class WorkoutPlanExerciseBase(BaseModel):
    exercise_id: int
    position: int = Field(..., description="Position in multiples of 10")
    target_sets: Optional[int] = Field(None, gt=0)
    target_reps: Optional[int] = Field(None, gt=0)
    target_weight_kg: Optional[Decimal] = Field(None, ge=0)
    target_rest_seconds: Optional[int] = Field(None, ge=0)
    notes: Optional[str] = None

class WorkoutPlanExerciseCreate(WorkoutPlanExerciseBase):
    pass

class WorkoutPlanExerciseUpdate(BaseModel):
    position: Optional[int] = None
    target_sets: Optional[int] = Field(None, gt=0)
    target_reps: Optional[int] = Field(None, gt=0)
    target_weight_kg: Optional[Decimal] = Field(None, ge=0)
    target_rest_seconds: Optional[int] = Field(None, ge=0)
    notes: Optional[str] = None

class WorkoutPlanExerciseResponse(WorkoutPlanExerciseBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    plan_id: int
    exercise: Optional[ExerciseResponse] = None


# ── Workout Session ───────────────────────────────────────────────────────────

class WorkoutSessionBase(BaseModel):
    plan_id: Optional[int] = None
    name: Optional[str] = Field(None, max_length=100)
    date: date
    started_at: datetime
    ended_at: Optional[datetime] = None
    notes: Optional[str] = None

class WorkoutSessionCreate(WorkoutSessionBase):
    pass

class WorkoutSessionUpdate(BaseModel):
    plan_id: Optional[int] = None
    name: Optional[str] = Field(None, max_length=100)
    date: Optional[date] = None
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    notes: Optional[str] = None

class WorkoutSessionResponse(WorkoutSessionBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    
    # Derived properties not mapped directly in SQLAlchemy but populated on Response
    duration_seconds: Optional[int] = None


# ── Workout Set ───────────────────────────────────────────────────────────────

class WorkoutSetBase(BaseModel):
    exercise_id: int
    set_number: int = Field(..., gt=0)
    weight_kg: Optional[Decimal] = Field(
        None,
        gt=0,
        description="Added load in kg. Must be > 0 if provided. Use null for no added load.",
    )
    reps: Optional[int] = Field(None, gt=0)
    duration_seconds: Optional[int] = Field(None, gt=0)
    rpe: Optional[Decimal] = Field(None, ge=1.0, le=10.0)
    is_warmup: bool = False
    notes: Optional[str] = None

class WorkoutSetCreate(WorkoutSetBase):
    pass

class WorkoutSetUpdate(BaseModel):
    set_number: Optional[int] = Field(None, gt=0)
    weight_kg: Optional[Decimal] = Field(
        None,
        gt=0,
        description="Added load in kg. Must be > 0 if provided. Use null for no added load.",
    )
    reps: Optional[int] = Field(None, gt=0)
    duration_seconds: Optional[int] = Field(None, gt=0)
    rpe: Optional[Decimal] = Field(None, ge=1.0, le=10.0)
    is_warmup: Optional[bool] = None
    notes: Optional[str] = None

class WorkoutSetResponse(WorkoutSetBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    session_id: int
    bodyweight_kg: Optional[Decimal] = None
    logged_at: datetime
    exercise: Optional[ExerciseResponse] = None


# ── Workout History ───────────────────────────────────────────────────────────

class WorkoutHistorySessionItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    
    id: int
    date: date
    name: Optional[str] = None
    plan_name: Optional[str] = None
    started_at: datetime
    ended_at: Optional[datetime] = None
    duration_seconds: Optional[int] = None
    total_volume_kg: Decimal = Decimal("0.0")
    exercises_performed: List[str] = []


class WorkoutHistoryResponse(BaseModel):
    sessions: List[WorkoutHistorySessionItem]


# ── Personal Record ───────────────────────────────────────────────────────────

class PersonalRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    exercise_id: int
    pr_type: str
    value: Decimal
    set_id: Optional[int] = None
    achieved_on: date
    updated_at: datetime
    exercise: Optional[ExerciseResponse] = None
