"""
Pydantic v2 schemas for the Profile resource.

Design notes:
  - ProfileUpsert is the single input schema for PUT /api/profile.
  - ProfileResponse is the output schema; it includes a computed `age` field.
  - age is NEVER stored in the database — it is derived from date_of_birth at
    response serialisation time.
  - current_weight_kg is NOT present in any profile schema — it lives in
    weight_entry and will be surfaced in a future phase.
  - date_of_birth is stored as TIMESTAMP (without tz) in the DB but exposed
    and accepted as a plain date (YYYY-MM-DD) by this API.
"""
import datetime
from decimal import Decimal
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator


# ── Enums ─────────────────────────────────────────────────────────────────────

class SexEnum(str, Enum):
    male = "male"
    female = "female"
    other = "other"


class ActivityLevelEnum(str, Enum):
    sedentary = "sedentary"
    lightly_active = "lightly_active"
    moderately_active = "moderately_active"
    very_active = "very_active"
    extra_active = "extra_active"


class PrimaryGoalEnum(str, Enum):
    fat_loss = "fat_loss"
    muscle_gain = "muscle_gain"
    body_recomposition = "body_recomposition"
    maintenance = "maintenance"


class WorkoutPreferenceEnum(str, Enum):
    bodyweight = "bodyweight"
    weights = "weights"
    mixed = "mixed"


class DisplayUnitEnum(str, Enum):
    metric = "metric"
    imperial = "imperial"


# ── Input schema ──────────────────────────────────────────────────────────────

class ProfileUpsert(BaseModel):
    """
    Input schema for PUT /api/profile.

    Used for both initial creation and subsequent updates.
    The API always targets id=1 — the client never supplies an id.
    """

    name: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Display name",
    )
    date_of_birth: datetime.date = Field(
        ...,
        description="Date of birth (YYYY-MM-DD). Age is derived from this, not stored.",
    )
    sex: SexEnum
    height_cm: Decimal = Field(
        ...,
        gt=Decimal("50"),
        lt=Decimal("300"),
        description="Height in centimetres (50–300 cm)",
    )
    target_weight_kg: Decimal = Field(
        ...,
        gt=Decimal("20"),
        lt=Decimal("500"),
        description="Target body weight in kilograms (20–500 kg)",
    )
    activity_level: ActivityLevelEnum
    primary_goal: PrimaryGoalEnum
    training_days_per_week: int = Field(
        ...,
        ge=1,
        le=7,
        description="Number of training days per week (1–7)",
    )
    workout_preference: WorkoutPreferenceEnum
    daily_calorie_target: int = Field(
        ...,
        gt=0,
        le=10_000,
        description="Daily calorie target in kcal (1–10,000)",
    )
    daily_protein_target_g: int = Field(
        ...,
        gt=0,
        le=1_000,
        description="Daily protein target in grams (1–1,000 g)",
    )
    daily_water_target_ml: int = Field(
        ...,
        gt=0,
        le=20_000,
        description="Daily water target in millilitres (1–20,000 ml)",
    )
    display_unit: DisplayUnitEnum = Field(
        DisplayUnitEnum.metric,
        description="Preferred unit system for the UI (metric / imperial). Stored values are always metric.",
    )

    @field_validator("date_of_birth")
    @classmethod
    def dob_must_be_in_the_past(cls, v: datetime.date) -> datetime.date:
        if v >= datetime.date.today():
            raise ValueError("date_of_birth must be in the past")
        return v

    @field_validator("name")
    @classmethod
    def name_must_not_be_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("name must not be blank or whitespace only")
        return v.strip()


# ── Output schema ─────────────────────────────────────────────────────────────

class ProfileResponse(BaseModel):
    """
    Output schema for GET /api/profile and PUT /api/profile.

    Includes a computed `age` field derived from date_of_birth.
    Does NOT include current_weight_kg — that comes from weight_entry.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    # Normalised to date (not datetime) regardless of how it is stored in PG.
    date_of_birth: datetime.date
    sex: str
    height_cm: Decimal
    target_weight_kg: Decimal
    activity_level: str
    primary_goal: str
    training_days_per_week: int
    workout_preference: str
    daily_calorie_target: int
    daily_protein_target_g: int
    daily_water_target_ml: int
    display_unit: str
    created_at: datetime.datetime
    updated_at: datetime.datetime

    @field_validator("date_of_birth", mode="before")
    @classmethod
    def coerce_datetime_to_date(cls, v: object) -> datetime.date:
        """
        The DB stores date_of_birth as TIMESTAMP WITHOUT TIME ZONE.
        SQLAlchemy returns a datetime object; normalise it to a plain date.
        """
        if isinstance(v, datetime.datetime):
            return v.date()
        if isinstance(v, datetime.date):
            return v
        raise ValueError(f"Cannot coerce {type(v)} to date")

    @computed_field  # type: ignore[misc]
    @property
    def age(self) -> int:
        """Age in whole years, calculated from date_of_birth at response time."""
        today = datetime.date.today()
        dob = self.date_of_birth
        return today.year - dob.year - (
            (today.month, today.day) < (dob.month, dob.day)
        )
