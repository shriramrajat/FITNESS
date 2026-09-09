"""
Pydantic v2 schemas for Phase 5: Recovery, Water, Activity, and Daily Health Summary.

Model field notes (from actual SQLAlchemy models):

RecoveryLog:
  date, sleep_duration_minutes (int), sleep_quality (1-5),
  energy_score (1-10), soreness_score (1-10), stress_score (1-10),
  mood_score (1-10), notes (text), logged_at

WaterLog:
  date, amount_ml (int > 0), logged_at

ActivityLog:
  date, steps (int >= 0), active_minutes (int >= 0), source (str), logged_at
"""
import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


# ─────────────────────────────────────────────────────────────────────────────
# Recovery
# ─────────────────────────────────────────────────────────────────────────────

class RecoveryUpsert(BaseModel):
    """Fields for creating or updating a recovery log entry."""
    sleep_duration_minutes: Optional[int] = Field(None, ge=0, le=1440,
        description="Total sleep in minutes (0–1440 = 0–24 hours)")
    sleep_quality: Optional[int] = Field(None, ge=1, le=5,
        description="Sleep quality rating 1–5")
    energy_score: Optional[int] = Field(None, ge=1, le=10,
        description="Subjective energy level 1–10")
    soreness_score: Optional[int] = Field(None, ge=1, le=10,
        description="Muscle soreness 1–10")
    stress_score: Optional[int] = Field(None, ge=1, le=10,
        description="Stress level 1–10")
    mood_score: Optional[int] = Field(None, ge=1, le=10,
        description="Mood 1–10")
    notes: Optional[str] = Field(None, max_length=2000)


class RecoveryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    date: datetime.date
    sleep_duration_minutes: Optional[int] = None
    sleep_quality: Optional[int] = None
    energy_score: Optional[int] = None
    soreness_score: Optional[int] = None
    stress_score: Optional[int] = None
    mood_score: Optional[int] = None
    notes: Optional[str] = None
    logged_at: datetime.datetime


# ─────────────────────────────────────────────────────────────────────────────
# Water
# ─────────────────────────────────────────────────────────────────────────────

class WaterLogCreate(BaseModel):
    date: datetime.date
    amount_ml: int = Field(..., gt=0, le=5000,
        description="Water intake in ml for this event (1–5000)")


class WaterLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    date: datetime.date
    amount_ml: int
    logged_at: datetime.datetime


class WaterDailyResponse(BaseModel):
    date: datetime.date
    total_water_ml: int
    entry_count: int
    daily_water_target_ml: Optional[int] = None
    remaining_water_ml: Optional[int] = None


# ─────────────────────────────────────────────────────────────────────────────
# Activity
# ─────────────────────────────────────────────────────────────────────────────

class ActivityUpsert(BaseModel):
    """Fields for creating or updating a daily activity entry."""
    steps: Optional[int] = Field(None, ge=0, le=200_000,
        description="Step count for the day")
    active_minutes: Optional[int] = Field(None, ge=0, le=1440,
        description="Active minutes for the day (0–1440)")
    source: Optional[str] = Field(None, max_length=50,
        description="Data source identifier (e.g. manual, healthkit)")


class ActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    date: datetime.date
    steps: Optional[int] = None
    active_minutes: Optional[int] = None
    source: Optional[str] = None
    logged_at: datetime.datetime


# ─────────────────────────────────────────────────────────────────────────────
# Daily Health Summary
# ─────────────────────────────────────────────────────────────────────────────

class WaterSummary(BaseModel):
    total_water_ml: int
    entry_count: int
    target_ml: Optional[int] = None
    remaining_ml: Optional[int] = None


class DailyHealthResponse(BaseModel):
    date: datetime.date
    recovery: Optional[RecoveryResponse] = None
    water: WaterSummary
    activity: Optional[ActivityResponse] = None
