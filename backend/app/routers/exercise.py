"""
Exercise Library router — GET /api/exercise-categories and GET /api/exercises.
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.workout import Exercise, ExerciseCategory
from app.schemas.exercise import (
    ExerciseCategoryResponse,
    ExerciseCreate,
    ExerciseResponse,
    ExerciseTypeEnum,
    ExerciseUpdate,
)

router = APIRouter()

# ── GET /api/exercise-categories ───────────────────────────────────────────────

@router.get(
    "/exercise-categories",
    response_model=List[ExerciseCategoryResponse],
    summary="Get exercise categories",
    description="Returns all exercise categories ordered by name.",
)
def get_exercise_categories(db: Session = Depends(get_db)) -> List[ExerciseCategory]:
    # Order deterministically by name
    stmt = select(ExerciseCategory).order_by(ExerciseCategory.name)
    categories = db.execute(stmt).scalars().all()
    return list(categories)


# ── GET /api/exercises ─────────────────────────────────────────────────────────

@router.get(
    "/exercises",
    response_model=List[ExerciseResponse],
    summary="Get exercises",
    description="Returns all non-archived exercises, optionally filtered and searched. Ordered by name.",
)
def get_exercises(
    category_id: Optional[int] = Query(None, description="Filter by category ID"),
    exercise_type: Optional[ExerciseTypeEnum] = Query(None, description="Filter by exercise type"),
    search: Optional[str] = Query(None, description="Search by exercise name (case-insensitive)"),
    db: Session = Depends(get_db),
):
    # Only return non-archived
    stmt = select(Exercise).where(Exercise.is_archived == False).options(joinedload(Exercise.category))

    # Apply filters
    if category_id is not None:
        stmt = stmt.where(Exercise.category_id == category_id)
    if exercise_type is not None:
        stmt = stmt.where(Exercise.exercise_type == exercise_type.value)
    if search:
        # Case-insensitive partial search
        stmt = stmt.where(Exercise.name.ilike(f"%{search}%"))

    # Order deterministically by name
    stmt = stmt.order_by(Exercise.name)
    
    exercises = db.execute(stmt).scalars().all()
    return [ExerciseResponse.from_orm_with_category(ex) for ex in exercises]


# ── GET /api/exercises/{exercise_id} ───────────────────────────────────────────

@router.get(
    "/exercises/{exercise_id}",
    response_model=ExerciseResponse,
    summary="Get single exercise",
    description="Returns a specific exercise by ID, if it exists and is not archived.",
)
def get_exercise(exercise_id: int, db: Session = Depends(get_db)):
    stmt = select(Exercise).where(
        Exercise.id == exercise_id,
        Exercise.is_archived == False
    ).options(joinedload(Exercise.category))
    
    ex = db.execute(stmt).scalar_one_or_none()
    
    if ex is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exercise not found or is archived.",
        )
        
    return ExerciseResponse.from_orm_with_category(ex)


# ── POST /api/exercises ────────────────────────────────────────────────────────

@router.post(
    "/exercises",
    response_model=ExerciseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create custom exercise",
    description="Creates a new exercise record in the library.",
)
def create_exercise(payload: ExerciseCreate, db: Session = Depends(get_db)):
    # 1. Verify category exists
    cat_stmt = select(ExerciseCategory).where(ExerciseCategory.id == payload.category_id)
    cat = db.execute(cat_stmt).scalar_one_or_none()
    if cat is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Exercise category with ID {payload.category_id} does not exist.",
        )

    # 2. Check for case-insensitive duplicate name
    dup_stmt = select(Exercise).where(Exercise.name.ilike(payload.name))
    existing = db.execute(dup_stmt).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"An exercise named '{payload.name}' already exists.",
        )

    # 3. Create exercise
    ex = Exercise(
        name=payload.name,
        category_id=payload.category_id,
        exercise_type=payload.exercise_type.value,
        is_unilateral=payload.is_unilateral,
        default_rest_seconds=payload.default_rest_seconds,
        instructions=payload.instructions,
    )
    db.add(ex)
    db.commit()
    db.refresh(ex)

    # Re-query with category joined for DTO construction
    ex_with_cat = db.execute(
        select(Exercise).where(Exercise.id == ex.id).options(joinedload(Exercise.category))
    ).scalar_one()

    return ExerciseResponse.from_orm_with_category(ex_with_cat)


# ── PUT /api/exercises/{exercise_id} ───────────────────────────────────────────

@router.put(
    "/exercises/{exercise_id}",
    response_model=ExerciseResponse,
    summary="Update exercise details",
    description="Updates an existing exercise record.",
)
def update_exercise(exercise_id: int, payload: ExerciseUpdate, db: Session = Depends(get_db)):
    ex = db.get(Exercise, exercise_id)
    if ex is None or ex.is_archived:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exercise not found or is archived.",
        )

    updates = payload.model_dump(exclude_unset=True)
    if "category_id" in updates and updates["category_id"] is not None:
        cat_stmt = select(ExerciseCategory).where(ExerciseCategory.id == updates["category_id"])
        cat = db.execute(cat_stmt).scalar_one_or_none()
        if cat is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Exercise category with ID {updates['category_id']} does not exist.",
            )

    if "name" in updates and updates["name"]:
        dup_stmt = select(Exercise).where(Exercise.name.ilike(updates["name"]), Exercise.id != exercise_id)
        existing = db.execute(dup_stmt).scalar_one_or_none()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"An exercise named '{updates['name']}' already exists.",
            )

    for key, value in updates.items():
        if key == "exercise_type" and value is not None:
            setattr(ex, key, value.value if hasattr(value, "value") else value)
        else:
            setattr(ex, key, value)

    db.commit()
    db.refresh(ex)

    ex_with_cat = db.execute(
        select(Exercise).where(Exercise.id == ex.id).options(joinedload(Exercise.category))
    ).scalar_one()

    return ExerciseResponse.from_orm_with_category(ex_with_cat)


# ── DELETE /api/exercises/{exercise_id} ────────────────────────────────────────

@router.delete(
    "/exercises/{exercise_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Archive exercise",
    description="Soft-deletes an exercise by setting is_archived=True.",
)
def delete_exercise(exercise_id: int, db: Session = Depends(get_db)):
    ex = db.get(Exercise, exercise_id)
    if ex is None or ex.is_archived:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Exercise not found.",
        )

    ex.is_archived = True
    db.commit()
    return None

