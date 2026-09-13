"""
Progress Analytics router.

Endpoints:
  GET /api/progress/weight-trend
  GET /api/progress/weight-change
  GET /api/progress/bmi
  GET /api/progress/goal
  GET /api/progress/measurements
  GET /api/progress/strength
  GET /api/progress/adherence
  GET /api/progress/summary
"""
import datetime
from decimal import Decimal
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.activity import ActivityLog, WaterLog
from app.models.body import BodyMeasurement, WeightEntry
from app.models.nutrition import Meal
from app.models.profile import Profile
from app.models.recovery import RecoveryLog
from app.models.workout import Exercise, PersonalRecord, WorkoutSession
from app.schemas.progress import (
    AdherenceResponse,
    BMIResponse,
    BodyMeasurementResponse,
    GoalProgressResponse,
    MeasurementChange,
    MeasurementProgressResponse,
    ProgressSummaryResponse,
    StrengthProgressRecord,
    StrengthProgressResponse,
    WeightChangeResponse,
    WeightTrendDay,
    WeightTrendResponse,
)

router = APIRouter()


def _get_canonical_weights(db: Session, start_date: Optional[datetime.date] = None, end_date: Optional[datetime.date] = None) -> Dict[datetime.date, Decimal]:
    """Returns a dict of date -> canonical weight_kg."""
    subq_min_time = select(WeightEntry.date, func.min(WeightEntry.logged_at).label("min_logged")).group_by(WeightEntry.date)
    if start_date:
        subq_min_time = subq_min_time.where(WeightEntry.date >= start_date)
    if end_date:
        subq_min_time = subq_min_time.where(WeightEntry.date <= end_date)
    subq_min_time_aliased = subq_min_time.subquery()

    subq_min_id = select(
        WeightEntry.date,
        func.min(WeightEntry.id).label("min_id")
    ).join(
        subq_min_time_aliased,
        (WeightEntry.date == subq_min_time_aliased.c.date) & (WeightEntry.logged_at == subq_min_time_aliased.c.min_logged)
    ).group_by(WeightEntry.date).subquery()

    stmt = (
        select(WeightEntry)
        .join(subq_min_id, WeightEntry.id == subq_min_id.c.min_id)
        .order_by(WeightEntry.date.asc())
    )

    entries = db.execute(stmt).scalars().all()
    return {w.date if isinstance(w.date, datetime.date) else w.date.date(): w.weight_kg for w in entries}


def _get_latest_canonical_weight(db: Session, before_or_on: Optional[datetime.date] = None) -> Optional[Decimal]:
    """Helper to get the latest canonical weight available, optionally capped by date."""
    stmt_date = select(func.max(WeightEntry.date))
    if before_or_on:
        stmt_date = stmt_date.where(WeightEntry.date <= before_or_on)
    max_date = db.execute(stmt_date).scalar()
    if not max_date:
        return None

    entry = db.execute(
        select(WeightEntry)
        .where(WeightEntry.date == max_date)
        .order_by(WeightEntry.logged_at.asc(), WeightEntry.id.asc())
        .limit(1)
    ).scalar_one_or_none()
    return entry.weight_kg if entry else None


# ─────────────────────────────────────────────────────────────────────────────

@router.get("/weight-trend", response_model=WeightTrendResponse)
def get_weight_trend(db: Session = Depends(get_db)):
    # Grab all canonical weights chronological
    weights_map = _get_canonical_weights(db)
    dates = sorted(weights_map.keys())
    
    trend = []
    # To compute rolling averages efficiently, we'll keep a sliding window of actual readings.
    # Note: requirement says "7-day" window means the last 7 calendar days from the given day, 
    # taking whatever readings exist in that window.
    
    for current_date in dates:
        current_weight = weights_map[current_date]
        
        # Calculate trailing averages (inclusive of current_date)
        def _avg_for_window(days: int) -> Optional[Decimal]:
            window_start = current_date - datetime.timedelta(days=days - 1)
            # Find all readings in [window_start, current_date]
            window_readings = [
                w for d, w in weights_map.items()
                if window_start <= d <= current_date
            ]
            if not window_readings:
                return None
            avg = sum(window_readings) / len(window_readings)
            return avg.quantize(Decimal("0.01"))
            
        trend.append(WeightTrendDay(
            date=current_date,
            daily_weight=current_weight,
            rolling_average_7d=_avg_for_window(7),
            rolling_average_14d=_avg_for_window(14),
            rolling_average_30d=_avg_for_window(30),
        ))

    return WeightTrendResponse(trend=trend)


