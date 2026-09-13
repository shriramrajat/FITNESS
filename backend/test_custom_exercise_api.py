"""
Regression tests for Custom Exercise Creation API.
Run: pytest test_custom_exercise_api.py (or python test_custom_exercise_api.py)
"""
import sys
import unittest
from fastapi.testclient import TestClient
from sqlalchemy import text, select

from app.main import app
from app.database import SessionLocal
from app.models.workout import Exercise, ExerciseCategory, WorkoutPlan, WorkoutPlanExercise

client = TestClient(app)

TEST_PREFIX = "CUST_EX_TEST_"


class TestCustomExerciseCreationAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Fetch or create a test category safely without modifying existing categories
        cls.db = SessionLocal()
        stmt = select(ExerciseCategory).order_by(ExerciseCategory.id).limit(1)
        cat = cls.db.execute(stmt).scalar_one_or_none()
        if not cat:
            cat = ExerciseCategory(name=f"{TEST_PREFIX}Category")
            cls.db.add(cat)
            cls.db.commit()
            cls.db.refresh(cat)
        cls.test_category_id = cat.id

    @classmethod
    def tearDownClass(cls):
        # Clean up ONLY records created specifically by these tests
        db = cls.db
        try:
            db.execute(
                text(
                    "DELETE FROM workout_plan_exercise WHERE exercise_id IN "
                    f"(SELECT id FROM exercise WHERE name LIKE '{TEST_PREFIX}%')"
                )
            )
            db.execute(
                text(
                    f"DELETE FROM exercise WHERE name LIKE '{TEST_PREFIX}%'"
                )
            )
            db.execute(
                text(
                    f"DELETE FROM exercise_category WHERE name = '{TEST_PREFIX}Category'"
                )
            )
            db.commit()
        except Exception as e:
            db.rollback()
            print(f"Teardown error: {e}")
        finally:
            db.close()

    def test_01_create_valid_custom_exercise(self):
        ex_name = f"{TEST_PREFIX}Incline Dumbbell Press"
        payload = {
            "name": ex_name,
            "category_id": self.test_category_id,
            "exercise_type": "weighted",
            "is_unilateral": True,
            "default_rest_seconds": 90,
            "instructions": "Incline bench at 30 degrees",
        }
        res = client.post("/api/exercises", json=payload)
        self.assertEqual(res.status_code, 201, f"Failed to create exercise: {res.text}")
        data = res.json()
        self.assertEqual(data["name"], ex_name)
        self.assertEqual(data["category_id"], self.test_category_id)
        self.assertEqual(data["exercise_type"], "weighted")
        self.assertEqual(data["is_unilateral"], True)
        self.assertEqual(data["instructions"], "Incline bench at 30 degrees")

    def test_02_create_exercise_blank_name_rejected(self):
        payload = {
            "name": "   ",
            "category_id": self.test_category_id,
            "exercise_type": "bodyweight",
        }
        res = client.post("/api/exercises", json=payload)
        self.assertIn(res.status_code, (400, 422))

    def test_03_create_exercise_invalid_type_rejected(self):
        payload = {
            "name": f"{TEST_PREFIX}Invalid Type Ex",
            "category_id": self.test_category_id,
            "exercise_type": "super_magic_type",
        }
        res = client.post("/api/exercises", json=payload)
        self.assertIn(res.status_code, (400, 422))

    def test_04_create_exercise_invalid_category_rejected(self):
        payload = {
            "name": f"{TEST_PREFIX}Invalid Cat Ex",
            "category_id": 999999,
            "exercise_type": "timed",
        }
        res = client.post("/api/exercises", json=payload)
        self.assertEqual(res.status_code, 400)
        self.assertIn("category", res.json()["detail"].lower())

    def test_05_duplicate_exercise_name_rejected(self):
        ex_name = f"{TEST_PREFIX}Duplicate Name Ex"
        payload = {
            "name": ex_name,
            "category_id": self.test_category_id,
            "exercise_type": "bodyweight",
        }
        res1 = client.post("/api/exercises", json=payload)
        self.assertEqual(res1.status_code, 201)

        # Re-post same name
        res2 = client.post("/api/exercises", json=payload)
        self.assertEqual(res2.status_code, 400)
        self.assertIn("already exists", res2.json()["detail"].lower())

    def test_06_created_exercise_appears_in_get_exercises(self):
        ex_name = f"{TEST_PREFIX}Listing Test Ex"
        payload = {
            "name": ex_name,
            "category_id": self.test_category_id,
            "exercise_type": "timed",
        }
        res_create = client.post("/api/exercises", json=payload)
        self.assertEqual(res_create.status_code, 201)

        # GET /api/exercises
        res_list = client.get("/api/exercises")
        self.assertEqual(res_list.status_code, 200)
        ex_names = [e["name"] for e in res_list.json()]
        self.assertIn(ex_name, ex_names)

    def test_07_add_custom_exercise_to_workout_plan(self):
        # 1. Create custom exercise
        ex_name = f"{TEST_PREFIX}Plan Ex"
        res_ex = client.post(
            "/api/exercises",
            json={
                "name": ex_name,
                "category_id": self.test_category_id,
                "exercise_type": "weighted",
            },
        )
        self.assertEqual(res_ex.status_code, 201)
        created_ex_id = res_ex.json()["id"]

        # 2. Create workout plan
        res_plan = client.post(
            "/api/workout-plans",
            json={"name": f"{TEST_PREFIX}Custom Ex Plan"},
        )
        self.assertEqual(res_plan.status_code, 201)
        plan_id = res_plan.json()["id"]

        try:
            # 3. Add exercise to plan
            res_add = client.post(
                f"/api/workout-plans/{plan_id}/exercises",
                json={
                    "exercise_id": created_ex_id,
                    "position": 1,
                    "target_sets": 4,
                    "target_reps": 8,
                    "target_weight_kg": 50.0,
                },
            )
            self.assertEqual(res_add.status_code, 201)
            add_data = res_add.json()
            self.assertEqual(add_data["exercise_id"], created_ex_id)
            self.assertEqual(add_data["target_sets"], 4)
        finally:
            # Cleanup plan
            client.delete(f"/api/workout-plans/{plan_id}")


if __name__ == "__main__":
    unittest.main()
