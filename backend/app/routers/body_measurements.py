"""
Body Measurements router.

Endpoints:
  POST /api/body-measurements
  GET  /api/body-measurements
  GET  /api/body-measurements/{id}
  PUT  /api/body-measurements/{id}
  DELETE /api/body-measurements/{id}
"""
import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.body import BodyMeasurement
from app.schemas.progress import (
    BodyMeasurementCreate,
    BodyMeasurementResponse,
    BodyMeasurementUpdate,
)

router = APIRouter()


def _to_response(m: BodyMeasurement) -> BodyMeasurementResponse:
    d = m.date if isinstance(m.date, datetime.date) else m.date.date()
    return BodyMeasurementResponse(
        id=m.id,
        date=d,
        waist_cm=m.waist_cm,
        chest_cm=m.chest_cm,
        hips_cm=m.hips_cm,
        left_arm_cm=m.left_arm_cm,
        right_arm_cm=m.right_arm_cm,
        left_thigh_cm=m.left_thigh_cm,
        right_thigh_cm=m.right_thigh_cm,
        neck_cm=m.neck_cm,
        notes=m.notes,
        logged_at=m.logged_at,
    )


# ─────────────────────────────────────────────────────────────────────────────

@router.post("", response_model=BodyMeasurementResponse, status_code=status.HTTP_201_CREATED)
def log_measurement(payload: BodyMeasurementCreate, db: Session = Depends(get_db)):
    kwargs = payload.model_dump(exclude_unset=True)
    entry = BodyMeasurement(**kwargs)
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return _to_response(entry)


@router.get("", response_model=List[BodyMeasurementResponse])
def list_measurements(
    start_date: Optional[datetime.date] = Query(None),
    end_date: Optional[datetime.date] = Query(None),
    db: Session = Depends(get_db),
):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "start_date must not be after end_date.")

    stmt = select(BodyMeasurement).order_by(BodyMeasurement.date.desc(), BodyMeasurement.logged_at.desc())

    if start_date:
        stmt = stmt.where(BodyMeasurement.date >= start_date)
    if end_date:
        stmt = stmt.where(BodyMeasurement.date <= end_date)

    return [_to_response(m) for m in db.execute(stmt).scalars().all()]


@router.get("/{entry_id}", response_model=BodyMeasurementResponse)
def get_measurement(entry_id: int, db: Session = Depends(get_db)):
    entry = db.get(BodyMeasurement, entry_id)
    if not entry:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Measurement entry not found.")
    return _to_response(entry)


@router.put("/{entry_id}", response_model=BodyMeasurementResponse)
def update_measurement(entry_id: int, payload: BodyMeasurementUpdate, db: Session = Depends(get_db)):
    entry = db.get(BodyMeasurement, entry_id)
    if not entry:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Measurement entry not found.")

    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(entry, k, v)
        
    db.commit()
    db.refresh(entry)
    return _to_response(entry)


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_measurement(entry_id: int, db: Session = Depends(get_db)):
    entry = db.get(BodyMeasurement, entry_id)
    if not entry:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Measurement entry not found.")
    
    db.delete(entry)
    db.commit()
