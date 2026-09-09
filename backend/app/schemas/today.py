"""
Pydantic v2 schemas for Phase 7: Today Dashboard + Daily Check-in.
"""
import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.health import ActivityResponse, RecoveryResponse
from app.schemas.nutrition import DailyNutritionResponse
from app.schemas.progress import BodyMeasurementResponse

# ─────────────────────────────────────────────────────────────────────────────
# Today Dashboard Component Schemas
# ─────────────────────────────────────────────────────────────────────────────

class TodayProfileSchema(BaseModel):
    name: str
    height_cm: Decimal
    sex: str
    activity_level: str
    primary_goal: str
    target_weight_kg: Decimal
    daily_calorie_target: int
    daily_protein_target_g: int
    daily_water_target_ml: int
    training_days_per_week: int
    workout_preference: str
    display_unit: str


class TodayBodySchema(BaseModel):
    canonical_weight_kg: Optional[Decimal] = None
    bmi: Optional[Decimal] = None
    target_weight_kg: Optional[Decimal] = None
    latest_measurements: Optional[BodyMeasurementResponse] = None


class TodayWaterSchema(BaseModel):
    total_ml: int
    target_ml: Optional[int] = None
    remaining_ml: Optional[int] = None
    entry_count: int


class TodayWorkoutSchema(BaseModel):
    planned: Optional[bool] = None
    completed: Optional[bool] = None
    session_id: Optional[int] = None
    duration_minutes: Optional[int] = None


class TodayCompletionItems(BaseModel):
    weight: bool
    nutrition: bool
    workout: Optional[bool] = None
    water: bool
    recovery: bool
    activity: bool


class TodayCompletionResponse(BaseModel):
    date: datetime.date
    items: TodayCompletionItems
    completed_count: int
    total_count: int
    completion_percent: Decimal


class TodayResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    
    date: datetime.date
    profile: Optional[TodayProfileSchema] = None
    body: TodayBodySchema
    nutrition: Optional[DailyNutritionResponse] = None
    water: TodayWaterSchema
    workout: Optional[TodayWorkoutSchema] = None
    recovery: Optional[RecoveryResponse] = None
    activity: Optional[ActivityResponse] = None
    completion: TodayCompletionResponse


# ─────────────────────────────────────────────────────────────────────────────
# Daily Check-in Schemas
# ─────────────────────────────────────────────────────────────────────────────

class DailyCheckInRequest(BaseModel):
    """
    Atomic multi-domain check-in payload. All fields are optional.
    """
    # Weight
    weight_kg: Optional[Decimal] = Field(None, gt=0, le=500, description="Canonical weight reading for today")
    
    # Water
    water_amount_ml: Optional[int] = Field(None, gt=0, le=5000, description="Amount of water to add to today's log")
    
    # Recovery fields (from RecoveryUpsert)
    sleep_duration_minutes: Optional[int] = Field(None, ge=0, le=1440)
    sleep_quality: Optional[int] = Field(None, ge=1, le=5)
    energy_score: Optional[int] = Field(None, ge=1, le=10)
    soreness_score: Optional[int] = Field(None, ge=1, le=10)
    stress_score: Optional[int] = Field(None, ge=1, le=10)
    mood_score: Optional[int] = Field(None, ge=1, le=10)
    recovery_notes: Optional[str] = Field(None, max_length=2000)
    
    # Activity fields (from ActivityUpsert)
    steps: Optional[int] = Field(None, ge=0, le=200_000)
    active_minutes: Optional[int] = Field(None, ge=0, le=1440)
    activity_source: Optional[str] = Field(None, max_length=50)
