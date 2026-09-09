"""
Water router.

Endpoints:
  POST /api/water                — log a water event
  GET  /api/water?date=YYYY-MM-DD  — list events for a day
  DELETE /api/water/{id}        — delete a specific event
  GET  /api/water/daily?date=YYYY-MM-DD — daily total + target
"""
import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.activity import WaterLog
from app.models.profile import Profile
from app.schemas.health import WaterDailyResponse, WaterLogCreate, WaterLogResponse

router = APIRouter()


def _to_response(w: WaterLog) -> WaterLogResponse:
    d = w.date if isinstance(w.date, datetime.date) else w.date.date()
    return WaterLogResponse(id=w.id, date=d, amount_ml=w.amount_ml, logged_at=w.logged_at)


# ─────────────────────────────────────────────────────────────────────────────

@router.post("", response_model=WaterLogResponse, status_code=status.HTTP_201_CREATED)
def log_water(payload: WaterLogCreate, db: Session = Depends(get_db)):
    entry = WaterLog(date=payload.date, amount_ml=payload.amount_ml)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return _to_response(entry)


@router.get("/daily", response_model=WaterDailyResponse)
def get_daily_water(
    date: datetime.date = Query(..., description="Local calendar date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    total: int = db.execute(
        select(func.coalesce(func.sum(WaterLog.amount_ml), 0)).where(WaterLog.date == date)
    ).scalar() or 0

    count: int = db.execute(
        select(func.count(WaterLog.id)).where(WaterLog.date == date)
    ).scalar() or 0

    profile = db.get(Profile, 1)
    target = profile.daily_water_target_ml if profile else None
    remaining = (target - total) if target is not None else None

    return WaterDailyResponse(
        date=date,
        total_water_ml=total,
        entry_count=count,
        daily_water_target_ml=target,
        remaining_water_ml=remaining,
    )


@router.get("", response_model=List[WaterLogResponse])
def list_water(
    date: Optional[datetime.date] = Query(None, description="Filter by local date"),
    db: Session = Depends(get_db),
):
    stmt = select(WaterLog).order_by(WaterLog.logged_at)
    if date is not None:
        stmt = stmt.where(WaterLog.date == date)
    return [_to_response(w) for w in db.execute(stmt).scalars().all()]


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_water(entry_id: int, db: Session = Depends(get_db)):
    entry = db.get(WaterLog, entry_id)
    if not entry:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Water log entry not found.")
    db.delete(entry)
    db.commit()
