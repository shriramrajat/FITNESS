"""
Profile router — GET and PUT /api/profile.

Single-user design: this API always operates on id=1.
The client never supplies or controls the id.

Endpoints:
  GET  /api/profile   → 200 ProfileResponse | 404
  PUT  /api/profile   → 201 ProfileResponse (created) | 200 ProfileResponse (updated)
"""
import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.profile import Profile
from app.schemas.profile import ProfileResponse, ProfileUpsert

router = APIRouter()

# This application is single-user.  id=1 is the only valid profile row.
_PROFILE_ID: int = 1

# Timezone shorthand used for updated_at stamps.
UTC = datetime.timezone.utc


def _get_profile_or_none(db: Session) -> Profile | None:
    """Return the single profile row, or None if it does not exist yet."""
    p = db.execute(select(Profile).order_by(Profile.id.asc()).limit(1)).scalar_one_or_none()
    return p if p else db.get(Profile, _PROFILE_ID)


# ── GET /api/profile ──────────────────────────────────────────────────────────

@router.get(
    "",
    response_model=ProfileResponse,
    summary="Get profile",
    description=(
        "Returns the current user profile. "
        "Returns 404 if the profile has not been set up yet."
    ),
)
def get_profile(db: Session = Depends(get_db)) -> Profile:
    profile = _get_profile_or_none(db)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found. Use PUT /api/profile to create it.",
        )
    return profile


# ── PUT /api/profile ──────────────────────────────────────────────────────────

@router.put(
    "",
    response_model=ProfileResponse,
    summary="Create or update profile",
    description=(
        "Upserts the user profile. "
        "Creates id=1 if it does not exist (201 Created). "
        "Updates the existing row if it does (200 OK). "
        "The id is always 1 and is not accepted from the client."
    ),
    responses={
        status.HTTP_200_OK: {"description": "Profile updated"},
        status.HTTP_201_CREATED: {"description": "Profile created"},
    },
)
def upsert_profile(
    payload: ProfileUpsert,
    response: Response,
    db: Session = Depends(get_db),
) -> Profile:
    existing = _get_profile_or_none(db)

    # Serialise enum values to their string values for DB storage.
    data = payload.model_dump()
    data["sex"] = data["sex"].value if hasattr(data["sex"], "value") else data["sex"]
    data["activity_level"] = (
        data["activity_level"].value
        if hasattr(data["activity_level"], "value")
        else data["activity_level"]
    )
    data["primary_goal"] = (
        data["primary_goal"].value
        if hasattr(data["primary_goal"], "value")
        else data["primary_goal"]
    )
    data["workout_preference"] = (
        data["workout_preference"].value
        if hasattr(data["workout_preference"], "value")
        else data["workout_preference"]
    )
    data["display_unit"] = (
        data["display_unit"].value
        if hasattr(data["display_unit"], "value")
        else data["display_unit"]
    )

    # date_of_birth: store as datetime (midnight UTC) because the DB column is
    # TIMESTAMP WITHOUT TIME ZONE (due to SQLAlchemy DateTime mapping).
    dob: datetime.date = data["date_of_birth"]
    data["date_of_birth"] = datetime.datetime(dob.year, dob.month, dob.day, 0, 0, 0)

    if existing is None:
        # ── CREATE ────────────────────────────────────────────────────────────
        profile = Profile(id=_PROFILE_ID, **data)
        db.add(profile)
        db.commit()
        db.refresh(profile)
        response.status_code = status.HTTP_201_CREATED
        return profile
    else:
        # ── UPDATE ────────────────────────────────────────────────────────────
        for field, value in data.items():
            setattr(existing, field, value)
        # Explicitly stamp updated_at so it is guaranteed to change even if
        # onupdate does not fire (e.g. within the same second in tests).
        existing.updated_at = datetime.datetime.now(tz=UTC)
        db.commit()
        db.refresh(existing)
        response.status_code = status.HTTP_200_OK
        return existing
