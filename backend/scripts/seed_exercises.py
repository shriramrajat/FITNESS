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
from app.models.workout import Exercise, ExerciseCategory, WorkoutTemplate, WorkoutTemplateItem

CATEGORIES = [
    "Chest",
    "Back",
    "Shoulders",
    "Arms",
    "Legs",
    "Core",
    "Cardio",
    "Full Body",
    "Warm-Up / Mobility",
]

# exercise_type must be: weighted, bodyweight, bodyweight_weighted, timed, cardio
EXERCISES = [
    # Chest
    {"name": "Bench Press", "category": "Chest", "type": "weighted", "is_unilateral": False},
    {"name": "Incline Dumbbell Press", "category": "Chest", "type": "weighted", "is_unilateral": False},
    {"name": "Push-Up", "category": "Chest", "type": "bodyweight_weighted", "is_unilateral": False},
    {"name": "Cable Crossover", "category": "Chest", "type": "weighted", "is_unilateral": False},
    {"name": "Incline/Wall Push-Up", "category": "Chest", "type": "bodyweight", "is_unilateral": False},
    {"name": "Chest Stretch", "category": "Chest", "type": "timed", "is_unilateral": False},
    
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
    {"name": "Arm Circles", "category": "Shoulders", "type": "timed", "is_unilateral": False},
    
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
    {"name": "Hip Circles", "category": "Legs", "type": "timed", "is_unilateral": False},
    {"name": "Bodyweight Squat", "category": "Legs", "type": "bodyweight", "is_unilateral": False},
    {"name": "Glute Bridge", "category": "Legs", "type": "bodyweight", "is_unilateral": False},
    {"name": "Hip Flexor Stretch", "category": "Legs", "type": "timed", "is_unilateral": False},
    {"name": "Hamstring Stretch", "category": "Legs", "type": "timed", "is_unilateral": False},
    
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
    {"name": "March in Place", "category": "Cardio", "type": "timed", "is_unilateral": False},
    {"name": "Slow Walking + Breathing", "category": "Cardio", "type": "timed", "is_unilateral": False},
    
    # Full Body
    {"name": "Burpees", "category": "Full Body", "type": "bodyweight", "is_unilateral": False},
    {"name": "Kettlebell Swing", "category": "Full Body", "type": "weighted", "is_unilateral": False},
    {"name": "Child's Pose", "category": "Full Body", "type": "timed", "is_unilateral": False},
]

FOUNDATION_WARMUP_ITEMS = [
    {"exercise_name": "March in Place", "sets": 1, "duration_seconds": 60, "instruction": None},
    {"exercise_name": "Arm Circles", "sets": 1, "duration_seconds": 30, "instruction": "each direction"},
    {"exercise_name": "Hip Circles", "sets": 1, "duration_seconds": 30, "instruction": None},
    {"exercise_name": "Bodyweight Squat", "sets": 1, "reps": 10, "instruction": None},
    {"exercise_name": "Incline/Wall Push-Up", "sets": 1, "reps": 10, "instruction": None},
    {"exercise_name": "Glute Bridge", "sets": 1, "reps": 10, "instruction": None},
]

FOUNDATION_COOLDOWN_ITEMS = [
    {"exercise_name": "Slow Walking + Breathing", "sets": 1, "duration_seconds": 60, "instruction": None},
    {"exercise_name": "Chest Stretch", "sets": 1, "duration_seconds": 30, "instruction": None},
    {"exercise_name": "Hip Flexor Stretch", "sets": 1, "duration_seconds": 30, "instruction": "each side"},
    {"exercise_name": "Hamstring Stretch", "sets": 1, "duration_seconds": 30, "instruction": "each side"},
    {"exercise_name": "Child's Pose", "sets": 1, "duration_seconds": 45, "instruction": "30–45 seconds"},
]

