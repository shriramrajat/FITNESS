"""
Tests for Workout Template System API (Warm-Up and Cooldown Templates).
Isolated: uses TEST_PREFIX and cleans up only created test entities.
"""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from app.main import app
from app.database import SessionLocal
from app.models.workout import Exercise, ExerciseCategory, WorkoutPlan, WorkoutTemplate, WorkoutTemplateItem, WorkoutSet, WorkoutSession

client = TestClient(app)
TEST_PREFIX = "TPL_TEST_"

@pytest.fixture(autouse=True)
def cleanup():
    """Cleanup test entities created during test execution."""
    yield
    db = SessionLocal()
    try:
        # Delete test plans
        plans = db.execute(select(WorkoutPlan).where(WorkoutPlan.name.like(f"{TEST_PREFIX}%"))).scalars().all()
        for p in plans:
            db.delete(p)

        # Delete test templates
        templates = db.execute(select(WorkoutTemplate).where(WorkoutTemplate.name.like(f"{TEST_PREFIX}%"))).scalars().all()
        for t in templates:
            db.delete(t)

        # Delete test exercises
        exercises = db.execute(select(Exercise).where(Exercise.name.like(f"{TEST_PREFIX}%"))).scalars().all()
        for e in exercises:
            db.delete(e)

        # Delete test categories
        cats = db.execute(select(ExerciseCategory).where(ExerciseCategory.name.like(f"{TEST_PREFIX}%"))).scalars().all()
        for c in cats:
            db.delete(c)

        db.commit()
    finally:
        db.close()


def test_foundation_templates_seeded():
    """Verify Foundation Warm-Up and Foundation Cooldown are seeded."""
    response = client.get("/api/workout-templates")
    assert response.status_code == 200
    data = response.json()
    names = [t["name"] for t in data]
    assert "Foundation Warm-Up" in names
    assert "Foundation Cooldown" in names


def test_create_templates_validation():
    """Test template creation and validation rules."""
    # 1. Create warm-up template
    resp = client.post("/api/workout-templates", json={
        "name": f"{TEST_PREFIX}Warmup",
        "template_type": "warmup",
        "description": "Test warmup"
    })
    assert resp.status_code == 201
    warmup_data = resp.json()
    assert warmup_data["name"] == f"{TEST_PREFIX}Warmup"
    assert warmup_data["template_type"] == "warmup"

    # 2. Create cooldown template
    resp = client.post("/api/workout-templates", json={
        "name": f"{TEST_PREFIX}Cooldown",
        "template_type": "cooldown",
        "description": "Test cooldown"
    })
    assert resp.status_code == 201
    cooldown_data = resp.json()
    assert cooldown_data["template_type"] == "cooldown"

    # 3. Invalid template_type rejected
    resp = client.post("/api/workout-templates", json={
        "name": f"{TEST_PREFIX}InvalidType",
        "template_type": "stretching"
    })
    assert resp.status_code == 422

    # 4. Blank template name rejected
    resp = client.post("/api/workout-templates", json={
        "name": "   ",
        "template_type": "warmup"
    })
    assert resp.status_code == 422


def test_template_items_crud_and_validation():
    """Test adding, updating, reordering, and deleting template items."""
    # Create test exercise
    db = SessionLocal()
    cat = ExerciseCategory(name=f"{TEST_PREFIX}Category")
    db.add(cat)
    db.flush()
    ex1 = Exercise(name=f"{TEST_PREFIX}Ex1", category_id=cat.id, exercise_type="timed")
    ex2 = Exercise(name=f"{TEST_PREFIX}Ex2", category_id=cat.id, exercise_type="bodyweight")
    archived_ex = Exercise(name=f"{TEST_PREFIX}ArchivedEx", category_id=cat.id, exercise_type="bodyweight", is_archived=True)
    db.add_all([ex1, ex2, archived_ex])
    db.commit()

    ex1_id, ex2_id, archived_id = ex1.id, ex2.id, archived_ex.id
    db.close()

    # Create template
    resp = client.post("/api/workout-templates", json={
        "name": f"{TEST_PREFIX}ItemTest",
        "template_type": "warmup"
    })
    tpl_id = resp.json()["id"]

    # 5. Add template item (timed)
    resp = client.post(f"/api/workout-templates/{tpl_id}/items", json={
        "exercise_id": ex1_id,
        "position": 1,
        "sets": 1,
        "duration_seconds": 30
    })
    assert resp.status_code == 201
    item1_id = resp.json()["id"]
    assert resp.json()["duration_seconds"] == 30

    # 6. Invalid exercise rejected
    resp = client.post(f"/api/workout-templates/{tpl_id}/items", json={
        "exercise_id": 999999,
        "position": 2,
        "sets": 1,
        "reps": 10
    })
    assert resp.status_code == 400

    # 7. Archived exercise rejected
    resp = client.post(f"/api/workout-templates/{tpl_id}/items", json={
        "exercise_id": archived_id,
        "position": 2,
        "sets": 1,
        "reps": 10
    })
    assert resp.status_code == 400

    # 8. Invalid prescription rejected (no reps, duration, or instruction)
    resp = client.post(f"/api/workout-templates/{tpl_id}/items", json={
        "exercise_id": ex2_id,
        "position": 2,
        "sets": 1
    })
    assert resp.status_code == 422

    # Add second valid item (rep-based)
    resp = client.post(f"/api/workout-templates/{tpl_id}/items", json={
        "exercise_id": ex2_id,
        "position": 2,
        "sets": 1,
        "reps": 12
    })
    assert resp.status_code == 201
    item2_id = resp.json()["id"]

    # 9. Item ordering / retrieval returns ordered items
    resp = client.get(f"/api/workout-templates/{tpl_id}")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) == 2
    assert items[0]["id"] == item1_id
    assert items[1]["id"] == item2_id

    # 10. Update item works
    resp = client.put(f"/api/workout-templates/{tpl_id}/items/{item1_id}", json={
        "duration_seconds": 45,
        "instruction": "each side"
    })
    assert resp.status_code == 200
    assert resp.json()["duration_seconds"] == 45
    assert resp.json()["instruction"] == "each side"

    # 11. Delete item works
    resp = client.delete(f"/api/workout-templates/{tpl_id}/items/{item2_id}")
    assert resp.status_code == 204

    resp = client.get(f"/api/workout-templates/{tpl_id}")
    assert len(resp.json()["items"]) == 1


