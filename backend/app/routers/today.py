"""
Today Dashboard + Daily Check-in router.
"""
import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.body import BodyMeasurement, WeightEntry
from app.models.activity import ActivityLog, WaterLog
from app.models.recovery import RecoveryLog
from app.models.nutrition import Meal, MealItem
from app.models.profile import Profile
from app.models.workout import WorkoutSession
from app.routers.nutrition import get_daily_nutrition
from app.schemas.health import ActivityResponse, RecoveryResponse
from app.schemas.progress import BodyMeasurementResponse
from app.schemas.today import (
    DailyCheckInRequest,
    TodayBodySchema,
    TodayCompletionItems,
    TodayCompletionResponse,
    TodayProfileSchema,
    TodayResponse,
    TodayWaterSchema,
    TodayWorkoutSchema,
)

router = APIRouter()


def _get_canonical_weight(db: Session, target_date: datetime.date) -> WeightEntry | None:
    # Latest available canonical weight on or before the requested date
    # In Postgres, DISTINCT ON would work, but here we just need ONE reading.
    # We find the latest date <= target_date, then the earliest logged_at on that date.
    
    # First, find the max date <= target_date
    max_date = db.execute(
        select(func.max(WeightEntry.date))
        .where(WeightEntry.date <= target_date)
    ).scalar()
    
    if not max_date:
        return None
        
    return db.execute(
        select(WeightEntry)
        .where(WeightEntry.date == max_date)
        .order_by(WeightEntry.logged_at.asc(), WeightEntry.id.asc())
        .limit(1)
    ).scalar_one_or_none()


