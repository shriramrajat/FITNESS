"""
Pydantic v2 schemas for the Exercise Category and Exercise Library APIs.
"""
from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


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
    
    # We optionally include category name if joined
    category_name: Optional[str] = None
