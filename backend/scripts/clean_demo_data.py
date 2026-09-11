"""
Cleanup script for FITNESS OS.
Purges all personal/demo activity records while keeping reference data:
- exercise categories
- exercise library
- food library
- profile (id=1)
"""
import sys
import os

# Allow running from backend root or scripts dir
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import text
from app.database import SessionLocal


def clean_personal_data():
    with SessionLocal() as db:
        print("Cleaning personal/demo activity data...")

        # 1. Workout sets, sessions, plans, PRs
        db.execute(text("DELETE FROM workout_set"))
        db.execute(text("DELETE FROM workout_session"))
        db.execute(text("DELETE FROM workout_plan_exercise"))
        db.execute(text("DELETE FROM workout_plan"))
        db.execute(text("DELETE FROM personal_record"))

        # 2. Nutrition
        db.execute(text("DELETE FROM meal_item"))
        db.execute(text("DELETE FROM meal"))
        db.execute(text("DELETE FROM quick_meal_item"))
        db.execute(text("DELETE FROM quick_meal"))

        # 3. Body tracking & Logs
        db.execute(text("DELETE FROM weight_entry"))
        db.execute(text("DELETE FROM body_measurement"))
        db.execute(text("DELETE FROM recovery_log"))
        db.execute(text("DELETE FROM water_log"))
        db.execute(text("DELETE FROM activity_log"))

        # 4. Profile (unconfigured starting state)
        db.execute(text("DELETE FROM profile"))

        db.commit()
        print("Personal/demo data cleanup complete.")


if __name__ == "__main__":
    clean_personal_data()