@router.get("", response_model=TodayResponse)
def get_today_dashboard(
    date: datetime.date = Query(..., description="Local calendar date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """
    Returns the comprehensive unified Today dashboard payload.
    """
    # 1. Profile
    profile = db.get(Profile, 1)
    profile_schema = None
    if profile:
        profile_schema = TodayProfileSchema(
            name=profile.name,
            height_cm=profile.height_cm,
            sex=profile.sex,
            activity_level=profile.activity_level,
            primary_goal=profile.primary_goal,
            target_weight_kg=profile.target_weight_kg,
            daily_calorie_target=profile.daily_calorie_target,
            daily_protein_target_g=profile.daily_protein_target_g,
            daily_water_target_ml=profile.daily_water_target_ml,
            training_days_per_week=profile.training_days_per_week,
            workout_preference=profile.workout_preference,
            display_unit=profile.display_unit,
        )

    # 2. Body
    canonical_weight = _get_canonical_weight(db, date)
    bmi = None
    if canonical_weight and profile and profile.height_cm:
        height_m = Decimal(str(profile.height_cm)) / Decimal("100")
        if height_m > 0:
            bmi = (canonical_weight.weight_kg / (height_m * height_m)).quantize(Decimal("0.1"))
            
    latest_meas = db.execute(
        select(BodyMeasurement)
        .where(BodyMeasurement.date <= date)
        .order_by(BodyMeasurement.date.desc())
        .limit(1)
    ).scalar_one_or_none()
    
    body_meas_schema = None
    if latest_meas:
        body_meas_schema = BodyMeasurementResponse(
            id=latest_meas.id,
            date=latest_meas.date if isinstance(latest_meas.date, datetime.date) else latest_meas.date.date(),
            waist_cm=latest_meas.waist_cm,
            chest_cm=latest_meas.chest_cm,
            hips_cm=latest_meas.hips_cm,
            left_arm_cm=latest_meas.left_arm_cm,
            right_arm_cm=latest_meas.right_arm_cm,
            left_thigh_cm=latest_meas.left_thigh_cm,
            right_thigh_cm=latest_meas.right_thigh_cm,
            neck_cm=latest_meas.neck_cm,
            logged_at=latest_meas.logged_at,
        )
        
    body_schema = TodayBodySchema(
        canonical_weight_kg=canonical_weight.weight_kg if canonical_weight else None,
        bmi=bmi,
        target_weight_kg=profile.target_weight_kg if profile else None,
        latest_measurements=body_meas_schema,
    )

    # 3. Nutrition
    # Re-use Phase 4 function exactly.
    nutrition_response = get_daily_nutrition(date=date, db=db)

    # 4. Water
    water_total = db.execute(
        select(func.sum(WaterLog.amount_ml)).where(WaterLog.date == date)
    ).scalar() or 0
    water_count = db.execute(
        select(func.count(WaterLog.id)).where(WaterLog.date == date)
    ).scalar() or 0
    
    target_ml = profile.daily_water_target_ml if profile else None
    remaining_ml = None
    if target_ml is not None:
        remaining_ml = max(0, target_ml - water_total)
        
    water_schema = TodayWaterSchema(
        total_ml=water_total,
        target_ml=target_ml,
        remaining_ml=remaining_ml,
        entry_count=water_count,
    )

    # 5. Recovery & Activity
    recovery = db.execute(select(RecoveryLog).where(RecoveryLog.date == date)).scalar_one_or_none()
    activity = db.execute(select(ActivityLog).where(ActivityLog.date == date)).scalar_one_or_none()
    
    rec_resp = None
    if recovery:
        rec_resp = RecoveryResponse(
            id=recovery.id,
            date=recovery.date if isinstance(recovery.date, datetime.date) else recovery.date.date(),
            sleep_duration_minutes=recovery.sleep_duration_minutes,
            sleep_quality=recovery.sleep_quality,
            energy_score=recovery.energy_score,
            soreness_score=recovery.soreness_score,
            stress_score=recovery.stress_score,
            mood_score=recovery.mood_score,
            notes=recovery.notes,
            logged_at=recovery.logged_at,
        )
        
    act_resp = None
    if activity:
        act_resp = ActivityResponse(
            id=activity.id,
            date=activity.date if isinstance(activity.date, datetime.date) else activity.date.date(),
            steps=activity.steps,
            active_minutes=activity.active_minutes,
            source=activity.source,
            logged_at=activity.logged_at,
        )

    # 6. Workout
    session = db.execute(
        select(WorkoutSession)
        .where(WorkoutSession.date == date)
        .order_by(WorkoutSession.started_at.asc())
        .limit(1)
    ).scalar_one_or_none()
    
    duration = None
    completed = False
    session_id = None
    if session:
        session_id = session.id
        completed = session.ended_at is not None
        if session.started_at and session.ended_at:
            delta = session.ended_at - session.started_at
            duration = int(delta.total_seconds() / 60)
            
    # planned is null as requested
    workout_schema = TodayWorkoutSchema(
        planned=None,
        completed=completed if session else False,
        session_id=session_id,
        duration_minutes=duration,
    )
    if not session:
        workout_schema = None

    # 7. Completion
    # Check weight logged today specifically
    weight_logged = db.execute(select(func.count(WeightEntry.id)).where(WeightEntry.date == date)).scalar() > 0
    nutrition_logged = nutrition_response.meal_count > 0
    water_logged = water_count > 0
    recovery_logged = recovery is not None
    activity_logged = activity is not None
    
    # Workout is only required if planned is True. Since planned is None, workout is None and excluded from total.
    completed_count = sum([weight_logged, nutrition_logged, water_logged, recovery_logged, activity_logged])
    total_count = 5  # weight, nutrition, water, recovery, activity
    
    completion_schema = TodayCompletionResponse(
        date=date,
        items=TodayCompletionItems(
            weight=weight_logged,
            nutrition=nutrition_logged,
            workout=None,
            water=water_logged,
            recovery=recovery_logged,
            activity=activity_logged,
        ),
        completed_count=completed_count,
        total_count=total_count,
        completion_percent=Decimal(completed_count) / Decimal(total_count) * Decimal("100") if total_count > 0 else Decimal("0"),
    )

    return TodayResponse(
        date=date,
        profile=profile_schema,
        body=body_schema,
        nutrition=nutrition_response,
        water=water_schema,
        workout=workout_schema,
        recovery=rec_resp,
        activity=act_resp,
        completion=completion_schema,
    )


@router.get("/{date}/completion", response_model=TodayCompletionResponse)
def get_daily_completion(date: datetime.date, db: Session = Depends(get_db)):
    """
    Returns only the daily completion checklist.
    """
    weight_logged = db.execute(select(func.count(WeightEntry.id)).where(WeightEntry.date == date)).scalar() > 0
    nutrition_logged = db.execute(select(func.count(Meal.id)).where(Meal.date == date)).scalar() > 0
    water_logged = db.execute(select(func.count(WaterLog.id)).where(WaterLog.date == date)).scalar() > 0
    recovery_logged = db.execute(select(RecoveryLog).where(RecoveryLog.date == date)).scalar_one_or_none() is not None
    activity_logged = db.execute(select(ActivityLog).where(ActivityLog.date == date)).scalar_one_or_none() is not None
    
    completed_count = sum([weight_logged, nutrition_logged, water_logged, recovery_logged, activity_logged])
    total_count = 5
    
    return TodayCompletionResponse(
        date=date,
        items=TodayCompletionItems(
            weight=weight_logged,
            nutrition=nutrition_logged,
            workout=None,
            water=water_logged,
            recovery=recovery_logged,
            activity=activity_logged,
        ),
        completed_count=completed_count,
        total_count=total_count,
        completion_percent=(Decimal(completed_count) / Decimal(total_count) * Decimal("100")).quantize(Decimal("0.01")),
    )


@router.put("/{date}/check-in")
def daily_check_in(
    date: datetime.date,
    payload: DailyCheckInRequest,
    db: Session = Depends(get_db),
):
    """
    Atomic daily check-in. Updates weight, water, recovery, and activity in one transaction.
    """
    try:
        # 1. Weight
        if payload.weight_kg is not None:
            w_entry = WeightEntry(date=date, weight_kg=payload.weight_kg)
            db.add(w_entry)
            
        # 2. Water
        if payload.water_amount_ml is not None:
            wa_entry = WaterLog(date=date, amount_ml=payload.water_amount_ml)
            db.add(wa_entry)
            
        # 3. Recovery
        has_recovery = any([
            payload.sleep_duration_minutes is not None,
            payload.sleep_quality is not None,
            payload.energy_score is not None,
            payload.soreness_score is not None,
            payload.stress_score is not None,
            payload.mood_score is not None,
            payload.recovery_notes is not None,
        ])
        
        if has_recovery:
            rec = db.execute(select(RecoveryLog).where(RecoveryLog.date == date)).scalar_one_or_none()
            if not rec:
                rec = RecoveryLog(date=date)
                db.add(rec)
            
            if payload.sleep_duration_minutes is not None: rec.sleep_duration_minutes = payload.sleep_duration_minutes
            if payload.sleep_quality is not None: rec.sleep_quality = payload.sleep_quality
            if payload.energy_score is not None: rec.energy_score = payload.energy_score
            if payload.soreness_score is not None: rec.soreness_score = payload.soreness_score
            if payload.stress_score is not None: rec.stress_score = payload.stress_score
            if payload.mood_score is not None: rec.mood_score = payload.mood_score
            if payload.recovery_notes is not None: rec.notes = payload.recovery_notes
            
        # 4. Activity
        has_activity = any([
            payload.steps is not None,
            payload.active_minutes is not None,
            payload.activity_source is not None,
        ])
        
        if has_activity:
            act = db.execute(select(ActivityLog).where(ActivityLog.date == date)).scalar_one_or_none()
            if not act:
                act = ActivityLog(date=date)
                db.add(act)
                
            if payload.steps is not None: act.steps = payload.steps
            if payload.active_minutes is not None: act.active_minutes = payload.active_minutes
            if payload.activity_source is not None: act.source = payload.activity_source
            
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
        
    return {"message": "Check-in successful", "date": date}