@router.get("/weight-change", response_model=WeightChangeResponse)
def get_weight_change(
    start_date: Optional[datetime.date] = Query(None),
    end_date: Optional[datetime.date] = Query(None),
    db: Session = Depends(get_db)
):
    weights_map = _get_canonical_weights(db, start_date=start_date, end_date=end_date)
    if not weights_map:
        return WeightChangeResponse()
        
    dates = sorted(weights_map.keys())
    first_date = dates[0]
    last_date = dates[-1]
    
    starting = weights_map[first_date]
    ending = weights_map[last_date]
    change = ending - starting
    
    change_pct = (change / starting) * Decimal("100") if starting > 0 else Decimal("0")
    
    return WeightChangeResponse(
        start_date=first_date,
        end_date=last_date,
        starting_weight_kg=starting.quantize(Decimal("0.01")),
        ending_weight_kg=ending.quantize(Decimal("0.01")),
        change_kg=change.quantize(Decimal("0.01")),
        change_percent=change_pct.quantize(Decimal("0.01"))
    )


@router.get("/bmi", response_model=BMIResponse)
def get_bmi(
    date: datetime.date = Query(..., description="Local calendar date (YYYY-MM-DD)"),
    db: Session = Depends(get_db)
):
    # Requirements:
    # "BMI uses requested date, otherwise latest prior canonical weight, never future data."
    weight = _get_latest_canonical_weight(db, before_or_on=date)
    
    profile = db.get(Profile, 1)
    height_cm = Decimal(str(profile.height_cm)) if profile and profile.height_cm else None
    
    bmi = None
    if weight is not None and height_cm is not None and height_cm > 0:
        height_m = height_cm / Decimal("100")
        bmi = weight / (height_m * height_m)
        bmi = bmi.quantize(Decimal("0.1"))
        
    return BMIResponse(
        date=date,
        weight_kg=weight.quantize(Decimal("0.01")) if weight else None,
        height_cm=height_cm,
        bmi=bmi
    )


@router.get("/goal", response_model=GoalProgressResponse)
def get_goal_progress(db: Session = Depends(get_db)):
    profile = db.get(Profile, 1)
    target = Decimal(str(profile.target_weight_kg)) if profile else None
    
    current = _get_latest_canonical_weight(db)
    
    # Need earliest canonical weight for total change
    earliest_entry = db.execute(
        select(WeightEntry)
        .distinct(WeightEntry.date)
        .order_by(WeightEntry.date.asc(), WeightEntry.logged_at.asc())
        .limit(1)
    ).scalar_one_or_none()
    
    start_weight = earliest_entry.weight_kg if earliest_entry else None
    
    total_change = None
    if start_weight is not None and current is not None:
        total_change = current - start_weight
        
    remaining = None
    progress_pct = None
    
    if target is not None and current is not None:
        remaining = current - target  # Positive means need to lose, negative means need to gain
        
        if start_weight is not None:
            # Progress % calculation:
            # total_journey = abs(start - target)
            # current_distance = abs(current - target)
            # pct = 100 - (current_distance / total_journey * 100)
            total_journey = abs(start_weight - target)
            if total_journey > 0:
                current_distance = abs(current - target)
                progress_pct = Decimal("100") - (current_distance / total_journey * Decimal("100"))
                # Cap between 0 and 100
                progress_pct = max(Decimal("0"), min(Decimal("100"), progress_pct))
            elif target == current:
                progress_pct = Decimal("100")
                remaining = Decimal("0")
                
    return GoalProgressResponse(
        target_weight_kg=target,
        current_weight_kg=current.quantize(Decimal("0.01")) if current else None,
        total_change_from_start_kg=total_change.quantize(Decimal("0.01")) if total_change else None,
        remaining_to_goal_kg=remaining.quantize(Decimal("0.01")) if remaining is not None else None,
        progress_percent=progress_pct.quantize(Decimal("0.1")) if progress_pct is not None else None,
    )


@router.get("/measurements", response_model=MeasurementProgressResponse)
def get_measurement_progress(db: Session = Depends(get_db)):
    # Get the latest two measurements
    records = db.execute(
        select(BodyMeasurement)
        .order_by(BodyMeasurement.date.desc(), BodyMeasurement.logged_at.desc())
        .limit(2)
    ).scalars().all()
    
    if not records:
        return MeasurementProgressResponse(measurements={})
        
    latest = records[0]
    previous = records[1] if len(records) > 1 else None
    
    fields = ["waist_cm", "chest_cm", "hips_cm", "left_arm_cm", "right_arm_cm", "left_thigh_cm", "right_thigh_cm", "neck_cm"]
    
    results = {}
    for f in fields:
        curr_val = getattr(latest, f)
        if curr_val is not None:
            prev_val = getattr(previous, f) if previous else None
            change = (curr_val - prev_val) if prev_val is not None else None
            
            results[f.replace("_cm", "")] = MeasurementChange(
                current_cm=curr_val,
                previous_cm=prev_val,
                change_cm=change
            )
            
    return MeasurementProgressResponse(measurements=results)


