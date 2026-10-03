"""
Phase 6 End-to-End Verification Test Script
Tests:
1. Create a template named "Rice, Dal & Eggs"
2. Add 3 foods with quantities
3. Verify calculated totals against food library data
4. Persist and verify template via GET /api/quick-meals
5. Assign to Saturday (weekday=5) Main Meal (main_meal_1), Option A
6. Verify assignment persistence on GET /api/nutrition/weekly-plan
7. Preview assigned template via POST /api/nutrition/recipe-multiplier
8. Log it for selected date
9. Verify daily totals update on GET /api/nutrition/daily
"""
import sys
import datetime
from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.models.nutrition import Food, QuickMeal, QuickMealItem, WeeklyMealPlanOption, Meal

client = TestClient(app)

PASS = 0
FAIL = 0
FAILURES = []

def check(name: str, condition: bool, detail: str = ""):
    global PASS, FAIL
    if condition:
        PASS += 1
        print(f"  PASS  {name}")
    else:
        FAIL += 1
        msg = f"  FAIL  {name}" + (f" :: {detail}" if detail else "")
        print(msg)
        FAILURES.append(msg)

def run_tests():
    print("=== NUTRITION 2.0 TEMPLATE WORKFLOW TEST SUITE ===")

    # Setup: Ensure 3 test foods exist in library
    with SessionLocal() as db:
        foods_data = [
            {"name": "Test White Rice", "calories": Decimal("130"), "protein": Decimal("2.7"), "carbs": Decimal("28"), "fat": Decimal("0.3")},
            {"name": "Test Yellow Dal", "calories": Decimal("116"), "protein": Decimal("9.0"), "carbs": Decimal("20"), "fat": Decimal("0.4")},
            {"name": "Test Boiled Egg", "calories": Decimal("155"), "protein": Decimal("13.0"), "carbs": Decimal("1.1"), "fat": Decimal("11.0")},
        ]
        food_ids = []
        for f_info in foods_data:
            f = db.query(Food).filter(Food.name == f_info["name"]).first()
            if not f:
                f = Food(
                    name=f_info["name"],
                    serving_size_g=Decimal("100"),
                    calories_per_100g=f_info["calories"],
                    protein_per_100g=f_info["protein"],
                    carbs_per_100g=f_info["carbs"],
                    fat_per_100g=f_info["fat"],
                )
                db.add(f)
                db.commit()
                db.refresh(f)
            food_ids.append(f.id)

    # 1. Create template "Rice, Dal & Eggs"
    res = client.post("/api/quick-meals", json={
        "name": "Rice, Dal & Eggs",
        "meal_type": "lunch"
    })
    check("1. Create Quick Meal Template", res.status_code == 201, f"Status: {res.status_code}")
    qm_id = res.json()["id"]

    # 2. Add 3 foods to template (Rice 200g, Dal 150g, Egg 100g)
    items_to_add = [
        {"food_id": food_ids[0], "quantity_g": 200},
        {"food_id": food_ids[1], "quantity_g": 150},
        {"food_id": food_ids[2], "quantity_g": 100},
    ]
    for idx, item in enumerate(items_to_add, start=1):
        res = client.post(f"/api/quick-meals/{qm_id}/items", json=item)
        check(f"2.{idx} Add ingredient {idx} to template", res.status_code == 201, f"Status: {res.status_code}")

    # 3. Verify calculated totals against food data
    # Rice 200g: 260 cal, 5.4g P
    # Dal 150g: 174 cal, 13.5g P
    # Egg 100g: 155 cal, 13.0g P
    # Total expected: 589 cal, 31.9g P
    res = client.get(f"/api/quick-meals/{qm_id}")
    check("3. Fetch template details", res.status_code == 200)
    if res.status_code == 200:
        qm_data = res.json()
        cals = float(qm_data["totals"]["calories"])
        prot = float(qm_data["totals"]["protein_g"])
        check("3.1 Total calories calculated correctly", abs(cals - 589.0) < 1.0, f"Got: {cals}")
        check("3.2 Total protein calculated correctly", abs(prot - 31.9) < 0.5, f"Got: {prot}")

    # 4. Confirm persistence via list endpoint
    res = client.get("/api/quick-meals")
    check("4. List Quick Meals returns template", any(qm["id"] == qm_id for qm in res.json()))

    # 5. Assign to Saturday (weekday 5) Main Meal (main_meal_1), Option A
    res = client.post("/api/nutrition/weekly-plan", json={
        "weekday": 5,
        "slot_key": "main_meal_1",
        "option_key": "A",
        "quick_meal_id": qm_id
    })
    check("5. Assign template to Saturday Option A", res.status_code == 200)

    # 6. Verify assignment persistence on GET /api/nutrition/weekly-plan
    res = client.get("/api/nutrition/weekly-plan")
    check("6. Weekly Plan GET returns 200", res.status_code == 200)
    if res.status_code == 200:
        sat_day = next((d for d in res.json()["days"] if d["weekday"] == 5), None)
        check("6.1 Saturday present in weekly plan", sat_day is not None)
        if sat_day:
            slot_1 = next((s for s in sat_day["slots"] if s["slot_key"] == "main_meal_1"), None)
            opt_a = slot_1["options"].get("A") if slot_1 else None
            check("6.2 Option A assigned to 'Rice, Dal & Eggs'", opt_a and opt_a["quick_meal_id"] == qm_id)

    # 7. Preview assigned template via recipe multiplier
    res = client.post("/api/nutrition/recipe-multiplier", json={
        "quick_meal_id": qm_id,
        "multiplier": 1.5,
        "target_servings": 2
    })
    check("7. Preview & Scale template returns 200", res.status_code == 200)
    if res.status_code == 200:
        scaled = res.json()
        check("7.1 Scaled totals present", "scaled_totals" in scaled)
        check("7.2 Per-serving totals present", "per_serving_totals" in scaled)

    # 8. Log it for today's date
    test_date = datetime.date.today().isoformat()
    res = client.post(f"/api/quick-meals/{qm_id}/log", json={"date": test_date})
    check("8. Log template to today", res.status_code == 201)

    # 9. Confirm daily totals update
    res = client.get(f"/api/nutrition/daily?date={test_date}")
    check("9. Fetch daily nutrition summary", res.status_code == 200)
    if res.status_code == 200:
        daily = res.json()
        check("9.1 Daily calories updated (> 0)", float(daily["calories"]) > 0)
        check("9.2 Daily protein updated (> 0)", float(daily["protein_g"]) > 0)

    print(f"\nRESULTS: {PASS} PASS | {FAIL} FAIL")
    if FAIL > 0:
        print("FAILURES:")
        for f in FAILURES:
            print(f)
        sys.exit(1)
    else:
        print("ALL TEMPLATE WORKFLOW TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    run_tests()
