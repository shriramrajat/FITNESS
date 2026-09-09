"""
Daily Health Summary router.

Endpoint:
  GET /api/health/daily?date=YYYY-MM-DD

Returns a combined view of recovery, water, and activity for a single date.
Does NOT include nutrition, workouts, weight, or other domains.
"""
import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.activity import ActivityLog, WaterLog
from app.models.profile import Profile
from app.models.recovery import RecoveryLog
from app.schemas.health import (
    ActivityResponse,
    DailyHealthResponse,
    RecoveryResponse,
    WaterSummary,
)

router = APIRouter()


def _recovery_to_response(rec: RecoveryLog) -> RecoveryResponse:
    d = rec.date if isinstance(rec.date, datetime.date) else rec.date.date()
    return RecoveryResponse(
        id=rec.id, date=d,
        sleep_duration_minutes=rec.sleep_duration_minutes,
        sleep_quality=rec.sleep_quality,
        energy_score=rec.energy_score,
        soreness_score=rec.soreness_score,
        stress_score=rec.stress_score,
        mood_score=rec.mood_score,
        notes=rec.notes,
        logged_at=rec.logged_at,
    )


def _activity_to_response(rec: ActivityLog) -> ActivityResponse:
    d = rec.date if isinstance(rec.date, datetime.date) else rec.date.date()
    return ActivityResponse(
        id=rec.id, date=d,
        steps=rec.steps, active_minutes=rec.active_minutes,
        source=rec.source, logged_at=rec.logged_at,
    )


@router.get("/daily", response_model=DailyHealthResponse)
def get_daily_health(
    date: datetime.date = Query(..., description="Local calendar date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    # Recovery
    rec = db.execute(
        select(RecoveryLog).where(RecoveryLog.date == date)
    ).scalar_one_or_none()

    # Water
    total_water: int = db.execute(
        select(func.coalesce(func.sum(WaterLog.amount_ml), 0)).where(WaterLog.date == date)
    ).scalar() or 0

    entry_count: int = db.execute(
        select(func.count(WaterLog.id)).where(WaterLog.date == date)
    ).scalar() or 0

    profile = db.get(Profile, 1)
    water_target = profile.daily_water_target_ml if profile else None
    remaining_water = (water_target - total_water) if water_target is not None else None

    # Activity
    act = db.execute(
        select(ActivityLog).where(ActivityLog.date == date)
    ).scalar_one_or_none()

    return DailyHealthResponse(
        date=date,
        recovery=_recovery_to_response(rec) if rec else None,
        water=WaterSummary(
            total_water_ml=total_water,
            entry_count=entry_count,
            target_ml=water_target,
            remaining_ml=remaining_water,
        ),
        activity=_activity_to_response(act) if act else None,
    )
