"""
Weight Tracking router.

Endpoints:
  POST /api/weight
  GET  /api/weight/daily?date=
  GET  /api/weight/history
  GET  /api/weight
  GET  /api/weight/{id}
  PUT  /api/weight/{id}
  DELETE /api/weight/{id}
"""
import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.body import WeightEntry
from app.schemas.progress import (
    CanonicalWeightResponse,
    DailyWeightHistoryResponse,
    WeightEntryCreate,
    WeightEntryResponse,
    WeightEntryUpdate,
)

router = APIRouter()


def _to_response(w: WeightEntry) -> WeightEntryResponse:
    d = w.date if isinstance(w.date, datetime.date) else w.date.date()
    return WeightEntryResponse(
        id=w.id,
        date=d,
        weight_kg=w.weight_kg,
        logged_at=w.logged_at,
        notes=w.notes,
    )


# ─────────────────────────────────────────────────────────────────────────────

@router.post("", response_model=WeightEntryResponse, status_code=status.HTTP_201_CREATED)
def log_weight(payload: WeightEntryCreate, db: Session = Depends(get_db)):
    kwargs = payload.model_dump(exclude_unset=True)
    entry = WeightEntry(**kwargs)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return _to_response(entry)


# Static route /daily before /{id}
@router.get("/daily", response_model=CanonicalWeightResponse)
def get_canonical_daily_weight(
    date: datetime.date = Query(..., description="Local calendar date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """
    Returns the canonical daily weight (earliest logged_at on the specified date).
    """
    # Earliest entry on that date
    canonical = db.execute(
        select(WeightEntry)
        .where(WeightEntry.date == date)
        .order_by(WeightEntry.logged_at.asc(), WeightEntry.id.asc())
        .limit(1)
    ).scalar_one_or_none()

    if not canonical:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"No weight entry for {date}.")

    count = db.execute(
        select(func.count(WeightEntry.id)).where(WeightEntry.date == date)
    ).scalar() or 0

    return CanonicalWeightResponse(
        date=date,
        canonical_weight_kg=canonical.weight_kg,
        entry_count=count,
    )


# Static route /history before /{id}
@router.get("/history", response_model=List[DailyWeightHistoryResponse])
def get_weight_history(
    start_date: Optional[datetime.date] = Query(None),
    end_date: Optional[datetime.date] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Returns the canonical daily weights across a period.
    Only the earliest reading per day is included.
    """
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "start_date must not be after end_date.")

    # Find minimum logged_at per date
    subq_min_time = select(WeightEntry.date, func.min(WeightEntry.logged_at).label("min_logged")).group_by(WeightEntry.date)
    if start_date:
        subq_min_time = subq_min_time.where(WeightEntry.date >= start_date)
    if end_date:
        subq_min_time = subq_min_time.where(WeightEntry.date <= end_date)
    subq_min_time_aliased = subq_min_time.subquery()

    # Break ties on identical min_logged timestamp using min id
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

    return [
        DailyWeightHistoryResponse(
            date=w.date if isinstance(w.date, datetime.date) else w.date.date(),
            weight_kg=w.weight_kg
        )
        for w in entries
    ]


@router.get("", response_model=List[WeightEntryResponse])
def list_weight_entries(
    date: Optional[datetime.date] = Query(None),
    start_date: Optional[datetime.date] = Query(None),
    end_date: Optional[datetime.date] = Query(None),
    db: Session = Depends(get_db),
):
    """
    List raw weight entries. Returns all entries, not just canonical ones.
    """
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "start_date must not be after end_date.")

    stmt = select(WeightEntry).order_by(WeightEntry.date.desc(), WeightEntry.logged_at.desc())

    if date:
        stmt = stmt.where(WeightEntry.date == date)
    if start_date:
        stmt = stmt.where(WeightEntry.date >= start_date)
    if end_date:
        stmt = stmt.where(WeightEntry.date <= end_date)

    return [_to_response(w) for w in db.execute(stmt).scalars().all()]


@router.get("/{entry_id}", response_model=WeightEntryResponse)
def get_weight(entry_id: int, db: Session = Depends(get_db)):
    entry = db.get(WeightEntry, entry_id)
    if not entry:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Weight entry not found.")
    return _to_response(entry)


@router.put("/{entry_id}", response_model=WeightEntryResponse)
def update_weight(entry_id: int, payload: WeightEntryUpdate, db: Session = Depends(get_db)):
    entry = db.get(WeightEntry, entry_id)
    if not entry:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Weight entry not found.")

    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(entry, k, v)
        
    db.commit()
    db.refresh(entry)
    return _to_response(entry)


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_weight(entry_id: int, db: Session = Depends(get_db)):
    entry = db.get(WeightEntry, entry_id)
    if not entry:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Weight entry not found.")
    
    db.delete(entry)
    db.commit()