def test_workout_plan_integration():
    """Test attaching and removing warm-up and cooldown templates from WorkoutPlan."""
    # Create warm-up and cooldown templates
    r_warmup = client.post("/api/workout-templates", json={
        "name": f"{TEST_PREFIX}PlanWarmup",
        "template_type": "warmup"
    }).json()
    r_cooldown = client.post("/api/workout-templates", json={
        "name": f"{TEST_PREFIX}PlanCooldown",
        "template_type": "cooldown"
    }).json()

    warmup_id = r_warmup["id"]
    cooldown_id = r_cooldown["id"]

    # 13. Create plan with warmup and cooldown attached
    resp = client.post("/api/workout-plans", json={
        "name": f"{TEST_PREFIX}PushDay",
        "warmup_template_id": warmup_id,
        "cooldown_template_id": cooldown_id
    })
    assert resp.status_code == 201
    plan_data = resp.json()
    assert plan_data["warmup_template_id"] == warmup_id
    assert plan_data["cooldown_template_id"] == cooldown_id
    assert plan_data["warmup_template_name"] == f"{TEST_PREFIX}PlanWarmup"
    assert plan_data["cooldown_template_name"] == f"{TEST_PREFIX}PlanCooldown"

    # 14. Update plan to remove warm-up template
    resp = client.put(f"/api/workout-plans/{plan_data['id']}", json={
        "warmup_template_id": None
    })
    assert resp.status_code == 200
    updated_plan = resp.json()
    assert updated_plan["warmup_template_id"] is None
    assert updated_plan["cooldown_template_id"] == cooldown_id

    # 15. Attach wrong template_type rejected (attaching cooldown tpl as warmup)
    resp = client.put(f"/api/workout-plans/{plan_data['id']}", json={
        "warmup_template_id": cooldown_id
    })
    assert resp.status_code == 400

    # 16. Existing workout plan without templates works cleanly
    resp = client.post("/api/workout-plans", json={
        "name": f"{TEST_PREFIX}PlainPlan"
    })
    assert resp.status_code == 201
    assert resp.json()["warmup_template_id"] is None
    assert resp.json()["cooldown_template_id"] is None


def test_system_template_deletion_protection():
    """Verify system templates cannot be deleted, and custom templates are soft-deleted."""
    # Find Foundation Warm-Up
    response = client.get("/api/workout-templates")
    templates = response.json()
    sys_warmup = next(t for t in templates if t["name"] == "Foundation Warm-Up")

    # Attempt to delete system template
    resp = client.delete(f"/api/workout-templates/{sys_warmup['id']}")
    assert resp.status_code == 400
    assert "System foundation templates cannot be deleted" in resp.json()["detail"]

    # Custom template soft delete
    custom_tpl = client.post("/api/workout-templates", json={
        "name": f"{TEST_PREFIX}CustomToDelete",
        "template_type": "warmup"
    }).json()

    resp = client.delete(f"/api/workout-templates/{custom_tpl['id']}")
    assert resp.status_code == 204

    # Verify template is deactivated
    resp = client.get(f"/api/workout-templates/{custom_tpl['id']}")
    assert resp.status_code == 200
    assert resp.json()["is_active"] is False