@router.get("/strength", response_model=StrengthProgressResponse)
def get_strength_progress(
    exercise_id: Optional[int] = Query(None),
    start_date: Optional[datetime.date] = Query(None),
    end_date: Optional[datetime.date] = Query(None),
    db: Session = Depends(get_db)
):
    # Analytics relies on existing PersonalRecord table data populated by Phase 3.
    # We query the denormalized PR cache.
    stmt = (
        select(PersonalRecord, Exercise.name)
        .join(Exercise, PersonalRecord.exercise_id == Exercise.id)
        .order_by(PersonalRecord.achieved_on.desc())
    )
    
    if exercise_id:
        stmt = stmt.where(PersonalRecord.exercise_id == exercise_id)
    if start_date:
        stmt = stmt.where(PersonalRecord.achieved_on >= start_date)
    if end_date:
        stmt = stmt.where(PersonalRecord.achieved_on <= end_date)
        
    records = db.execute(stmt).all()
    
    result = []
    for pr, ex_name in records:
        result.append(StrengthProgressRecord(
            exercise_name=ex_name,
            pr_type=pr.pr_type,
            value=pr.value,
            achieved_on=pr.achieved_on if isinstance(pr.achieved_on, datetime.date) else pr.achieved_on.date()
        ))
        
    return StrengthProgressResponse(records=result)


@router.get("/adherence", response_model=AdherenceResponse)
def get_adherence(
    start_date: Optional[datetime.date] = Query(None),
    end_date: Optional[datetime.date] = Query(None),
    db: Session = Depends(get_db)
):
    # Default to last 30 days if no range provided
    if not end_date:
        end_date = datetime.date.today()
    if not start_date:
        start_date = end_date - datetime.timedelta(days=29)
        
    total_days = (end_date - start_date).days + 1
    if total_days <= 0:
        total_days = 1  # prevent div by zero
        
    # Recovery days (one row per day)
    rec_days = db.execute(
        select(func.count(RecoveryLog.date))
        .where(RecoveryLog.date >= start_date, RecoveryLog.date <= end_date)
    ).scalar() or 0
    
    # Activity days (one row per day)
    act_days = db.execute(
        select(func.count(ActivityLog.date))
        .where(ActivityLog.date >= start_date, ActivityLog.date <= end_date)
    ).scalar() or 0
    
    # Weight logged days (distinct dates)
    wt_days = db.execute(
        select(func.count(func.distinct(WeightEntry.date)))
        .where(WeightEntry.date >= start_date, WeightEntry.date <= end_date)
    ).scalar() or 0
    
    # Nutrition days (distinct dates where meal_type exists)
    nut_days = db.execute(
        select(func.count(func.distinct(Meal.date)))
        .where(Meal.date >= start_date, Meal.date <= end_date)
    ).scalar() or 0
    
    # Workout days (distinct dates where session exists and is ended)
    wk_days = db.execute(
        select(func.count(func.distinct(WorkoutSession.date)))
        .where(WorkoutSession.date >= start_date, WorkoutSession.date <= end_date)
        .where(WorkoutSession.ended_at.is_not(None))
    ).scalar() or 0
    
    def pct(days):
        return (Decimal(days) / Decimal(total_days) * Decimal("100")).quantize(Decimal("0.1"))
        
    return AdherenceResponse(
        start_date=start_date,
        end_date=end_date,
        total_days_in_period=total_days,
        workout_days=wk_days,
        recovery_days=rec_days,
        activity_days=act_days,
        nutrition_days=nut_days,
        weight_logged_days=wt_days,
        workout_adherence_percent=pct(wk_days),
        recovery_adherence_percent=pct(rec_days),
        activity_adherence_percent=pct(act_days),
        nutrition_adherence_percent=pct(nut_days),
        weight_logging_adherence_percent=pct(wt_days),
    )


