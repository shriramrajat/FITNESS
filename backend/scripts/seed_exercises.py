"""
Seed script for exercise categories and exercises.
Idempotent: matches on unique `name` columns.
"""
import sys
from pathlib import Path

# Add backend directory to sys.path so we can import app
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select
from app.database import SessionLocal
from app.models.workout import Exercise, ExerciseCategory

CATEGORIES = [
    "Chest",
    "Back",
    "Shoulders",
    "Arms",
    "Legs",
    "Core",
    "Cardio",
    "Full Body",
]

# exercise_type must be: weighted, bodyweight, bodyweight_weighted, timed, cardio
EXERCISES = [
    # Chest
    {"name": "Bench Press", "category": "Chest", "type": "weighted", "is_unilateral": False},
    {"name": "Incline Dumbbell Press", "category": "Chest", "type": "weighted", "is_unilateral": False},
    {"name": "Push-Up", "category": "Chest", "type": "bodyweight_weighted", "is_unilateral": False},
    {"name": "Cable Crossover", "category": "Chest", "type": "weighted", "is_unilateral": False},
    
    # Back
    {"name": "Pull-Up", "category": "Back", "type": "bodyweight_weighted", "is_unilateral": False},
    {"name": "Lat Pulldown", "category": "Back", "type": "weighted", "is_unilateral": False},
    {"name": "Barbell Row", "category": "Back", "type": "weighted", "is_unilateral": False},
    {"name": "Dumbbell Row", "category": "Back", "type": "weighted", "is_unilateral": True},
    {"name": "Deadlift", "category": "Back", "type": "weighted", "is_unilateral": False},
    
    # Shoulders
    {"name": "Overhead Press", "category": "Shoulders", "type": "weighted", "is_unilateral": False},
    {"name": "Lateral Raise", "category": "Shoulders", "type": "weighted", "is_unilateral": False},
    {"name": "Front Raise", "category": "Shoulders", "type": "weighted", "is_unilateral": False},
    {"name": "Face Pull", "category": "Shoulders", "type": "weighted", "is_unilateral": False},
    
    # Arms
    {"name": "Biceps Curl", "category": "Arms", "type": "weighted", "is_unilateral": False},
    {"name": "Hammer Curl", "category": "Arms", "type": "weighted", "is_unilateral": False},
    {"name": "Triceps Pushdown", "category": "Arms", "type": "weighted", "is_unilateral": False},
    {"name": "Overhead Triceps Extension", "category": "Arms", "type": "weighted", "is_unilateral": False},
    {"name": "Dips", "category": "Arms", "type": "bodyweight_weighted", "is_unilateral": False},
    
    # Legs
    {"name": "Squat", "category": "Legs", "type": "weighted", "is_unilateral": False},
    {"name": "Leg Press", "category": "Legs", "type": "weighted", "is_unilateral": False},
    {"name": "Romanian Deadlift", "category": "Legs", "type": "weighted", "is_unilateral": False},
    {"name": "Lunges", "category": "Legs", "type": "weighted", "is_unilateral": True},
    {"name": "Leg Extension", "category": "Legs", "type": "weighted", "is_unilateral": False},
    {"name": "Leg Curl", "category": "Legs", "type": "weighted", "is_unilateral": False},
    {"name": "Calf Raise", "category": "Legs", "type": "weighted", "is_unilateral": False},
    
    # Core
    {"name": "Plank", "category": "Core", "type": "timed", "is_unilateral": False},
    {"name": "Hanging Knee Raise", "category": "Core", "type": "bodyweight_weighted", "is_unilateral": False},
    {"name": "Crunch", "category": "Core", "type": "bodyweight", "is_unilateral": False},
    {"name": "Ab Wheel Rollout", "category": "Core", "type": "bodyweight", "is_unilateral": False},
    
    # Cardio
    {"name": "Running", "category": "Cardio", "type": "cardio", "is_unilateral": False},
    {"name": "Cycling", "category": "Cardio", "type": "cardio", "is_unilateral": False},
    {"name": "Rowing", "category": "Cardio", "type": "cardio", "is_unilateral": False},
    {"name": "Jump Rope", "category": "Cardio", "type": "timed", "is_unilateral": False},
    
    # Full Body
    {"name": "Burpees", "category": "Full Body", "type": "bodyweight", "is_unilateral": False},
    {"name": "Kettlebell Swing", "category": "Full Body", "type": "weighted", "is_unilateral": False},
]

def seed_data():
    db = SessionLocal()
    try:
        print("Seeding Exercise Categories...")
        category_map = {}
        for cat_name in CATEGORIES:
            cat = db.execute(select(ExerciseCategory).where(ExerciseCategory.name == cat_name)).scalar_one_or_none()
            if not cat:
                cat = ExerciseCategory(name=cat_name)
                db.add(cat)
                db.flush()  # to get ID
                print(f"  Added category: {cat_name}")
            category_map[cat_name] = cat.id
            
        print("Seeding Exercises...")
        added_count = 0
        for ex_data in EXERCISES:
            ex_name = ex_data["name"]
            ex = db.execute(select(Exercise).where(Exercise.name == ex_name)).scalar_one_or_none()
            if not ex:
                ex = Exercise(
                    category_id=category_map[ex_data["category"]],
                    name=ex_name,
                    exercise_type=ex_data["type"],
                    is_unilateral=ex_data["is_unilateral"],
                )
                db.add(ex)
                added_count += 1
                print(f"  Added exercise: {ex_name}")
                
        db.commit()
        print(f"Done. Added {added_count} new exercises.")
    finally:
        db.close()

if __name__ == "__main__":
    seed_data()