def seed_foundation_templates(db):
    """
    Idempotent seeding of Foundation exercises and Foundation Warm-Up / Cooldown templates.
    """
    # 1. Seed categories
    existing_cats = {cat.name: cat for cat in db.execute(select(ExerciseCategory)).scalars().all()}
    category_map = {}
    for cat_name in CATEGORIES:
        if cat_name not in existing_cats:
            cat = ExerciseCategory(name=cat_name)
            db.add(cat)
            existing_cats[cat_name] = cat
        category_map[cat_name] = existing_cats[cat_name].id
    db.flush()

    # Re-assign IDs for newly added categories
    for cat_name, cat in existing_cats.items():
        category_map[cat_name] = cat.id

    # 2. Seed exercises
    existing_exs = {ex.name: ex for ex in db.execute(select(Exercise)).scalars().all()}
    exercise_map = {ex.name: ex.id for ex in existing_exs.values()}

    for ex_data in EXERCISES:
        ex_name = ex_data["name"]
        if ex_name not in existing_exs:
            ex = Exercise(
                category_id=category_map[ex_data["category"]],
                name=ex_name,
                exercise_type=ex_data["type"],
                is_unilateral=ex_data["is_unilateral"],
            )
            db.add(ex)
            existing_exs[ex_name] = ex

    db.flush()
    for ex_name, ex in existing_exs.items():
        exercise_map[ex_name] = ex.id

    # 3. Seed Foundation Warm-Up
    warmup_tpl = db.execute(
        select(WorkoutTemplate).where(
            WorkoutTemplate.name == "Foundation Warm-Up",
            WorkoutTemplate.template_type == "warmup"
        )
    ).scalar_one_or_none()

    if not warmup_tpl:
        warmup_tpl = WorkoutTemplate(
            name="Foundation Warm-Up",
            template_type="warmup",
            description="Approximate total: ~5 minutes warm-up routine.",
            is_active=True,
            is_system=True,
        )
        db.add(warmup_tpl)
        db.flush()

        for idx, item in enumerate(FOUNDATION_WARMUP_ITEMS, start=1):
            ex_id = exercise_map.get(item["exercise_name"])
            if ex_id:
                tpl_item = WorkoutTemplateItem(
                    template_id=warmup_tpl.id,
                    exercise_id=ex_id,
                    position=idx,
                    sets=item.get("sets", 1),
                    reps=item.get("reps"),
                    duration_seconds=item.get("duration_seconds"),
                    instruction=item.get("instruction"),
                )
                db.add(tpl_item)

    # 4. Seed Foundation Cooldown
    cooldown_tpl = db.execute(
        select(WorkoutTemplate).where(
            WorkoutTemplate.name == "Foundation Cooldown",
            WorkoutTemplate.template_type == "cooldown"
        )
    ).scalar_one_or_none()

    if not cooldown_tpl:
        cooldown_tpl = WorkoutTemplate(
            name="Foundation Cooldown",
            template_type="cooldown",
            description="Approximate total: ~3–4 minutes cooldown routine.",
            is_active=True,
            is_system=True,
        )
        db.add(cooldown_tpl)
        db.flush()

        for idx, item in enumerate(FOUNDATION_COOLDOWN_ITEMS, start=1):
            ex_id = exercise_map.get(item["exercise_name"])
            if ex_id:
                tpl_item = WorkoutTemplateItem(
                    template_id=cooldown_tpl.id,
                    exercise_id=ex_id,
                    position=idx,
                    sets=item.get("sets", 1),
                    reps=item.get("reps"),
                    duration_seconds=item.get("duration_seconds"),
                    instruction=item.get("instruction"),
                )
                db.add(tpl_item)

    db.commit()


def seed_data():
    db = SessionLocal()
    try:
        print("Seeding Exercises & Foundation Templates...")
        seed_foundation_templates(db)
        print("Done seeding.")
    finally:
        db.close()


if __name__ == "__main__":
    seed_data()

