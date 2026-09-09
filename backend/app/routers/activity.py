"""
Activity router.

Endpoints:
  PUT /api/activity/{date}  — upsert (create → 201, update → 200)
  GET /api/activity/{date}  — read single record
  GET /api/activity         — list with optional date-range filter
"""
import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.activity import ActivityLog
from app.schemas.health import ActivityResponse, ActivityUpsert

router = APIRouter()


def _parse_date(date_str: str) -> datetime.date:
    try:
        return datetime.date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            f"Invalid date format: '{date_str}'. Expected YYYY-MM-DD.")


def _to_response(rec: ActivityLog) -> ActivityResponse:
    d = rec.date if isinstance(rec.date, datetime.date) else rec.date.date()
    return ActivityResponse(
        id=rec.id,
        date=d,
        steps=rec.steps,
        active_minutes=rec.active_minutes,
        source=rec.source,
        logged_at=rec.logged_at,
    )


# ─────────────────────────────────────────────────────────────────────────────

@router.put("/{date}", response_model=ActivityResponse)
def upsert_activity(date: str, payload: ActivityUpsert, response: Response, db: Session = Depends(get_db)):
    target_date = _parse_date(date)

    existing = db.execute(
        select(ActivityLog).where(ActivityLog.date == target_date)
    ).scalar_one_or_none()

    if existing is None:
        rec = ActivityLog(date=target_date, **payload.model_dump(exclude_unset=True))
        db.add(rec)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT,
                                "An activity record for this date already exists.")
        db.refresh(rec)
        response.status_code = status.HTTP_201_CREATED
    else:
        updates = payload.model_dump(exclude_unset=True)
        for key, value in updates.items():
            setattr(existing, key, value)
        db.commit()
        db.refresh(existing)
        rec = existing
        response.status_code = status.HTTP_200_OK

    return _to_response(rec)


@router.get("/{date}", response_model=ActivityResponse)
def get_activity(date: str, db: Session = Depends(get_db)):
    target_date = _parse_date(date)
    rec = db.execute(
        select(ActivityLog).where(ActivityLog.date == target_date)
    ).scalar_one_or_none()
    if not rec:
        raise HTTPException(status.HTTP_404_NOT_FOUND,
                            f"No activity record for {date}.")
    return _to_response(rec)


@router.get("", response_model=List[ActivityResponse])
def list_activity(
    start_date: Optional[datetime.date] = Query(None),
    end_date: Optional[datetime.date] = Query(None),
    db: Session = Depends(get_db),
):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            "start_date must not be after end_date.")

    stmt = select(ActivityLog).order_by(ActivityLog.date.desc())
    if start_date:
        stmt = stmt.where(ActivityLog.date >= start_date)
    if end_date:
        stmt = stmt.where(ActivityLog.date <= end_date)

    return [_to_response(r) for r in db.execute(stmt).scalars().all()]
