"""
Pydantic v2 schemas for Phase 9: Analytics + ChatGPT Export.
"""
import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel


class AnalyticsPeriod(BaseModel):
    start_date: datetime.date
    end_date: datetime.date
    days: int


class BodyAnalytics(BaseModel):
    first_weight_kg: Optional[Decimal] = None
    latest_weight_kg: Optional[Decimal] = None
    change_kg: Optional[Decimal] = None
    change_percent: Optional[Decimal] = None
    average_weight_kg: Optional[Decimal] = None
    min_weight_kg: Optional[Decimal] = None
    max_weight_kg: Optional[Decimal] = None
    # "down" | "up" | "stable" | "insufficient_data"
    trend_direction: Optional[str] = None
    bmi: Optional[Decimal] = None
    days_logged: int = 0
    # Body measurements (first vs latest in period)
    waist_first_cm: Optional[Decimal] = None
    waist_latest_cm: Optional[Decimal] = None
    waist_change_cm: Optional[Decimal] = None
    chest_first_cm: Optional[Decimal] = None
    chest_latest_cm: Optional[Decimal] = None
    chest_change_cm: Optional[Decimal] = None
    hips_first_cm: Optional[Decimal] = None
    hips_latest_cm: Optional[Decimal] = None
    hips_change_cm: Optional[Decimal] = None
    left_arm_first_cm: Optional[Decimal] = None
    left_arm_latest_cm: Optional[Decimal] = None
    left_arm_change_cm: Optional[Decimal] = None
    neck_first_cm: Optional[Decimal] = None
    neck_latest_cm: Optional[Decimal] = None
    neck_change_cm: Optional[Decimal] = None


class NutritionAnalytics(BaseModel):
    days_logged: int = 0
    avg_calories: Optional[Decimal] = None
    target_calories: Optional[int] = None
    highest_calorie_day: Optional[Decimal] = None
    lowest_calorie_day: Optional[Decimal] = None
    avg_protein_g: Optional[Decimal] = None
    target_protein_g: Optional[int] = None
    # Positive = deficit (avg below target)
    avg_protein_gap_g: Optional[Decimal] = None
    protein_target_hit_days: int = 0
    # Percentage of logged days (not total days)
    protein_target_hit_pct: Optional[Decimal] = None
    avg_carbs_g: Optional[Decimal] = None
    avg_fat_g: Optional[Decimal] = None
    avg_fiber_g: Optional[Decimal] = None


class ExerciseProgression(BaseModel):
    exercise_id: int
    exercise_name: str
    exercise_type: str
    first_session_date: datetime.date
    first_top_weight_kg: Optional[Decimal] = None
    first_top_reps: Optional[int] = None
    last_session_date: datetime.date
    last_top_weight_kg: Optional[Decimal] = None
    last_top_reps: Optional[int] = None
    weight_change_kg: Optional[Decimal] = None
    reps_change: Optional[int] = None
    best_weight_kg: Optional[Decimal] = None
    sessions_count: int = 0


class TrainingAnalytics(BaseModel):
    total_sessions: int = 0
    avg_sessions_per_week: Optional[Decimal] = None
    target_sessions_per_week: Optional[int] = None
    target_sessions_total: Optional[int] = None
    consistency_pct: Optional[Decimal] = None
    total_sets: int = 0
    total_reps: int = 0
    # weighted: weight_kg * reps; bodyweight_weighted: (bodyweight+added)*reps
    total_volume_kg: Optional[Decimal] = None
    # timed + cardio duration
    total_duration_seconds: int = 0
    unique_exercises: int = 0
    sessions_by_plan: dict[str, int] = {}
    sessions_by_week: dict[str, int] = {}
    exercise_progressions: List[ExerciseProgression] = []


class PRRecord(BaseModel):
    exercise_name: str
    pr_type: str
    value: Decimal
    achieved_on: datetime.date


class StrengthAnalytics(BaseModel):
    prs_in_period: List[PRRecord] = []
    total_prs_in_period: int = 0
    top_lifts: List[ExerciseProgression] = []


class RecoveryAnalytics(BaseModel):
    days_logged: int = 0
    avg_sleep_minutes: Optional[Decimal] = None
    # 1-5
    avg_sleep_quality: Optional[Decimal] = None
    # 1-10
    avg_energy: Optional[Decimal] = None
    avg_soreness: Optional[Decimal] = None
    avg_stress: Optional[Decimal] = None
    avg_mood: Optional[Decimal] = None


class ActivityAnalytics(BaseModel):
    days_logged: int = 0
    total_steps: int = 0
    avg_steps: Optional[Decimal] = None
    total_active_minutes: int = 0
    avg_active_minutes: Optional[Decimal] = None


class HydrationAnalytics(BaseModel):
    days_with_logs: int = 0
    avg_daily_water_ml: Optional[Decimal] = None
    target_water_ml: Optional[int] = None
    target_hit_days: int = 0
    # of days_with_logs
    target_hit_pct: Optional[Decimal] = None
    highest_day_ml: Optional[int] = None
    lowest_day_ml: Optional[int] = None


class AdherenceAnalytics(BaseModel):
    total_days: int
    workout_days: int = 0
    workout_pct: Optional[Decimal] = None
    nutrition_days: int = 0
    nutrition_pct: Optional[Decimal] = None
    recovery_days: int = 0
    recovery_pct: Optional[Decimal] = None
    activity_days: int = 0
    activity_pct: Optional[Decimal] = None
    water_days: int = 0
    water_pct: Optional[Decimal] = None
    weight_days: int = 0
    weight_pct: Optional[Decimal] = None
    definition: str = "Adherence = days with at least one log entry / total days in period"


class WeekSummary(BaseModel):
    week_start: datetime.date
    week_end: datetime.date
    avg_weight_kg: Optional[Decimal] = None
    avg_calories: Optional[Decimal] = None
    avg_protein_g: Optional[Decimal] = None
    workout_sessions: int = 0
    avg_sleep_minutes: Optional[Decimal] = None
    avg_steps: Optional[Decimal] = None
    avg_water_ml: Optional[Decimal] = None


class Observation(BaseModel):
    # body | nutrition | training | recovery | activity | hydration | adherence
    category: str
    title: str
    description: str
    # info | warning | positive
    severity: str


class AnalyticsReport(BaseModel):
    period: AnalyticsPeriod
    body: BodyAnalytics
    nutrition: NutritionAnalytics
    training: TrainingAnalytics
    strength: StrengthAnalytics
    recovery: RecoveryAnalytics
    activity: ActivityAnalytics
    hydration: HydrationAnalytics
    adherence: AdherenceAnalytics
    weekly: List[WeekSummary] = []
    observations: List[Observation] = []
    data_limitations: List[str] = []
