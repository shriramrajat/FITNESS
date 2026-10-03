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


class ExerciseCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Exercise name (trimmed, required)")
    category_id: int = Field(..., description="Valid Exercise Category ID")
    exercise_type: ExerciseTypeEnum = Field(..., description="Type of exercise (weighted, bodyweight, etc.)")
    is_unilateral: bool = Field(False, description="Whether the exercise is unilateral")
    default_rest_seconds: Optional[int] = Field(None, ge=0, le=3600, description="Default rest time in seconds")
    instructions: Optional[str] = Field(None, max_length=2000, description="Optional description / instructions")

    @model_validator(mode="before")
    @classmethod
    def validate_name_not_blank(cls, data):
        if isinstance(data, dict):
            name = data.get("name")
            if isinstance(name, str):
                trimmed = name.strip()
                if not trimmed:
                    raise ValueError("Exercise name cannot be blank or whitespace only")
                data["name"] = trimmed
            instructions = data.get("instructions")
            if isinstance(instructions, str):
                data["instructions"] = instructions.strip() or None
        return data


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


class ExerciseUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    category_id: Optional[int] = None
    exercise_type: Optional[ExerciseTypeEnum] = None
    is_unilateral: Optional[bool] = None
    default_rest_seconds: Optional[int] = Field(None, ge=0, le=3600)
    instructions: Optional[str] = Field(None, max_length=2000)

    @model_validator(mode="before")
    @classmethod
    def validate_fields(cls, data):
        if isinstance(data, dict):
            name = data.get("name")
            if isinstance(name, str):
                trimmed = name.strip()
                if not trimmed:
                    raise ValueError("Exercise name cannot be blank")
                data["name"] = trimmed
            instructions = data.get("instructions")
            if isinstance(instructions, str):
                data["instructions"] = instructions.strip() or None
        return data

