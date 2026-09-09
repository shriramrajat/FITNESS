"""
Pydantic v2 schemas for Phase 6: Body Tracking + Progress Analytics.
"""
import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


# ─────────────────────────────────────────────────────────────────────────────
# Weight Tracking
# ─────────────────────────────────────────────────────────────────────────────

class WeightEntryCreate(BaseModel):
    date: datetime.date
    weight_kg: Decimal = Field(..., gt=0, le=500, description="Weight in kg")
    notes: Optional[str] = Field(None, max_length=2000)
    logged_at: Optional[datetime.datetime] = None


class WeightEntryUpdate(BaseModel):
    weight_kg: Optional[Decimal] = Field(None, gt=0, le=500, description="Weight in kg")
    notes: Optional[str] = Field(None, max_length=2000)


class WeightEntryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    date: datetime.date
    weight_kg: Decimal
    logged_at: datetime.datetime
    notes: Optional[str] = None


class CanonicalWeightResponse(BaseModel):
    date: datetime.date
    canonical_weight_kg: Decimal
    entry_count: int


class DailyWeightHistoryResponse(BaseModel):
    date: datetime.date
    weight_kg: Decimal


# ─────────────────────────────────────────────────────────────────────────────
# Body Measurements
# ─────────────────────────────────────────────────────────────────────────────

class BodyMeasurementCreate(BaseModel):
    date: datetime.date
    waist_cm: Optional[Decimal] = Field(None, gt=0, le=500)
    chest_cm: Optional[Decimal] = Field(None, gt=0, le=500)
    hips_cm: Optional[Decimal] = Field(None, gt=0, le=500)
    left_arm_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    right_arm_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    left_thigh_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    right_thigh_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    neck_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    notes: Optional[str] = Field(None, max_length=2000)


class BodyMeasurementUpdate(BaseModel):
    waist_cm: Optional[Decimal] = Field(None, gt=0, le=500)
    chest_cm: Optional[Decimal] = Field(None, gt=0, le=500)
    hips_cm: Optional[Decimal] = Field(None, gt=0, le=500)
    left_arm_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    right_arm_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    left_thigh_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    right_thigh_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    neck_cm: Optional[Decimal] = Field(None, gt=0, le=200)
    notes: Optional[str] = Field(None, max_length=2000)


class BodyMeasurementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    date: datetime.date
    waist_cm: Optional[Decimal] = None
    chest_cm: Optional[Decimal] = None
    hips_cm: Optional[Decimal] = None
    left_arm_cm: Optional[Decimal] = None
    right_arm_cm: Optional[Decimal] = None
    left_thigh_cm: Optional[Decimal] = None
    right_thigh_cm: Optional[Decimal] = None
    neck_cm: Optional[Decimal] = None
    notes: Optional[str] = None
    logged_at: datetime.datetime


# ─────────────────────────────────────────────────────────────────────────────
# Progress Analytics
# ─────────────────────────────────────────────────────────────────────────────

class WeightTrendDay(BaseModel):
    date: datetime.date
    daily_weight: Optional[Decimal] = None
    rolling_average_7d: Optional[Decimal] = None
    rolling_average_14d: Optional[Decimal] = None
    rolling_average_30d: Optional[Decimal] = None


class WeightTrendResponse(BaseModel):
    trend: List[WeightTrendDay]


class WeightChangeResponse(BaseModel):
    start_date: Optional[datetime.date] = None
    end_date: Optional[datetime.date] = None
    starting_weight_kg: Optional[Decimal] = None
    ending_weight_kg: Optional[Decimal] = None
    change_kg: Optional[Decimal] = None
    change_percent: Optional[Decimal] = None


class BMIResponse(BaseModel):
    date: datetime.date
    weight_kg: Optional[Decimal] = None
    height_cm: Optional[Decimal] = None
    bmi: Optional[Decimal] = None


class GoalProgressResponse(BaseModel):
    target_weight_kg: Optional[Decimal] = None
    current_weight_kg: Optional[Decimal] = None
    total_change_from_start_kg: Optional[Decimal] = None
    remaining_to_goal_kg: Optional[Decimal] = None
    progress_percent: Optional[Decimal] = None


class MeasurementChange(BaseModel):
    current_cm: Optional[Decimal] = None
    previous_cm: Optional[Decimal] = None
    change_cm: Optional[Decimal] = None


class MeasurementProgressResponse(BaseModel):
    measurements: Dict[str, MeasurementChange]


class StrengthProgressRecord(BaseModel):
    exercise_name: str
    pr_type: str
    value: Decimal
    achieved_on: datetime.date


class StrengthProgressResponse(BaseModel):
    records: List[StrengthProgressRecord]


class AdherenceResponse(BaseModel):
    start_date: datetime.date
    end_date: datetime.date
    total_days_in_period: int
    workout_days: int
    recovery_days: int
    activity_days: int
    nutrition_days: int
    weight_logged_days: int
    workout_adherence_percent: Decimal
    recovery_adherence_percent: Decimal
    activity_adherence_percent: Decimal
    nutrition_adherence_percent: Decimal
    weight_logging_adherence_percent: Decimal


class ProgressSummaryResponse(BaseModel):
    date: datetime.date
    current_weight_kg: Optional[Decimal] = None
    target_weight_kg: Optional[Decimal] = None
    weight_change_30d_kg: Optional[Decimal] = None
    bmi: Optional[Decimal] = None
    latest_measurements: Optional[BodyMeasurementResponse] = None
    recent_strength_prs: List[StrengthProgressRecord] = []
    adherence_30d: Optional[AdherenceResponse] = None
