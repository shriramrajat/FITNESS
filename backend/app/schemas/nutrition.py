"""
Pydantic v2 schemas for the Nutrition domain.

Covers: Food, Meal, MealItem, QuickMeal, QuickMealItem, DailyNutrition.
"""
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


# ── Enums ─────────────────────────────────────────────────────────────────────

class MealTypeEnum(str, Enum):
    breakfast = "breakfast"
    lunch = "lunch"
    dinner = "dinner"
    snack = "snack"
    pre_workout = "pre_workout"
    post_workout = "post_workout"


# ── Food ──────────────────────────────────────────────────────────────────────

class FoodCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150, description="Food name")
    brand: Optional[str] = Field(None, max_length=100)
    serving_size_g: Decimal = Field(..., gt=0, description="Default serving size in grams")
    serving_description: Optional[str] = Field(None, max_length=50)
    # Per-100g macros
    calories_per_100g: Decimal = Field(..., ge=0, le=9999)
    protein_per_100g: Decimal = Field(..., ge=0, le=100)
    carbs_per_100g: Decimal = Field(..., ge=0, le=100)
    fat_per_100g: Decimal = Field(..., ge=0, le=100)
    fiber_per_100g: Optional[Decimal] = Field(None, ge=0, le=100)
    is_favourite: bool = False


class FoodUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=150)
    brand: Optional[str] = Field(None, max_length=100)
    serving_size_g: Optional[Decimal] = Field(None, gt=0)
    serving_description: Optional[str] = Field(None, max_length=50)
    calories_per_100g: Optional[Decimal] = Field(None, ge=0, le=9999)
    protein_per_100g: Optional[Decimal] = Field(None, ge=0, le=100)
    carbs_per_100g: Optional[Decimal] = Field(None, ge=0, le=100)
    fat_per_100g: Optional[Decimal] = Field(None, ge=0, le=100)
    fiber_per_100g: Optional[Decimal] = Field(None, ge=0, le=100)
    is_favourite: Optional[bool] = None
    is_archived: Optional[bool] = None


class FoodResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    brand: Optional[str] = None
    serving_size_g: Decimal
    serving_description: Optional[str] = None
    calories_per_100g: Decimal
    protein_per_100g: Decimal
    carbs_per_100g: Decimal
    fat_per_100g: Decimal
    fiber_per_100g: Optional[Decimal] = None
    is_favourite: bool
    is_archived: bool
    created_at: datetime


# ── Meal Item (appears in Meal responses) ─────────────────────────────────────

class MealItemCreate(BaseModel):
    food_id: Optional[int] = Field(None, description="Food library item ID")
    quantity_g: Optional[Decimal] = Field(None, gt=0, description="Quantity in grams (required if food_id provided)")
    
    # Direct macro fields (required if food_id is None)
    calories: Optional[Decimal] = Field(None, ge=0, le=9999, description="Direct calories (required if food_id is None)")
    protein_g: Optional[Decimal] = Field(None, ge=0, le=500, description="Direct protein in grams (required if food_id is None)")
    carbs_g: Optional[Decimal] = Field(None, ge=0, le=500, description="Direct carbs in grams (required if food_id is None)")
    fat_g: Optional[Decimal] = Field(None, ge=0, le=500, description="Direct fat in grams (required if food_id is None)")
    fiber_g: Optional[Decimal] = Field(None, ge=0, le=500, description="Direct fiber in grams (optional)")

    @model_validator(mode="after")
    def validate_payload_mode(self) -> "MealItemCreate":
        if self.food_id is not None:
            if self.quantity_g is None or self.quantity_g <= 0:
                raise ValueError("quantity_g > 0 is required when food_id is provided")
            if any(x is not None for x in [self.calories, self.protein_g, self.carbs_g, self.fat_g, self.fiber_g]):
                raise ValueError("Manual macro fields cannot be provided when food_id is specified")
        else:
            if self.calories is None or self.protein_g is None or self.carbs_g is None or self.fat_g is None:
                raise ValueError("calories, protein_g, carbs_g, and fat_g are all required when food_id is None")
            if self.quantity_g is None:
                self.quantity_g = Decimal("1.0")
        return self



class MealItemUpdate(BaseModel):
    quantity_g: Decimal = Field(..., gt=0, description="Updated quantity in grams")


class MealItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    meal_id: int
    food_id: Optional[int] = None
    food_name: Optional[str] = None       # resolved from food relationship
    quantity_g: Decimal
    snapshot_calories: Decimal
    snapshot_protein_g: Decimal
    snapshot_carbs_g: Decimal
    snapshot_fat_g: Decimal
    snapshot_fiber_g: Optional[Decimal] = None
    logged_at: datetime


# ── Meal Totals (derived) ─────────────────────────────────────────────────────

class MealTotals(BaseModel):
    calories: Decimal = Decimal("0")
    protein_g: Decimal = Decimal("0")
    carbs_g: Decimal = Decimal("0")
    fat_g: Decimal = Decimal("0")
    fiber_g: Decimal = Decimal("0")


# ── Meal ─────────────────────────────────────────────────────────────────────

class MealCreate(BaseModel):
    date: date
    meal_type: MealTypeEnum
    name: Optional[str] = Field(None, max_length=100)


class MealUpdate(BaseModel):
    date: Optional[date] = None
    meal_type: Optional[MealTypeEnum] = None
    name: Optional[str] = Field(None, max_length=100)


class MealResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    date: date
    meal_type: MealTypeEnum
    name: Optional[str] = None
    logged_at: datetime
    items: List[MealItemResponse] = []
    totals: MealTotals = MealTotals()


# ── Daily Nutrition ───────────────────────────────────────────────────────────

class DailyNutritionResponse(BaseModel):
    date: date
    meal_count: int
    calories: Decimal
    protein_g: Decimal
    carbs_g: Decimal
    fat_g: Decimal
    fiber_g: Decimal
    # From profile (nullable if profile not configured)
    calorie_target: Optional[int] = None
    protein_target_g: Optional[int] = None
    # Derived: target - consumed (null if target not set)
    remaining_calories: Optional[Decimal] = None
    remaining_protein_g: Optional[Decimal] = None


# ── Quick Meal ────────────────────────────────────────────────────────────────

class QuickMealItemCreate(BaseModel):
    food_id: int
    quantity_g: Decimal = Field(..., gt=0, description="Quantity in grams")


class QuickMealItemUpdate(BaseModel):
    quantity_g: Decimal = Field(..., gt=0)


class QuickMealItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    quick_meal_id: int
    food_id: int
    food_name: Optional[str] = None       # resolved from food relationship
    quantity_g: Decimal
    # Current nutrition derived from live Food definition (not snapshotted on template)
    current_calories: Optional[Decimal] = None
    current_protein_g: Optional[Decimal] = None
    current_carbs_g: Optional[Decimal] = None
    current_fat_g: Optional[Decimal] = None
    current_fiber_g: Optional[Decimal] = None


class QuickMealCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    meal_type: MealTypeEnum


class QuickMealUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    meal_type: Optional[MealTypeEnum] = None


class QuickMealResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    meal_type: MealTypeEnum
    created_at: datetime
    updated_at: datetime
    items: List[QuickMealItemResponse] = []
    # Derived totals based on current food definitions
    totals: MealTotals = MealTotals()


# ── Quick Meal Log Request ────────────────────────────────────────────────────

class QuickMealLogRequest(BaseModel):
    date: date
    name: Optional[str] = Field(None, max_length=100, description="Override meal name")
