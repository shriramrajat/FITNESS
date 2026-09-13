"""
Workout template Pydantic schemas.
"""
from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.exercise import ExerciseResponse


class WorkoutTemplateItemBase(BaseModel):
    exercise_id: int = Field(..., gt=0, description="Exercise ID")
    position: int = Field(..., gt=0, description="1-indexed position")
    sets: Optional[int] = Field(1, ge=1, description="Target sets")
    reps: Optional[int] = Field(None, gt=0, description="Target reps")
    duration_seconds: Optional[int] = Field(None, gt=0, description="Target duration in seconds")
    instruction: Optional[str] = Field(None, max_length=255, description="Short execution instruction")
    notes: Optional[str] = Field(None, max_length=500, description="Notes")

    @model_validator(mode="after")
    def validate_prescription(self):
        if self.reps is None and self.duration_seconds is None and not (self.instruction and self.instruction.strip()):
            raise ValueError("Template item must specify reps, duration_seconds, or an instruction.")
        return self


class WorkoutTemplateItemCreate(WorkoutTemplateItemBase):
    pass


class WorkoutTemplateItemUpdate(BaseModel):
    position: Optional[int] = Field(None, gt=0)
    sets: Optional[int] = Field(None, ge=1)
    reps: Optional[int] = Field(None, gt=0)
    duration_seconds: Optional[int] = Field(None, gt=0)
    instruction: Optional[str] = Field(None, max_length=255)
    notes: Optional[str] = Field(None, max_length=500)


class WorkoutTemplateItemResponse(WorkoutTemplateItemBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    template_id: int
    exercise: Optional[ExerciseResponse] = None


class WorkoutTemplateBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Template name")
    template_type: Literal["warmup", "cooldown"] = Field(..., description="Template type: warmup or cooldown")
    description: Optional[str] = Field(None, max_length=500, description="Template description")
    is_active: bool = Field(True, description="Active status")

    @model_validator(mode="after")
    def validate_name(self):
        if not self.name or not self.name.strip():
            raise ValueError("Template name cannot be blank.")
        self.name = self.name.strip()
        return self


class WorkoutTemplateCreate(WorkoutTemplateBase):
    items: Optional[List[WorkoutTemplateItemCreate]] = None


class WorkoutTemplateUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    template_type: Optional[Literal["warmup", "cooldown"]] = None
    description: Optional[str] = Field(None, max_length=500)
    is_active: Optional[bool] = None

    @model_validator(mode="after")
    def validate_name(self):
        if self.name is not None:
            if not self.name.strip():
                raise ValueError("Template name cannot be blank.")
            self.name = self.name.strip()
        return self


class WorkoutTemplateResponse(WorkoutTemplateBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    is_system: bool = False
    created_at: datetime
    updated_at: datetime
    items: List[WorkoutTemplateItemResponse] = []


class WorkoutTemplateReorderItem(BaseModel):
    item_id: int = Field(..., gt=0)
    position: int = Field(..., gt=0)


class WorkoutTemplateReorderRequest(BaseModel):
    items: List[WorkoutTemplateReorderItem]
