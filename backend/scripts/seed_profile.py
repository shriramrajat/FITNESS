"""
Idempotent seed for the single Profile row (id = 1).

Design rules (mirroring seed_exercises.py):
  - Safe to call on every app startup.
  - If a profile row already exists, this function does NOTHING.
  - Default values satisfy every CHECK constraint in the Profile model.
  - These are neutral / conservative defaults; the user is expected to
    update them through the Settings page (PUT /api/profile).

Default profile:
  name                  = "Fitness User"
  date_of_birth         = 1990-01-01   (36 years old at time of writing)
  sex                   = "male"
  height_cm             = 175.0
  target_weight_kg      = 75.0
  activity_level        = "moderately_active"
  primary_goal          = "maintenance"
  training_days_per_week = 3
  workout_preference    = "mixed"
  daily_calorie_target  = 2000          (neutral round number)
  daily_protein_target_g = 120          (≈ 1.6 g / kg for 75 kg)
  daily_water_target_ml  = 2500
  display_unit          = "metric"
"""
import sys
import datetime
from pathlib import Path

# Allow running directly: python scripts/seed_profile.py
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select
from app.database import SessionLocal
from app.models.profile import Profile

_PROFILE_ID = 1

_DEFAULTS = {
    "name": "Fitness User",
    # Stored as TIMESTAMP WITHOUT TIME ZONE (midnight) — same as the PUT handler.
    "date_of_birth": datetime.datetime(1990, 1, 1, 0, 0, 0),
    "sex": "male",
    "height_cm": 175.0,
    "target_weight_kg": 75.0,
    "activity_level": "moderately_active",
    "primary_goal": "maintenance",
    "training_days_per_week": 3,
    "workout_preference": "mixed",
    "daily_calorie_target": 2000,
    "daily_protein_target_g": 120,
    "daily_water_target_ml": 2500,
    "display_unit": "metric",
}


def seed_default_profile(db) -> None:
    """
    Idempotent: creates Profile id=1 with conservative defaults if it does not
    already exist.  Never modifies an existing profile row.
    """
    existing = db.execute(
        select(Profile).order_by(Profile.id.asc()).limit(1)
    ).scalar_one_or_none()

    if existing is not None:
        # Profile already exists — nothing to do.
        return

    profile = Profile(id=_PROFILE_ID, **_DEFAULTS)
    db.add(profile)
    db.commit()
    print("Profile seed: created default profile (id=1).")


def seed_data() -> None:
    db = SessionLocal()
    try:
        seed_default_profile(db)
        print("Profile seed complete.")
    finally:
        db.close()


if __name__ == "__main__":
    seed_data()
