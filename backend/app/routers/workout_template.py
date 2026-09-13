"""
Workout Template router.
Endpoints for managing Warm-Up and Cooldown Templates and their items.
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.workout import Exercise, WorkoutPlan, WorkoutTemplate, WorkoutTemplateItem
from app.schemas.workout_template import (
    WorkoutTemplateCreate,
    WorkoutTemplateItemCreate,
    WorkoutTemplateItemResponse,
    WorkoutTemplateItemUpdate,
    WorkoutTemplateReorderRequest,
    WorkoutTemplateResponse,
    WorkoutTemplateUpdate,
)

router = APIRouter()


# ── GET /api/workout-templates ────────────────────────────────────────────────

@router.get("", response_model=List[WorkoutTemplateResponse])
def get_workout_templates(
    template_type: Optional[str] = Query(None, description="Filter by warmup or cooldown"),
    is_active: Optional[bool] = Query(True, description="Filter by active status"),
    db: Session = Depends(get_db),
):
    stmt = (
        select(WorkoutTemplate)
        .options(
            joinedload(WorkoutTemplate.items)
            .joinedload(WorkoutTemplateItem.exercise)
            .joinedload(Exercise.category)
        )
        .order_by(WorkoutTemplate.is_system.desc(), WorkoutTemplate.name)
    )

    if template_type:
        stmt = stmt.where(WorkoutTemplate.template_type == template_type)
    if is_active is not None:
        stmt = stmt.where(WorkoutTemplate.is_active == is_active)

    templates = db.execute(stmt).unique().scalars().all()
    return templates


# ── GET /api/workout-templates/{template_id} ─────────────────────────────────

@router.get("/{template_id}", response_model=WorkoutTemplateResponse)
def get_workout_template(template_id: int, db: Session = Depends(get_db)):
    stmt = (
        select(WorkoutTemplate)
        .where(WorkoutTemplate.id == template_id)
        .options(
            joinedload(WorkoutTemplate.items)
            .joinedload(WorkoutTemplateItem.exercise)
            .joinedload(Exercise.category)
        )
    )
    template = db.execute(stmt).unique().scalar_one_or_none()
    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout template not found")
    return template


# ── POST /api/workout-templates ───────────────────────────────────────────────

@router.post("", response_model=WorkoutTemplateResponse, status_code=status.HTTP_201_CREATED)
def create_workout_template(payload: WorkoutTemplateCreate, db: Session = Depends(get_db)):
    items_data = payload.items or []
    template_dict = payload.model_dump(exclude={"items"})
    
    template = WorkoutTemplate(**template_dict)
    db.add(template)
    db.flush()  # assign template.id

    for item_in in items_data:
        ex = db.get(Exercise, item_in.exercise_id)
        if not ex or ex.is_archived:
            db.rollback()
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Exercise ID {item_in.exercise_id} not found or is archived.",
            )
        item = WorkoutTemplateItem(template_id=template.id, **item_in.model_dump())
        db.add(item)

    db.commit()

    # Re-query with eager loading
    return get_workout_template(template.id, db)


# ── PUT /api/workout-templates/{template_id} ──────────────────────────────────

@router.put("/{template_id}", response_model=WorkoutTemplateResponse)
def update_workout_template(template_id: int, payload: WorkoutTemplateUpdate, db: Session = Depends(get_db)):
    template = db.get(WorkoutTemplate, template_id)
    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout template not found")

    for key, val in payload.model_dump(exclude_unset=True).items():
        setattr(template, key, val)

    db.commit()
    return get_workout_template(template_id, db)


# ── DELETE /api/workout-templates/{template_id} ──────────────────────────────

@router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout_template(template_id: int, db: Session = Depends(get_db)):
    template = db.get(WorkoutTemplate, template_id)
    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout template not found")

    if template.is_system:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "System foundation templates cannot be deleted.",
        )

    # Soft delete / archive to avoid breaking referencing WorkoutPlans
    template.is_active = False
    db.commit()


# ── POST /api/workout-templates/{template_id}/items ───────────────────────────

@router.post("/{template_id}/items", response_model=WorkoutTemplateItemResponse, status_code=status.HTTP_201_CREATED)
def add_template_item(template_id: int, payload: WorkoutTemplateItemCreate, db: Session = Depends(get_db)):
    template = db.get(WorkoutTemplate, template_id)
    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout template not found")

    ex = db.get(Exercise, payload.exercise_id)
    if not ex or ex.is_archived:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Exercise not found or is archived.")

    item = WorkoutTemplateItem(template_id=template_id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)

    # Eager load exercise for response
    return db.execute(
        select(WorkoutTemplateItem)
        .where(WorkoutTemplateItem.id == item.id)
        .options(joinedload(WorkoutTemplateItem.exercise).joinedload(Exercise.category))
    ).scalar_one()


# ── PUT /api/workout-templates/{template_id}/items/{item_id} ─────────────────

@router.put("/{template_id}/items/{item_id}", response_model=WorkoutTemplateItemResponse)
def update_template_item(template_id: int, item_id: int, payload: WorkoutTemplateItemUpdate, db: Session = Depends(get_db)):
    item = db.get(WorkoutTemplateItem, item_id)
    if not item or item.template_id != template_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template item not found")

    for key, val in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, val)

    db.commit()
    db.refresh(item)

    return db.execute(
        select(WorkoutTemplateItem)
        .where(WorkoutTemplateItem.id == item.id)
        .options(joinedload(WorkoutTemplateItem.exercise).joinedload(Exercise.category))
    ).scalar_one()


# ── DELETE /api/workout-templates/{template_id}/items/{item_id} ──────────────

@router.delete("/{template_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template_item(template_id: int, item_id: int, db: Session = Depends(get_db)):
    item = db.get(WorkoutTemplateItem, item_id)
    if not item or item.template_id != template_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template item not found")

    db.delete(item)
    db.commit()


# ── PUT /api/workout-templates/{template_id}/reorder ─────────────────────────

@router.put("/{template_id}/reorder", response_model=WorkoutTemplateResponse)
def reorder_template_items(template_id: int, payload: WorkoutTemplateReorderRequest, db: Session = Depends(get_db)):
    template = db.get(WorkoutTemplate, template_id)
    if not template:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout template not found")

    item_map = {item.id: item for item in template.items}
    for item_req in payload.items:
        if item_req.item_id in item_map:
            item_map[item_req.item_id].position = item_req.position

    db.commit()
    return get_workout_template(template_id, db)
