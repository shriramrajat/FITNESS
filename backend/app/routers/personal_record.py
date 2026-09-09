"""
Personal Record router.
"""
from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.workout import Exercise, PersonalRecord
from app.schemas.workout import PersonalRecordResponse
from app.services.pr_service import rebuild_prs_for_exercise

router = APIRouter()

@router.get("/personal-records", response_model=List[PersonalRecordResponse])
def get_all_personal_records(db: Session = Depends(get_db)):
    stmt = (
        select(PersonalRecord)
        .options(joinedload(PersonalRecord.exercise))
        .order_by(PersonalRecord.exercise_id, PersonalRecord.pr_type)
    )
    return db.execute(stmt).scalars().all()

@router.get("/personal-records/{exercise_id}", response_model=List[PersonalRecordResponse])
def get_personal_records_for_exercise(exercise_id: int, db: Session = Depends(get_db)):
    stmt = (
        select(PersonalRecord)
        .where(PersonalRecord.exercise_id == exercise_id)
        .options(joinedload(PersonalRecord.exercise))
        .order_by(PersonalRecord.pr_type)
    )
    return db.execute(stmt).scalars().all()

@router.post("/personal-records/rebuild", status_code=status.HTTP_204_NO_CONTENT)
def rebuild_all_personal_records(db: Session = Depends(get_db)):
    """
    Admin/Dev endpoint: completely rebuilds PRs for all exercises from workout_set data.
    """
    exercises = db.execute(select(Exercise.id)).scalars().all()
    for ex_id in exercises:
        rebuild_prs_for_exercise(db, ex_id)
    db.commit()
