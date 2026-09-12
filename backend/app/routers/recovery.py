"""
Recovery router.

Endpoints:
  PUT /api/recovery/{date}  — upsert (create → 201, update → 200)
  GET /api/recovery/{date}  — read single record
  GET /api/recovery         — list with optional date-range filter
"""
import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.recovery import RecoveryLog
from app.schemas.health import RecoveryResponse, RecoveryUpsert

router = APIRouter()


def _parse_date(date_str: str) -> datetime.date:
    """Parse YYYY-MM-DD string; raise 422 on bad format."""
    try:
        return datetime.date.fromisoformat(date_str)
    except ValueError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            f"Invalid date format: '{date_str}'. Expected YYYY-MM-DD.")


def _to_response(rec: RecoveryLog) -> RecoveryResponse:
    d = rec.date if isinstance(rec.date, datetime.date) else rec.date.date()
    return RecoveryResponse(
        id=rec.id,
        date=d,
        sleep_duration_minutes=rec.sleep_duration_minutes,
        sleep_quality=rec.sleep_quality,
        energy_score=rec.energy_score,
        soreness_score=rec.soreness_score,
        stress_score=rec.stress_score,
        mood_score=rec.mood_score,
        notes=rec.notes,
        logged_at=rec.logged_at,
    )


# ─────────────────────────────────────────────────────────────────────────────

from sqlalchemy import func, select

@router.put("/{date}", response_model=RecoveryResponse)
def upsert_recovery(date: str, payload: RecoveryUpsert, response: Response, db: Session = Depends(get_db)):
    target_date = _parse_date(date)

    existing = db.execute(
        select(RecoveryLog).where(RecoveryLog.date == target_date)
    ).scalar_one_or_none()

    if existing is None:
        rec = RecoveryLog(date=target_date, **payload.model_dump(exclude_unset=True))
        db.add(rec)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT,
                                "A recovery record for this date already exists.")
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


@router.get("/{date}", response_model=RecoveryResponse)
def get_recovery(date: str, db: Session = Depends(get_db)):
    target_date = _parse_date(date)
    rec = db.execute(
        select(RecoveryLog).where(RecoveryLog.date == target_date)
    ).scalar_one_or_none()
    if not rec:
        raise HTTPException(status.HTTP_404_NOT_FOUND,
                            f"No recovery record for {date}.")
    return _to_response(rec)


@router.get("", response_model=list[RecoveryResponse])
def list_recovery(
    start_date: Optional[datetime.date] = Query(None, description="Start date inclusive"),
    end_date: Optional[datetime.date] = Query(None, description="End date inclusive"),
    db: Session = Depends(get_db),
):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            "start_date must not be after end_date.")

    stmt = select(RecoveryLog).order_by(RecoveryLog.date.desc())
    if start_date:
        stmt = stmt.where(RecoveryLog.date >= start_date)
    if end_date:
        stmt = stmt.where(RecoveryLog.date <= end_date)

    records = db.execute(stmt).scalars().all()
    return [_to_response(r) for r in records]
