"""
Pydantic v2 schemas for the Exercise Category and Exercise Library APIs.
"""
from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ExerciseTypeEnum(str, Enum):
    weighted = "weighted"
    bodyweight = "bodyweight"
    bodyweight_weighted = "bodyweight_weighted"
    timed = "timed"
    cardio = "cardio"


# ── Exercise Category Schemas ──────────────────────────────────────────────────

class ExerciseCategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


# ── Exercise Schemas ───────────────────────────────────────────────────────────

class ExerciseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: Optional[int] = None
    name: str
    exercise_type: ExerciseTypeEnum
    is_unilateral: bool
    default_rest_seconds: Optional[int] = None
    instructions: Optional[str] = None
    # Populated via explicit DTO construction — never via ORM attribute mutation.
    category_name: Optional[str] = None

    @classmethod
    def from_orm_with_category(cls, exercise) -> "ExerciseResponse":
        """
        Build response DTO explicitly, resolving category_name from the
        joined category relationship without mutating the ORM object.
        """
        return cls(
            id=exercise.id,
            category_id=exercise.category_id,
            name=exercise.name,
            exercise_type=exercise.exercise_type,
            is_unilateral=exercise.is_unilateral,
            default_rest_seconds=exercise.default_rest_seconds,
            instructions=exercise.instructions,
            category_name=exercise.category.name if exercise.category else None,
        )