@router.get("/summary", response_model=ProgressSummaryResponse)
def get_progress_summary(
    date: Optional[datetime.date] = Query(None, description="Local calendar date. Defaults to latest canonical weight date."),
    db: Session = Depends(get_db)
):
    # 1. Current canonical weight (for the requested date or latest available)
    current_weight = _get_latest_canonical_weight(db, before_or_on=date)
    
    # If a date wasn't supplied, use the date of the latest weight reading for BMI calculation
    if not date:
        latest_entry = db.execute(
            select(WeightEntry)
            .distinct(WeightEntry.date)
            .order_by(WeightEntry.date.desc(), WeightEntry.logged_at.asc())
            .limit(1)
        ).scalar_one_or_none()
        summary_date = latest_entry.date if latest_entry else datetime.date.today()
        summary_date = summary_date if isinstance(summary_date, datetime.date) else summary_date.date()
    else:
        summary_date = date

    profile = db.get(Profile, 1)
    target_weight = Decimal(str(profile.target_weight_kg)) if profile else None
    
    # 2. 30-day weight change
    change_30d = None
    if current_weight is not None:
        start_30d = summary_date - datetime.timedelta(days=30)
        weight_30d_ago = _get_latest_canonical_weight(db, before_or_on=start_30d)
        if weight_30d_ago is not None:
            change_30d = current_weight - weight_30d_ago

    # 3. BMI
    bmi = None
    height_cm = Decimal(str(profile.height_cm)) if profile and profile.height_cm else None
    if current_weight is not None and height_cm is not None and height_cm > 0:
        height_m = height_cm / Decimal("100")
        bmi = (current_weight / (height_m * height_m)).quantize(Decimal("0.1"))

    # 4. Latest body measurements
    latest_meas = db.execute(
        select(BodyMeasurement)
        .where(BodyMeasurement.date <= summary_date)
        .order_by(BodyMeasurement.date.desc(), BodyMeasurement.logged_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    
    meas_response = None
    if latest_meas:
        d = latest_meas.date if isinstance(latest_meas.date, datetime.date) else latest_meas.date.date()
        meas_response = BodyMeasurementResponse(
            id=latest_meas.id,
            date=d,
            waist_cm=latest_meas.waist_cm,
            chest_cm=latest_meas.chest_cm,
            hips_cm=latest_meas.hips_cm,
            left_arm_cm=latest_meas.left_arm_cm,
            right_arm_cm=latest_meas.right_arm_cm,
            left_thigh_cm=latest_meas.left_thigh_cm,
            right_thigh_cm=latest_meas.right_thigh_cm,
            neck_cm=latest_meas.neck_cm,
            notes=latest_meas.notes,
            logged_at=latest_meas.logged_at,
        )

    # 5. Recent strength PRs (last 5)
    recent_prs = db.execute(
        select(PersonalRecord, Exercise.name)
        .join(Exercise, PersonalRecord.exercise_id == Exercise.id)
        .where(PersonalRecord.achieved_on <= summary_date)
        .order_by(PersonalRecord.achieved_on.desc())
        .limit(5)
    ).all()
    
    prs_response = [
        StrengthProgressRecord(
            exercise_name=ex_name,
            pr_type=pr.pr_type,
            value=pr.value,
            achieved_on=pr.achieved_on if isinstance(pr.achieved_on, datetime.date) else pr.achieved_on.date()
        ) for pr, ex_name in recent_prs
    ]

    # 6. Adherence 30d
    end_date = summary_date
    start_date = end_date - datetime.timedelta(days=29)
    # We can reuse the logic from get_adherence without doing an external HTTP call
    total_days = 30
    
    rec_days = db.execute(select(func.count(RecoveryLog.date)).where(RecoveryLog.date >= start_date, RecoveryLog.date <= end_date)).scalar() or 0
    act_days = db.execute(select(func.count(ActivityLog.date)).where(ActivityLog.date >= start_date, ActivityLog.date <= end_date)).scalar() or 0
    wt_days = db.execute(select(func.count(func.distinct(WeightEntry.date))).where(WeightEntry.date >= start_date, WeightEntry.date <= end_date)).scalar() or 0
    nut_days = db.execute(select(func.count(func.distinct(Meal.date))).where(Meal.date >= start_date, Meal.date <= end_date)).scalar() or 0
    wk_days = db.execute(
        select(func.count(func.distinct(WorkoutSession.date)))
        .where(WorkoutSession.date >= start_date, WorkoutSession.date <= end_date)
        .where(WorkoutSession.ended_at.is_not(None))
    ).scalar() or 0

    def pct(days):
        return (Decimal(days) / Decimal(total_days) * Decimal("100")).quantize(Decimal("0.1"))
        
    adherence_response = AdherenceResponse(
        start_date=start_date,
        end_date=end_date,
        total_days_in_period=total_days,
        workout_days=wk_days,
        recovery_days=rec_days,
        activity_days=act_days,
        nutrition_days=nut_days,
        weight_logged_days=wt_days,
        workout_adherence_percent=pct(wk_days),
        recovery_adherence_percent=pct(rec_days),
        activity_adherence_percent=pct(act_days),
        nutrition_adherence_percent=pct(nut_days),
        weight_logging_adherence_percent=pct(wt_days),
    )

    return ProgressSummaryResponse(
        date=summary_date,
        current_weight_kg=current_weight.quantize(Decimal("0.01")) if current_weight else None,
        target_weight_kg=target_weight.quantize(Decimal("0.01")) if target_weight else None,
        weight_change_30d_kg=change_30d.quantize(Decimal("0.01")) if change_30d else None,
        bmi=bmi,
        latest_measurements=meas_response,
        recent_strength_prs=prs_response,
        adherence_30d=adherence_response,
    )
